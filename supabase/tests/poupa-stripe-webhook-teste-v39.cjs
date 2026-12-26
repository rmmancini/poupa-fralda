const assert=require("node:assert/strict");
const {webcrypto,createHmac}=require("node:crypto");
global.crypto=webcrypto;
const now=Math.floor(Date.now()/1000), uid="12345678-1234-1234-1234-123456789abc",iid="aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const envs={SUPABASE_URL:"https://fake-db",SUPABASE_SERVICE_ROLE_KEY:"test-server",POUPA_STRIPE_TEST_SECRET_KEY:"sk_test_fake",POUPA_STRIPE_TEST_PRICE_ID:"price_example",POUPA_STRIPE_TEST_WEBHOOK_SECRET:"whsec_fake"};
global.Deno={env:{get:k=>envs[k]}};
const price={id:"price_example",product:"prod_VsfQvOaxjAu5Yq",currency:"brl",unit_amount:990,type:"recurring",recurring:{interval:"month",interval_count:1}};
const binding={poupa_user_id:uid,poupa_intent_id:iid,poupa_price_id:price.id};
const sub={id:"sub_test",object:"subscription",livemode:false,status:"active",customer:"cus_fake",currency:"brl",collection_method:"charge_automatically",items:{has_more:false,data:[{quantity:1,price}]},metadata:binding,latest_invoice:"in_test",cancel_at:null,cancel_at_period_end:false,pause_collection:null};
const invoice={id:"in_test",object:"invoice",livemode:false,subscription:sub.id,customer:"cus_fake",status:"paid",paid:true,paid_out_of_band:false,currency:"brl",amount_paid:990,total:990,charge:"ch_test",post_payment_credit_notes_amount:0,lines:{has_more:false,data:[{type:"subscription",proration:false,quantity:1,amount:990,currency:"brl",price,period:{start:now-100,end:now+30*86400}}]}};
const charge={id:"ch_test",object:"charge",livemode:false,invoice:invoice.id,customer:"cus_fake",disputed:false,refunded:false,amount_refunded:0,currency:"brl",paid:true,captured:true,status:"succeeded",amount:990,amount_captured:990};
const session={id:"cs_test_example",object:"checkout.session",livemode:false,mode:"subscription",status:"complete",client_reference_id:uid,metadata:binding,subscription:sub.id,customer:"cus_fake"};
const extraInvoices=new Map(), extraCharges=new Map();
const records=new Map();let state=null,lease={result:"claimed",checkout_id:session.id,subscription_id:null,customer_id:null,paid_invoice_id:null,paid_charge_id:null},callCount=0;
global.fetch=async(url,opt={})=>{
 callCount++;
 const send=x=>new Response(JSON.stringify(x),{status:200});
 if(url.startsWith("https://api.stripe.com")){
   assert.equal(opt.headers.Authorization,"Bearer sk_test_fake");assert.equal(opt.headers["Stripe-Version"],"2024-06-20");
   const parts=url.split("/"),id=parts.at(-1);
   const resource=extraInvoices.get(id)||extraCharges.get(id)||({sub_test:sub,in_test:invoice,ch_test:charge,cs_test_example:session,in_new:{...invoice,id:"in_new",status:"open",paid:false,charge:null}})[id];
   if(!resource)return new Response(null,{status:404});return send(resource);
 }
 if(url.includes("/rest/v1/")){
   if(url.includes("events?event_id=eq.")){return send(records.has(url.split("eq.")[1].split("&")[0])?[{}]:[])}
   if(url.includes("/rpc/poupa_stripe_teste_v39_claim"))return send(lease);
   if(url.includes("/rpc/poupa_stripe_teste_v39_finish")){
     const x=JSON.parse(opt.body);state=x;records.set(x.p_event_id,x);return send({result:"applied"});
   }
   if(url.includes("/rpc/poupa_stripe_teste_v39_release"))return send(null);
   if(url.includes("events?on_conflict")){const x=JSON.parse(opt.body);records.set(x.event_id,x);return new Response(null,{status:201})}
 }
 throw Error("unexpected fetch "+url)
};
const fs=require("node:fs"), path=require("node:path");
const source=fs.readFileSync(path.resolve(__dirname,"../functions/poupa-stripe-webhook-teste-v39/index.js"),"utf8").replace("Deno.serve(handler);","return {signature,handler,reconcile};");
const {signature,handler,reconcile}=new Function(source)();
function event(type,id,sid,live=false){return {id,object:"event",type,livemode:live,data:{object:{id:sid}}}}
function req(e,opts={}){
 const raw=JSON.stringify(e),t=opts.t??Math.floor(Date.now()/1000),sign=createHmac("sha256",envs.POUPA_STRIPE_TEST_WEBHOOK_SECRET).update(t+"."+raw).digest("hex");
 return new Request("https://fake-webhook",{method:"POST",headers:{"stripe-signature":"t="+t+",v1="+(opts.bad?"0".repeat(64):sign)},body:raw});
}
async function run(){
 let r=await handler(req(event("invoice.paid","evt_bad","in_test"),{bad:true}));assert.equal(r.status,400);assert.equal(callCount,0);
 r=await handler(req(event("invoice.paid","evt_old","in_test"),{t:now-999}));assert.equal(r.status,400);assert.equal(callCount,0);
 r=await handler(req(event("invoice.paid","evt_live","in_test",true)));assert.equal(r.status,400);assert.equal(callCount,0);
 let oldKey=envs.POUPA_STRIPE_TEST_SECRET_KEY;envs.POUPA_STRIPE_TEST_SECRET_KEY="sk_live_fake";r=await handler(req(event("invoice.paid","evt_livekey","in_test")));assert.equal(r.status,503);envs.POUPA_STRIPE_TEST_SECRET_KEY=oldKey;
 r=await handler(req(event("invoice.paid","evt_paid","in_test")));assert.equal(r.status,200,await r.clone().text());assert.equal(state.p_status,"active");assert.equal(state.p_user_id,uid);assert.equal(state.p_invoice_id,"in_test");
 r=await handler(req(event("invoice.paid","evt_paid","in_test")));assert.equal((await r.json()).duplicate,true);
 lease.paid_invoice_id="in_test";lease.subscription_id=sub.id;lease.customer_id=sub.customer;
 sub.cancel_at_period_end=true;r=await handler(req(event("customer.subscription.updated","evt_cancel","sub_test")));assert.equal(r.status,200);assert.equal(state.p_status,"cancel_at_period_end");
 sub.cancel_at_period_end=false;sub.status="past_due";sub.latest_invoice="in_new";r=await handler(req(event("invoice.payment_failed","evt_failure","in_new")));assert.equal(r.status,200,await r.clone().text());assert.equal(state.p_status,"past_due");

 // A real renewal must extend access only with a new canonical paid invoice/charge.
 const originalPeriod={...invoice.lines.data[0].period}, originalEnd=state.p_paid_through;
 assert.equal(originalEnd,new Date(originalPeriod.end*1000).toISOString());
 const renewalStart=originalPeriod.end, renewalEnd=renewalStart+30*86400;
 const renewal={...structuredClone(invoice),id:"in_renewed",charge:"ch_renewed"};
 renewal.lines.data[0].period={start:renewalStart,end:renewalEnd};
 const renewalCharge={...charge,id:"ch_renewed",invoice:renewal.id};
 extraInvoices.set(renewal.id,renewal);extraCharges.set(renewalCharge.id,renewalCharge);
 const realNow=Date.now;
 try{
   // Advance only the deterministic test clock, not Stripe or Supabase.
   Date.now=()=> (renewalStart+60)*1000;
   r=await handler(req(event("invoice.payment_failed","evt_expired","in_new")));
   assert.equal(r.status,200,await r.clone().text());assert.equal(state.p_status,"expired");
   assert.equal(state.p_paid_through,null);
   sub.status="active";sub.latest_invoice=renewal.id;
   r=await handler(req(event("invoice.paid","evt_renewed",renewal.id)));
   assert.equal(r.status,200,await r.clone().text());assert.equal(state.p_status,"active");
   assert.equal(state.p_paid_from,new Date(renewalStart*1000).toISOString());
   assert.equal(state.p_paid_through,new Date(renewalEnd*1000).toISOString());
   assert.equal(state.p_invoice_id,renewal.id);assert.equal(state.p_charge_id,renewalCharge.id);
   lease.paid_invoice_id=renewal.id;
   // An earlier failure arriving late must reconcile current paid provider state.
   r=await handler(req(event("invoice.payment_failed","evt_delayed_failure","in_new")));
   assert.equal(r.status,200,await r.clone().text());assert.equal(state.p_status,"active");
   assert.equal(state.p_paid_through,new Date(renewalEnd*1000).toISOString());
   r=await handler(req(event("invoice.paid","evt_renewed",renewal.id)));
   assert.equal((await r.json()).duplicate,true);
   // A forged/invalid renewal must never extend the entitlement.
   renewal.amount_paid=989;
   r=await handler(req(event("invoice.paid","evt_bad_renewal",renewal.id)));
   assert.equal(r.status,200,await r.clone().text());assert.equal(state.p_status,"pending");
   assert.equal(state.p_paid_through,null);
   renewal.amount_paid=990;
 }finally{Date.now=realNow;lease.paid_invoice_id=invoice.id;}
 sub.latest_invoice="in_test";sub.status="active";charge.amount_refunded=100;r=await handler(req(event("charge.refunded","evt_refund","ch_test")));assert.equal(r.status,200);assert.equal(state.p_status,"refunded");assert.equal(state.p_paid_through,null);
 charge.amount_refunded=0;charge.disputed=true;r=await handler(req(event("customer.subscription.updated","evt_dispute","sub_test")));assert.equal(r.status,200);assert.equal(state.p_status,"disputed");
 charge.disputed=false;invoice.amount_paid=0;r=await handler(req(event("invoice.paid","evt_wrong","in_test")));assert.equal(r.status,200);assert.equal(state.p_status,"pending");
 invoice.amount_paid=990;sub.status="canceled";r=await handler(req(event("customer.subscription.deleted","evt_deleted","sub_test")));assert.equal(r.status,200);assert.equal(state.p_status,"cancelled");
 sub.status="active";session.client_reference_id="someone_else";r=await handler(req(event("invoice.paid","evt_unbound","in_test")));assert.equal(r.status,503);assert.equal(records.has("evt_unbound"),false);
 session.client_reference_id=uid;sub.metadata={};r=await handler(req(event("customer.subscription.updated","evt_unrelated","sub_test")));assert.equal(r.status,200);assert.equal(records.get("evt_unrelated").outcome,"ignored");
 console.log("PASS: real HMAC signature, tampering, timestamp, live mode, initial payment, duplicate, cancel at period end, failed renewal preserving paid period, expired renewal, paid renewal, recovery, delayed event, duplicate renewal, wrong renewal amount, refund, dispute, invalid amount, cancellation, mismatched account, unrelated event");
}
run().catch(e=>{console.error(e);process.exitCode=1});

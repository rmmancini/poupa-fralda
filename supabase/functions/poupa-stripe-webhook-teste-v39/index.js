// Stripe sandbox ONLY. No secrets in source. Uses canonical Stripe reads pinned to 2024-06-20.
const PRODUCT="prod_VsfQvOaxjAu5Yq", VERSION="2024-06-20";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES=new Set(["checkout.session.completed","invoice.paid","invoice.payment_failed","customer.subscription.updated","customer.subscription.deleted","charge.refunded","charge.dispute.created","charge.dispute.updated","charge.dispute.closed","credit_note.created"]);
const E="poupa_stripe_teste_v39_events", PRE="poupa_stripe_teste_v39_";
const enc=new TextEncoder(), dec=new TextDecoder();
const env=k=>Deno.env.get(k)||"";
const cfg=()=>({key:env("POUPA_STRIPE_TEST_SECRET_KEY"),price:(env("STRIPE_PRICE_ID").trim()||env("POUPA_STRIPE_TEST_PRICE_ID").trim()),secret:env("POUPA_STRIPE_TEST_WEBHOOK_SECRET")});
const configOk=c=>/^(sk|rk)_test_[A-Za-z0-9]+$/.test(c.key)&&/^price_[A-Za-z0-9]+$/.test(c.price)&&/^whsec_[A-Za-z0-9]+$/.test(c.secret);
const id=(v,p)=>typeof v==="string"&&v.startsWith(p+"_")&&/^[A-Za-z0-9_]+$/.test(v)&&v.length<130;
const strid=v=>typeof v==="string"?v:v?.id;
function resp(status,body){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
class Fault extends Error{constructor(code,status=503){super(code);this.code=code;this.status=status}}
function assert(ok,code){if(!ok)throw new Fault(code)}
async function signature(raw,header,secret,clock=Date.now()){
  if(typeof header!=="string"||header.length>8192)return false;
  const pairs=header.split(",").map(x=>x.trim().split("="));
  const ts=pairs.filter(x=>x[0]==="t");
  if(ts.length!==1||!/^\d{1,12}$/.test(ts[0][1])||Math.abs(clock/1000-Number(ts[0][1]))>300)return false;
  const sigs=pairs.filter(x=>x[0]==="v1"&&/^[a-f0-9]{64}$/i.test(x[1])).map(x=>x[1].toLowerCase());
  if(!sigs.length)return false;
  const prefix=enc.encode(ts[0][1]+".");
  const msg=new Uint8Array(prefix.length+raw.length);msg.set(prefix);msg.set(raw,prefix.length);
  const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const digest=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,msg)),x=>x.toString(16).padStart(2,"0")).join("");
  let accepted=0;
  for(const s of sigs){let d=0;for(let i=0;i<64;i++)d|=s.charCodeAt(i)^digest.charCodeAt(i);accepted|=Number(d===0)}
  return accepted===1;
}
async function stripe(c,collection,objectId,prefix){
  assert(id(objectId,prefix),"invalid_provider_id");
  const r=await fetch("https://api.stripe.com/v1/"+collection+"/"+encodeURIComponent(objectId),{headers:{Authorization:"Bearer "+c.key,"Stripe-Version":VERSION},signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw new Fault("stripe_read_failed");
  const j=await r.json();
  assert(j?.id===objectId&&j.livemode===false,"provider_mode_mismatch");
  return j;
}
async function db(path,method="GET",body,prefer){
  const key=env("SUPABASE_SERVICE_ROLE_KEY");
  assert(key&&env("SUPABASE_URL"),"database_config");
  const headers={apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"};
  if(prefer)headers.Prefer=prefer;
  const r=await fetch(env("SUPABASE_URL")+"/rest/v1/"+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw new Fault("database_write_or_read_failed");
  const t=await r.text();return t?JSON.parse(t):null;
}
const rpc=(name,body)=>db("rpc/"+PRE+name,"POST",body);
async function ignored(e){
  await db(E+"?on_conflict=event_id","POST",{event_id:e.id,event_type:e.type,outcome:"ignored"},"resolution=ignore-duplicates,return=minimal");
  return {received:true,applied:false};
}
async function eventSubscription(c,e){
  const oid=e.data?.object?.id;
  if(e.type.startsWith("customer.subscription."))return oid;
  if(e.type==="checkout.session.completed"){
    const s=await stripe(c,"checkout/sessions",oid,"cs_test");
    if(s.mode!=="subscription")return null;
    return strid(s.subscription);
  }
  if(e.type.startsWith("invoice.")){
    const i=await stripe(c,"invoices",oid,"in");return strid(i.subscription);
  }
  let ch;
  if(e.type.startsWith("charge.dispute.")){
    const d=await stripe(c,"disputes",oid,"dp");ch=strid(d.charge);
  }else if(e.type==="charge.refunded")ch=oid;
  if(ch){
    const charge=await stripe(c,"charges",ch,"ch");
    if(!charge.invoice)return null;
    const inv=await stripe(c,"invoices",strid(charge.invoice),"in");return strid(inv.subscription);
  }
  if(e.type==="credit_note.created"){
    const cn=await stripe(c,"credit_notes",oid,"cn");
    if(!cn.invoice)return null;
    const inv=await stripe(c,"invoices",strid(cn.invoice),"in");return strid(inv.subscription);
  }
  return null;
}
function binding(sub,c){
  const m=sub.metadata||{};
  return UUID.test(m.poupa_user_id||"")&&UUID.test(m.poupa_intent_id||"")&&m.poupa_price_id===c.price?{uid:m.poupa_user_id,iid:m.poupa_intent_id}:null;
}
function matchingPrice(p,c){
  return p?.id===c.price&&strid(p.product)===PRODUCT&&p.currency==="brl"&&p.unit_amount===990&&p.type==="recurring"&&p.recurring?.interval==="month"&&p.recurring?.interval_count===1;
}
function matchingSubscription(s,c){
  return s.currency==="brl"&&s.collection_method==="charge_automatically"&&s.items?.has_more===false&&s.items?.data?.length===1&&s.items.data[0].quantity===1&&matchingPrice(s.items.data[0].price,c)&&!s.pause_collection;
}
function validSession(s,sub,c,b,lease){
  return s.id===lease.checkout_id&&s.mode==="subscription"&&s.status==="complete"&&s.client_reference_id===b.uid&&s.metadata?.poupa_user_id===b.uid&&s.metadata?.poupa_intent_id===b.iid&&s.metadata?.poupa_price_id===c.price&&strid(s.subscription)===sub.id&&strid(s.customer)===strid(sub.customer)&&(!lease.subscription_id||lease.subscription_id===sub.id)&&(!lease.customer_id||lease.customer_id===strid(sub.customer));
}
const no=(status)=>({status,paidFrom:null,paidThrough:null,invoice:null,charge:null});
async function invoiceProof(c,invoice,sub){
  assert(invoice.object==="invoice"&&strid(invoice.subscription)===sub.id&&strid(invoice.customer)===strid(sub.customer),"invoice_binding_mismatch");
  if(invoice.status!=="paid"||invoice.paid!==true)return {kind:"unpaid"};
  const line=invoice.lines?.data?.[0],start=line?.period?.start,end=line?.period?.end;
  const validLine=invoice.lines?.has_more===false&&invoice.lines?.data?.length===1&&line.type==="subscription"&&line.proration===false&&line.quantity===1&&line.amount===990&&line.currency==="brl"&&matchingPrice(line.price,c)&&Number.isInteger(start)&&Number.isInteger(end)&&end>start&&end-start<=32*86400;
  if(!validLine||invoice.currency!=="brl"||invoice.amount_paid!==990||invoice.total!==990||invoice.paid_out_of_band!==false||!id(strid(invoice.charge),"ch"))return {kind:"invalid"};
  const charge=await stripe(c,"charges",strid(invoice.charge),"ch");
  assert(strid(charge.invoice)===invoice.id&&strid(charge.customer)===strid(sub.customer),"charge_binding_mismatch");
  if(charge.disputed===true)return {kind:"revoked",status:"disputed"};
  if(charge.refunded===true||charge.amount_refunded>0||invoice.post_payment_credit_notes_amount>0)return {kind:"revoked",status:"refunded"};
  if(charge.currency!=="brl"||charge.paid!==true||charge.captured!==true||charge.status!=="succeeded"||charge.amount!==990||charge.amount_captured!==990||charge.amount_refunded!==0||charge.disputed!==false)return {kind:"invalid"};
  return {kind:"paid",from:start,to:end,invoice:invoice.id,charge:charge.id};
}
async function reconcile(c,sub,lease){
  if(sub.status==="canceled"||sub.status==="incomplete_expired"||sub.status==="unpaid")return no("cancelled");
  if(!["active","past_due"].includes(sub.status)||!matchingSubscription(sub,c))return no("pending");
  let proof;
  const latest=strid(sub.latest_invoice);
  if(id(latest,"in")){
    const inv=await stripe(c,"invoices",latest,"in");proof=await invoiceProof(c,inv,sub);
  }else proof={kind:"unpaid"};
  if(proof.kind==="unpaid"&&id(lease.paid_invoice_id,"in")&&lease.paid_invoice_id!==latest){
    const old=await stripe(c,"invoices",lease.paid_invoice_id,"in");proof=await invoiceProof(c,old,sub);
  }
  if(proof.kind==="revoked")return no(proof.status);
  if(proof.kind!=="paid")return no("pending");
  let end=proof.to;
  if(Number.isInteger(sub.cancel_at)&&sub.cancel_at>proof.from)end=Math.min(end,sub.cancel_at);
  if(end<=proof.from||end<=Date.now()/1000)return no("expired");
  const status=sub.cancel_at_period_end===true||Number.isInteger(sub.cancel_at)?"cancel_at_period_end":sub.status==="past_due"?"past_due":"active";
  return {status,paidFrom:new Date(proof.from*1000).toISOString(),paidThrough:new Date(end*1000).toISOString(),invoice:proof.invoice,charge:proof.charge};
}
async function process(c,e){
  const existing=await db(E+"?event_id=eq."+e.id+"&select=event_id");
  if(existing?.length)return {received:true,duplicate:true};
  const sid=await eventSubscription(c,e);
  if(!sid)return ignored(e);
  const first=await stripe(c,"subscriptions",sid,"sub"),b=binding(first,c);
  if(!b)return ignored(e);
  const token=crypto.randomUUID(),common={p_user_id:b.uid,p_intent_id:b.iid,p_token:token};
  const lease=await rpc("claim",{...common,p_event_id:e.id});
  if(lease?.result==="duplicate")return {received:true,duplicate:true};
  if(lease?.result==="unbound")return ignored(e);
  if(lease?.result!=="claimed")throw new Fault("reconciliation_busy");
  try{
    // Fetch the current state after obtaining the account lease. Out-of-order
    // events cannot overwrite current subscription state with old snapshots.
    const sub=await stripe(c,"subscriptions",sid,"sub"),b2=binding(sub,c);
    assert(b2?.uid===b.uid&&b2?.iid===b.iid&&id(strid(sub.customer),"cus"),"subscription_binding_mismatch");
    const session=await stripe(c,"checkout/sessions",lease.checkout_id,"cs_test");
    assert(validSession(session,sub,c,b,lease),"checkout_binding_mismatch");
    const result=await reconcile(c,sub,lease);
    const done=await rpc("finish",{...common,p_event_id:e.id,p_event_type:e.type,p_subscription_id:sub.id,p_customer_id:strid(sub.customer),p_status:result.status,p_paid_from:result.paidFrom,p_paid_through:result.paidThrough,p_invoice_id:result.invoice,p_charge_id:result.charge});
    assert(["applied","duplicate"].includes(done?.result),"reconciliation_failed");
    return {received:true,applied:done.result==="applied"};
  }finally{try{await rpc("release",common)}catch{/* lease expires; errors are retried by Stripe */}}
}
let configDiagnosticLogged=false;
async function handler(req){
  if(req.method!=="POST")return resp(405,{error:"method_not_allowed"});
  const c=cfg();if(!configOk(c)){
    // Diagnostic: report presence/format only, never the values. One per runtime instance.
    if(!configDiagnosticLogged){configDiagnosticLogged=true;const st=(v,regex)=>!v?"missing":regex.test(v)?"format_ok":"invalid_format";console.warn("POUPA_STRIPE_TEST_CONFIG_STATUS "+JSON.stringify({api_key:st(c.key,/^(sk|rk)_test_[A-Za-z0-9]+$/),price_id:st(c.price,/^price_[A-Za-z0-9]+$/),webhook_secret:st(c.secret,/^whsec_[A-Za-z0-9]+$/)}));}
    return resp(503,{error:"sandbox_not_configured"});
  }
  const header=req.headers.get("stripe-signature");
  if(!header)return resp(400,{error:"signature_required"});
  try{
    if(Number(req.headers.get("content-length"))>262144)return resp(413,{error:"payload_too_large"});
    const raw=new Uint8Array(await req.arrayBuffer());
    if(raw.length>262144)return resp(413,{error:"payload_too_large"});
    if(!(await signature(raw,header,c.secret)))return resp(400,{error:"invalid_signature"});
    let e;try{e=JSON.parse(dec.decode(raw))}catch{return resp(400,{error:"invalid_json"})}
    if(e?.object!=="event"||e.livemode!==false||!id(e.id,"evt")||typeof e.type!=="string")return resp(400,{error:"invalid_test_event"});
    if(!TYPES.has(e.type))return resp(200,{received:true,ignored:true});
    return resp(200,await process(c,e));
  }catch(e){
    // Never return or log provider payloads, keys, personal data or card details.
    return resp(e instanceof Fault?e.status:503,{error:e instanceof Fault?e.code:"retry_later"});
  }
}
Deno.serve(handler);

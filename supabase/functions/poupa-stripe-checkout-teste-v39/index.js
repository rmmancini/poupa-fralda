// Poupa Fralda V3.9 -- Stripe SANDBOX ONLY. No live keys or live Prices accepted.
// Sandbox webhook delivery verified. Checkout also requires explicit sandbox enablement and a published return page.
const ORIGIN="https://rmmancini.github.io";
const RETURN=ORIGIN+"/poupa-fralda/assinaturas-v39/";
const PRODUCT="prod_VsfQvOaxjAu5Yq";
const STRIPE_VERSION="2024-06-20";
const CHECKOUT_READY=true;
const TABLE="poupa_stripe_teste_v39_intents";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const env=(key)=>Deno.env.get(key)||"";
const config=()=>({key:env("POUPA_STRIPE_TEST_SECRET_KEY"),price:(env("STRIPE_PRICE_ID").trim()||env("POUPA_STRIPE_TEST_PRICE_ID").trim())});
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
function respond(status,body){return new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}})}
function checkoutReady(){return CHECKOUT_READY&&env("POUPA_STRIPE_TEST_ENABLE_CHECKOUT")==="true"&&/^whsec_[A-Za-z0-9]+$/.test(env("POUPA_STRIPE_TEST_WEBHOOK_SECRET"));}
async function publishedReturnReady(){
  if(!checkoutReady())return false;
  try{const r=await fetch(RETURN,{redirect:"error",headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(5000)});if(!r.ok)return false;const html=await r.text();return html.includes('id="plan-checkout"')&&html.includes('poupa-stripe-checkout-teste-v39')&&html.includes('POUPA FRALDA — ASSINATURAS SANDBOX');}catch{return false;}
}
function validConfig(c){return /^(sk|rk)_test_[A-Za-z0-9]+$/.test(c.key)&&/^price_[A-Za-z0-9]+$/.test(c.price)}
class Fault extends Error {constructor(code,status=502){super(code);this.code=code;this.status=status}}
async function jsonFetch(url,opts){
  let res;
  try{res=await fetch(url,{...opts,signal:AbortSignal.timeout(12000)});}catch{throw new Fault("upstream_unavailable",503)}
  if(!res.ok)throw new Fault("upstream_rejected");
  try{return await res.json()}catch{throw new Fault("upstream_invalid")}
}
async function userFrom(req){
  const auth=req.headers.get("authorization")||"";
  if(!/^Bearer [^\s]+$/i.test(auth))throw new Fault("unauthorized",401);
  try{
    const u=await jsonFetch(env("SUPABASE_URL")+"/auth/v1/user",{headers:{apikey:env("SUPABASE_ANON_KEY"),Authorization:auth}});
    if(!UUID.test(u.id)||u.is_anonymous===true)throw new Error("unauthorized");
    return u.id;
  }catch{throw new Fault("unauthorized",401)}
}
async function stripe(c,path,params=null,idempotency=null){
  const headers={Authorization:"Bearer "+c.key,"Stripe-Version":STRIPE_VERSION};
  if(params)headers["Content-Type"]="application/x-www-form-urlencoded";
  if(idempotency)headers["Idempotency-Key"]=idempotency;
  return jsonFetch("https://api.stripe.com/v1/"+path,{method:params?"POST":"GET",headers,body:params?new URLSearchParams(params):undefined});
}
function priceMatches(p,c){
  return p&&p.id===c.price&&p.product===PRODUCT&&p.object==="price"&&p.livemode===false&&p.active===true&&p.currency==="brl"&&p.unit_amount===990&&p.type==="recurring"&&p.billing_scheme==="per_unit"&&p.recurring?.interval==="month"&&p.recurring?.interval_count===1&&p.recurring?.usage_type==="licensed";
}
async function validatePrice(c){
  const p=await stripe(c,"prices/"+encodeURIComponent(c.price));
  if(!priceMatches(p,c))throw new Fault("price_mismatch",409);
  return p;
}
async function database(path,method="GET",body,prefer){
  const secret=env("SUPABASE_SERVICE_ROLE_KEY");
  if(!secret)throw new Fault("server_configuration",503);
  const headers={apikey:secret,Authorization:"Bearer "+secret,"Content-Type":"application/json"};
  if(prefer)headers.Prefer=prefer;
  const res=await fetch(env("SUPABASE_URL")+"/rest/v1/"+path,{method,headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw new Fault("database_unavailable",503);
  if(method==="GET")return res.json();
}
async function reserve(uid){
  // Concurrent retries use the same reservation/idempotency key. No replacement
  // or second subscription is created automatically in this sandbox.
  await database(TABLE+"?on_conflict=user_id","POST",{user_id:uid},"resolution=ignore-duplicates,return=minimal");
  const rows=await database(TABLE+"?user_id=eq."+uid+"&select=intent_id,stripe_checkout_id,created_at");
  if(!Array.isArray(rows)||rows.length!==1||!UUID.test(rows[0].intent_id))throw new Fault("reservation_unavailable",503);
  return rows[0];
}
function validSession(s,c,uid,i){
  return s&&s.object==="checkout.session"&&s.livemode===false&&s.mode==="subscription"&&/^cs_test_[A-Za-z0-9_]+$/.test(s.id)&&s.client_reference_id===uid&&s.metadata?.poupa_intent_id===i.intent_id&&s.metadata?.poupa_user_id===uid&&s.metadata?.poupa_price_id===c.price;
}
async function checkout(c,uid){
  const ent=await database("poupa_premium_teste_v39_entitlements?user_id=eq."+uid+"&select=status");
  if(ent.length)throw new Fault("existing_subscription",409);
  const i=await reserve(uid);
  let s;
  if(i.stripe_checkout_id){
    s=await stripe(c,"checkout/sessions/"+encodeURIComponent(i.stripe_checkout_id));
  }else{
    const age=Date.now()-Date.parse(i.created_at);
    // Stripe may forget idempotency keys after 24h; fail closed instead of
    // risking a second checkout. Expired attempts require reconciliation.
    if(!Number.isFinite(age)||age<-300000||age>23*60*60*1000)throw new Fault("reservation_expired",409);
    const params={mode:"subscription","line_items[0][price]":c.price,"line_items[0][quantity]":"1","payment_method_types[0]":"card",success_url:RETURN+"?payment=return",cancel_url:RETURN+"?payment=cancel",client_reference_id:uid,"metadata[poupa_intent_id]":i.intent_id,"metadata[poupa_user_id]":uid,"metadata[poupa_price_id]":c.price,"subscription_data[metadata][poupa_intent_id]":i.intent_id,"subscription_data[metadata][poupa_user_id]":uid,"subscription_data[metadata][poupa_price_id]":c.price};
    s=await stripe(c,"checkout/sessions",params,"poupa-v39-test-"+i.intent_id);
    if(!validSession(s,c,uid,i))throw new Fault("session_mismatch",409);
    await database(TABLE+"?user_id=eq."+uid+"&intent_id=eq."+i.intent_id,"PATCH",{stripe_checkout_id:s.id},"return=minimal");
  }
  if(!validSession(s,c,uid,i))throw new Fault("session_mismatch",409);
  if(s.status!=="open"||typeof s.url!=="string")throw new Fault("checkout_not_open",409);
  const u=new URL(s.url);
  if(u.protocol!=="https:"||u.hostname!=="checkout.stripe.com"||u.username||u.password)throw new Fault("checkout_url_invalid",502);
  // Never update entitlement here; only the verified billing webhook may do so.
  return {url:u.href,mode:"test"};
}
// Subscription management only owns the authenticated sandbox user's stored binding.
const stripeRef=(v,p)=>typeof v==="string"&&new RegExp("^"+p+"_[A-Za-z0-9_]+$").test(v)&&v.length<130;
const stringId=v=>typeof v==="string"?v:v?.id;
function managedSubscriptionValid(s,c,uid,i){
  const p=s?.items?.data?.[0]?.price;
  return s?.object==="subscription"&&s.livemode===false&&s.id===i.stripe_subscription_id&&stringId(s.customer)===i.stripe_customer_id&&s.metadata?.poupa_user_id===uid&&s.metadata?.poupa_intent_id===i.intent_id&&s.metadata?.poupa_price_id===c.price&&s.currency==="brl"&&s.collection_method==="charge_automatically"&&s.items?.has_more===false&&s.items?.data?.length===1&&s.items.data[0].quantity===1&&p?.id===c.price&&stringId(p.product)===PRODUCT&&p.currency==="brl"&&p.unit_amount===990&&p.type==="recurring"&&p.recurring?.interval==="month"&&p.recurring?.interval_count===1&&!s.pause_collection;
}
async function manageRenewal(c,uid,cancel){
  if(!/^whsec_[A-Za-z0-9]+$/.test(env("POUPA_STRIPE_TEST_WEBHOOK_SECRET")))throw new Fault("sandbox_not_configured",503);
  const rows=await database(TABLE+"?user_id=eq."+uid+"&select=user_id,intent_id,stripe_checkout_id,stripe_subscription_id,stripe_customer_id");
  if(!Array.isArray(rows)||rows.length!==1)throw new Fault("subscription_not_found",404);
  const i=rows[0];
  if(i.user_id!==uid||!UUID.test(i.intent_id)||!stripeRef(i.stripe_checkout_id,"cs_test")||!stripeRef(i.stripe_subscription_id,"sub")||!stripeRef(i.stripe_customer_id,"cus"))throw new Fault("subscription_not_bound",409);
  const session=await stripe(c,"checkout/sessions/"+encodeURIComponent(i.stripe_checkout_id));
  if(!validSession(session,c,uid,i)||session.id!==i.stripe_checkout_id||session.status!=="complete"||stringId(session.subscription)!==i.stripe_subscription_id||stringId(session.customer)!==i.stripe_customer_id)throw new Fault("subscription_binding_mismatch",409);
  const path="subscriptions/"+encodeURIComponent(i.stripe_subscription_id);
  let sub=await stripe(c,path);
  if(!managedSubscriptionValid(sub,c,uid,i))throw new Fault("subscription_binding_mismatch",409);
  if(!["active","past_due"].includes(sub.status)||!Number.isInteger(sub.current_period_end)||sub.current_period_end<=Date.now()/1000)throw new Fault("subscription_not_manageable",409);
  // Prevent overriding a custom cancellation date or changing a plan/price.
  if(Number.isInteger(sub.cancel_at)&&sub.cancel_at_period_end!==true)throw new Fault("custom_cancellation",409);
  if(sub.cancel_at_period_end!==cancel){
    sub=await stripe(c,path,{cancel_at_period_end:String(cancel),proration_behavior:"none"});
    if(!managedSubscriptionValid(sub,c,uid,i)||sub.cancel_at_period_end!==cancel)throw new Fault("subscription_update_unverified",502);
  }
  // No direct grant or revocation. Only signed webhook reconciles entitlement.
  return {mode:"test",cancel_at_period_end:cancel,awaiting_webhook:true};
}
async function handler(req){
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST")return respond(405,{error:"method_not_allowed"});
  if(req.headers.has("origin")&&req.headers.get("origin")!==ORIGIN)return respond(403,{error:"origin_not_allowed"});
  try{
    const uid=await userFrom(req);
    const body=await req.text();
    if(body.length>512)return respond(413,{error:"request_too_large"});
    let q;try{q=JSON.parse(body)}catch{return respond(400,{error:"bad_request"})}
    if(!q||!["check","checkout","cancel_renewal","resume_renewal"].includes(q.action)||Object.keys(q).some(k=>k!=="action"))return respond(400,{error:"bad_request"});
    const c=config();
    if(!validConfig(c))return respond(503,{error:"sandbox_not_configured",mode:"test"});
    if(q.action==="cancel_renewal"||q.action==="resume_renewal")return respond(200,await manageRenewal(c,uid,q.action==="cancel_renewal"));
    if(q.action==="checkout"&&!(await publishedReturnReady()))return respond(503,{error:"checkout_disabled",mode:"test"});
    await validatePrice(c);
    if(q.action==="check")return respond(200,{mode:"test",price_verified:true,amount_cents:990,currency:"BRL",interval:"month",checkout_enabled:await publishedReturnReady()});
    return respond(200,await checkout(c,uid));
  }catch(e){return respond(e instanceof Fault?e.status:503,{error:e instanceof Fault?e.code:"not_available",mode:"test"})}
}
Deno.serve(handler);

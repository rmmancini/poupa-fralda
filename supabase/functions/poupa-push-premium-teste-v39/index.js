import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";
const ORIGIN="https://rmmancini.github.io";
const ROUTE=ORIGIN+"/poupa-fralda/assinaturas-v39/";
const TABLE="poupa_push_premium_teste_v39_devices";
const RATE="poupa_push_premium_teste_v39_rate";
const KEYS="poupa_push_teste_v35_keys";
const headers={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
const fail=(status,message)=>reply(status,{ok:false,message});
const ok=(data={})=>reply(200,{ok:true,...data});
function endpointOK(x){try{if(typeof x!=="string"||x.length>2048)return false;const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&((u.hostname==="fcm.googleapis.com"&&u.pathname.startsWith("/fcm/send/"))||(u.hostname==="updates.push.services.mozilla.com"&&u.pathname.startsWith("/wpush/v2/"))||((u.hostname==="web.push.apple.com"||u.hostname.endsWith(".push.apple.com"))&&u.pathname.length>1))}catch{return false}}
function keyOK(x,n){try{if(typeof x!=="string"||!/^[A-Za-z0-9_-]+$/.test(x)||x.length!==Math.ceil(n*8/6))return false;const b=atob(x.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(x.length/4)*4,"="));return b.length===n&&(n!==65||b.charCodeAt(0)===4)}catch{return false}}
function premiumRow(s,now=Date.now()){return !!s&&["active","cancel_at_period_end","past_due"].includes(s.status)&&s.price_cents===990&&s.currency==="BRL"&&Date.parse(s.paid_from)<=now&&Date.parse(s.paid_through)>now}
function day(t){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(t));const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));return v.year+"-"+v.month+"-"+v.day;}
async function handler(req){
 if(req.headers.get("origin")!==ORIGIN)return fail(403,"Origem não autorizada.");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return fail(405,"Método não permitido.");
 try{
  const token=req.headers.get("authorization")||"";
  if(!token.startsWith("Bearer "))return fail(401,"Entre novamente.");
  const url=Deno.env.get("SUPABASE_URL"), secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!url||!secret||!anon)throw Error("config");
  const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const auth=await db.auth.getUser(token.slice(7));if(auth.error||!auth.data.user)return fail(401,"Entre novamente.");
  const uid=auth.data.user.id;
  if(Number(req.headers.get("content-length")||0)>4096)return fail(413,"Pedido muito grande.");
  const raw=await req.text();if(raw.length>4096)return fail(413,"Pedido muito grande.");
  let b;try{b=JSON.parse(raw)}catch{return fail(400,"Pedido inválido.");}
  if(!b||!["key","status","register","disable","test","dispatch","background_on","background_off"].includes(b.action))return fail(400,"Ação inválida.");
  if(b.action!=="key"&&!endpointOK(b.endpoint))return fail(400,"Aparelho inválido.");
  if(b.action==="disable"){const r=await db.from(TABLE).delete().eq("user_id",uid).eq("endpoint",b.endpoint);if(r.error)throw Error("disable");return ok({enabled:false});}
  if(b.action==="background_off"){const r=await db.from(TABLE).update({background_enabled_at:null}).eq("user_id",uid).eq("endpoint",b.endpoint);if(r.error)throw Error("background");return ok({backgroundEnabled:false});}
  const access=await db.from("poupa_premium_teste_v39_entitlements").select("status,paid_from,paid_through,price_cents,currency").eq("user_id",uid).maybeSingle();
  if(access.error)throw Error("access");if(!premiumRow(access.data))return fail(403,"Premium de teste necessário.");
  if(b.action==="key"){const r=await db.from(KEYS).select("public_key").eq("id",1).single();if(r.error||!keyOK(r.data.public_key,65))throw Error("key");return ok({publicKey:r.data.public_key});}
  const current=await db.from(TABLE).select("*").eq("user_id",uid).eq("endpoint",b.endpoint).maybeSingle();if(current.error)throw Error("device");
  const device=current.data;
  if(b.action==="status")return ok({enabled:!!device,backgroundEnabled:!!device?.background_enabled_at});
  if(b.action==="background_on"){if(!device)return fail(409,"Ative os avisos neste aparelho.");const r=await db.from(TABLE).update({background_enabled_at:device.background_enabled_at||new Date().toISOString()}).eq("user_id",uid).eq("endpoint",b.endpoint).eq("enabled_at",device.enabled_at).select("background_enabled_at").maybeSingle();if(r.error||!r.data)return fail(409,"Inscrição não confirmada.");return ok({backgroundEnabled:true});}
  if(b.action==="register"){
   if(!keyOK(b.p256dh,65)||!keyOK(b.auth,16))return fail(400,"Inscrição inválida.");
   if(device){if(device.p256dh!==b.p256dh||device.auth!==b.auth)return fail(409,"Desative e ative novamente neste aparelho.");return ok({enabled:true});}
   const count=await db.from(TABLE).select("endpoint",{count:"exact",head:true}).eq("user_id",uid);if(count.error)throw Error("count");if(count.count>=5)return fail(409,"Limite de cinco aparelhos de teste.");
   const r=await db.from(TABLE).insert({user_id:uid,endpoint:b.endpoint,p256dh:b.p256dh,auth:b.auth});
   if(r.error)return fail(409,"Inscrição não confirmada. Desative e tente novamente.");return ok({enabled:true});
  }
  if(!device)return fail(409,"Ative os avisos neste aparelho.");
  const now=new Date(),stamp=now.toISOString(),isTest=b.action==="test",col=isTest?"last_test_at":"last_auto_at";
  if(device[col]&&day(device[col])===day(now))return ok({sent:false,reason:"daily_limit"});
  let pending=[];
  if(!isTest){
   const client=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:token}}});
   const r=await client.rpc("poupa_premium_teste_v39_dashboard",{p_action:"read"});if(r.error||r.data?.mode!=="test"||!Array.isArray(r.data.notices))return fail(403,"Avisos indisponíveis.");
   pending=r.data.notices.filter(n=>n.read===false&&typeof n.key==="string"&&n.key.length<=200&&!device.sent_keys.includes(n.key)).map(n=>n.key);
   if(!pending.length)return ok({sent:false,reason:"no_event"});
  }
  const today=day(now);const budget=await db.from(RATE).select("attempts").eq("user_id",uid).eq("day",today).maybeSingle();if(budget.error)throw Error("rate");if(budget.data?.attempts>=5)return ok({sent:false,reason:"daily_limit"});
  const take=budget.data?await db.from(RATE).update({attempts:budget.data.attempts+1}).eq("user_id",uid).eq("day",today).eq("attempts",budget.data.attempts).select("attempts").maybeSingle():await db.from(RATE).insert({user_id:uid,day:today,attempts:1}).select("attempts").maybeSingle();if(take.error||!take.data)return ok({sent:false,reason:"daily_limit"});
  let update=db.from(TABLE).update({[col]:stamp,...(!isTest?{sent_keys:[...new Set([...device.sent_keys,...pending])].slice(-64)}:{})}).eq("user_id",uid).eq("endpoint",b.endpoint).eq("enabled_at",device.enabled_at);
  update=device[col]?update.eq(col,device[col]):update.is(col,null);
  const reserve=await update.select("endpoint").maybeSingle();if(reserve.error)throw Error("reserve");if(!reserve.data)return ok({sent:false,reason:"duplicate"});
  const [check,k,sub]=await Promise.all([
   db.from(TABLE).select("p256dh,auth,enabled_at").eq("user_id",uid).eq("endpoint",b.endpoint).maybeSingle(),
   db.from(KEYS).select("public_key,private_key").eq("id",1).single(),
   db.from("poupa_premium_teste_v39_entitlements").select("status,paid_from,paid_through,price_cents,currency").eq("user_id",uid).maybeSingle()
  ]);
  if(check.error||k.error||sub.error)throw Error("send");
  if(!check.data||check.data.enabled_at!==device.enabled_at||!premiumRow(sub.data))return ok({sent:false,reason:"disabled"});
  try{await webpush.sendNotification({endpoint:b.endpoint,keys:{p256dh:check.data.p256dh,auth:check.data.auth}},JSON.stringify({kind:isTest?"premium-test":"premium-notice-test"}),{TTL:60,urgency:"normal",timeout:10000,vapidDetails:{subject:ROUTE,publicKey:k.data.public_key,privateKey:k.data.private_key}});}
  catch(e){if(e?.statusCode===404||e?.statusCode===410)await db.from(TABLE).delete().eq("user_id",uid).eq("endpoint",b.endpoint).eq("enabled_at",device.enabled_at);return fail(502,"Entrega não confirmada. Não haverá repetição automática hoje.");}
  return ok({sent:true});
 }catch{return fail(500,"Notificações de teste indisponíveis.");}
}
Deno.serve(handler);

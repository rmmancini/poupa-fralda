import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";
const ORIGIN="https://rmmancini.github.io";
const URL=ORIGIN+"/poupa-fralda/teste.html";
const C="poupa_price_push_teste_v37_consent", L="poupa_price_push_teste_v37_receipts", A="alertas_preco_teste_v21";
const K="poupa_push_teste_v35_keys", D="poupa_push_teste_v35_devices", R="poupa_push_teste_v35_rate";
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Vary":"Origin","Cache-Control":"no-store"};
function reply(code, body){return new Response(JSON.stringify(body),{status:code,headers:{...cors,"Content-Type":"application/json"}})}
function fail(code,message){return reply(code,{ok:false,message})}
function validKey(x,n){try{return typeof x==="string"&&/^[A-Za-z0-9_-]+$/.test(x)&&atob(x.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(x.length/4)*4,"=")).length===n&&(n!==65||atob(x.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(x.length/4)*4,"=")).charCodeAt(0)===4)}catch{return false}}
function endpointOK(x){try{if(typeof x!=="string"||x.length>2048)return false;const u=new globalThis.URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&((u.hostname==="fcm.googleapis.com"&&u.pathname.startsWith("/fcm/send/"))||(u.hostname==="updates.push.services.mozilla.com"&&u.pathname.startsWith("/wpush/v2/"))||((u.hostname==="web.push.apple.com"||u.hostname.endsWith(".push.apple.com"))&&u.pathname.length>1))}catch{return false}}
Deno.serve(async(req)=>{
 if(req.headers.get("origin")!==ORIGIN)return fail(403,"Origem não autorizada.");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return fail(405,"Método não permitido.");
 try{
  const auth=req.headers.get("authorization")||"";
  if(!auth.startsWith("Bearer "))return fail(401,"Entre novamente.");
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:user,error:authError}=await db.auth.getUser(auth.slice(7));
  if(authError||!user.user)return fail(401,"Entre novamente.");
  const uid=user.user.id;
  if(Number(req.headers.get("content-length")||0)>4096)return fail(413,"Pedido muito grande.");
  const raw=await req.text();if(raw.length>4096)return fail(413,"Pedido muito grande.");
  let body;try{body=JSON.parse(raw)}catch{return fail(400,"Pedido inválido.")}
  if(!body||typeof body!=="object")return fail(400,"Pedido inválido.");
  const ok=(v={})=>reply(200,{ok:true,...v});
  if(body.action==="disable"){const q=await db.from(C).delete().eq("user_id",uid);if(q.error)throw Error("consent");return ok({enabled:false})}
  const device=await db.from(D).select("endpoint,p256dh,auth,updated_at").eq("user_id",uid).maybeSingle();
  const consent=await db.from(C).select("device_updated_at,enabled_at").eq("user_id",uid).maybeSingle();
  if(device.error||consent.error)throw Error("state");
  const enabled=!!(device.data&&consent.data&&device.data.updated_at===consent.data.device_updated_at);
  if(body.action==="status")return ok({enabled,registered:!!device.data});
  if(body.action==="enable"){
   if(!device.data)return fail(409,"Ative primeiro as notificações no aparelho.");
   if(enabled)return ok({enabled:true});
   const q=await db.from(C).upsert({user_id:uid,device_updated_at:device.data.updated_at,enabled_at:new Date().toISOString()},{onConflict:"user_id"});
   if(q.error)throw Error("consent");return ok({enabled:true});
  }
  if(body.action!=="dispatch")return fail(400,"Ação inválida.");
  if(!enabled)return ok({sent:false,reason:"disabled"});
  if(!Array.isArray(body.events)||body.events.length<1||body.events.length>20)return fail(400,"Eventos inválidos.");
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if(body.events.some(e=>!e||typeof e.id!=="string"||!uuid.test(e.id)||!Number.isSafeInteger(e.revision)||e.revision<1))return fail(400,"Eventos inválidos.");
  const ids=[...new Set(body.events.map(e=>e.id))];
  const wanted=new Set(body.events.map(e=>e.id+":"+e.revision));
  const now=new Date(), stamp=now.toISOString(), day=stamp.slice(0,10);
  const alerts=await db.from(A).select("id,revisao,status,alvo_centavos,atingido_centavos,atualizado_em").eq("user_id",uid).in("id",ids).eq("status","disparado");
  if(alerts.error)throw Error("alerts");
  const fresh=(alerts.data||[]).filter(a=>wanted.has(a.id+":"+Number(a.revisao))&&Number.isInteger(a.atingido_centavos)&&a.atingido_centavos>0&&a.atingido_centavos<=a.alvo_centavos&&Date.parse(a.atualizado_em)>=Date.parse(consent.data.enabled_at)&&Date.parse(a.atualizado_em)>=now.getTime()-120000&&Date.parse(a.atualizado_em)<=now.getTime()+5000);
  if(!fresh.length)return ok({sent:false,reason:"no_event"});
  const existing=await db.from(L).select("alert_id,revision").eq("user_id",uid).in("alert_id",fresh.map(a=>a.id));
  if(existing.error)throw Error("receipts");
  const used=new Set((existing.data||[]).map(a=>a.alert_id+":"+Number(a.revision)));
  const pending=fresh.filter(a=>!used.has(a.id+":"+Number(a.revisao)));
  if(!pending.length)return ok({sent:false,reason:"duplicate"});
  if(!endpointOK(device.data.endpoint))return fail(409,"Inscrição inválida.");
  const rate=await db.from(R).select("sent_count,last_at").eq("user_id",uid).eq("day",day).maybeSingle();if(rate.error)throw Error("rate");
  if(rate.data&&(rate.data.sent_count>=3||now.getTime()-Date.parse(rate.data.last_at)<60000))return ok({sent:false,reason:"limit"});
  const reserve=rate.data?await db.from(R).update({sent_count:rate.data.sent_count+1,last_at:stamp}).eq("user_id",uid).eq("day",day).eq("sent_count",rate.data.sent_count).eq("last_at",rate.data.last_at).select("sent_count").maybeSingle():await db.from(R).insert({user_id:uid,day,sent_count:1,last_at:stamp}).select("sent_count").maybeSingle();
  if(reserve.error||!reserve.data)return ok({sent:false,reason:"limit"});
  const reserved=await db.from(L).upsert(pending.map(a=>({user_id:uid,alert_id:a.id,revision:Number(a.revisao)})),{onConflict:"user_id,alert_id,revision",ignoreDuplicates:true}).select("alert_id");
  if(reserved.error)throw Error("receipt");if(!reserved.data?.length)return ok({sent:false,reason:"duplicate"});
  const [current,allowed,k]=await Promise.all([
    db.from(D).select("endpoint,p256dh,auth,updated_at").eq("user_id",uid).maybeSingle(),
    db.from(C).select("device_updated_at,enabled_at").eq("user_id",uid).maybeSingle(),
    db.from(K).select("public_key,private_key").eq("id",1).single()
  ]);
  if(current.error||allowed.error||k.error)throw Error("send");
  if(!current.data||!allowed.data||current.data.updated_at!==device.data.updated_at||allowed.data.enabled_at!==consent.data.enabled_at||allowed.data.device_updated_at!==current.data.updated_at)return ok({sent:false,reason:"disabled"});
  try{await webpush.sendNotification({endpoint:current.data.endpoint,keys:{p256dh:current.data.p256dh,auth:current.data.auth}},JSON.stringify({kind:"price-target-test"}),{TTL:60,urgency:"normal",timeout:10000,vapidDetails:{subject:URL,publicKey:k.data.public_key,privateKey:k.data.private_key}})}
  catch(e){return fail(502,"Não foi possível entregar o aviso. O alerta continua salvo; não haverá reenvio automático.")}
  return ok({sent:true});
 }catch{return fail(500,"Avisos de preço temporariamente indisponíveis.")}
});
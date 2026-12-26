import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";
const ORIGIN="https://rmmancini.github.io";
const URL=ORIGIN+"/poupa-fralda/teste.html";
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
  async function keys(){
   let q=await db.from(K).select("public_key,private_key").eq("id",1).maybeSingle();if(q.error)throw Error("keys");
   if(!q.data){const k=webpush.generateVAPIDKeys();await db.from(K).insert({id:1,public_key:k.publicKey,private_key:k.privateKey});q=await db.from(K).select("public_key,private_key").eq("id",1).single();if(q.error||!q.data)throw Error("keys");}
   return q.data;
  }
  const ok=(v={})=>reply(200,{ok:true,...v});
  if(body.action==="publicKey"){const k=await keys();return ok({publicKey:k.public_key})}
  if(body.action==="status"){const q=await db.from(D).select("user_id").eq("user_id",uid).maybeSingle();if(q.error)throw Error("status");return ok({registered:!!q.data})}
  if(body.action==="disable"){const q=await db.from(D).delete().eq("user_id",uid);if(q.error)throw Error("disable");return ok({registered:false})}
  if(body.action==="register"){
   const s=body.subscription;
   if(!s||!endpointOK(s.endpoint)||!validKey(s.keys?.p256dh,65)||!validKey(s.keys?.auth,16))return fail(400,"Inscrição inválida ou navegador ainda não suportado.");
   const old=await db.from(D).select("endpoint").eq("user_id",uid).maybeSingle();if(old.error)throw Error("device");
   if(old.data&&old.data.endpoint!==s.endpoint)return fail(409,"Desative o aparelho cadastrado antes de trocar.");
   const row={user_id:uid,endpoint:s.endpoint,p256dh:s.keys.p256dh,auth:s.keys.auth,updated_at:new Date().toISOString()};
   const q=old.data?await db.from(D).update(row).eq("user_id",uid).eq("endpoint",s.endpoint).select("user_id").maybeSingle():await db.from(D).insert(row).select("user_id").maybeSingle();
   if(q.error||!q.data)return fail(409,"Não foi possível cadastrar este aparelho.");
   return ok({registered:true});
  }
  if(body.action!=="test")return fail(400,"Ação inválida.");
  const device=await db.from(D).select("endpoint,p256dh,auth").eq("user_id",uid).maybeSingle();
  if(device.error)throw Error("device");if(!device.data)return fail(409,"Ative as notificações primeiro.");
  if(!endpointOK(device.data.endpoint))return fail(409,"Inscrição inválida.");
  const now=new Date(), day=now.toISOString().slice(0,10), stamp=now.toISOString();
  const rate=await db.from(R).select("sent_count,last_at").eq("user_id",uid).eq("day",day).maybeSingle();if(rate.error)throw Error("rate");
  if(rate.data&&(rate.data.sent_count>=3||now.getTime()-Date.parse(rate.data.last_at)<60000))return fail(429,"Limite: três testes por dia, com intervalo de um minuto.");
  const reserve=rate.data?await db.from(R).update({sent_count:rate.data.sent_count+1,last_at:stamp}).eq("user_id",uid).eq("day",day).eq("sent_count",rate.data.sent_count).eq("last_at",rate.data.last_at).select("sent_count").maybeSingle():await db.from(R).insert({user_id:uid,day,sent_count:1,last_at:stamp}).select("sent_count").maybeSingle();
  if(reserve.error||!reserve.data)return fail(429,"Aguarde antes de tentar novamente.");
  const k=await keys();
  try{await webpush.sendNotification({endpoint:device.data.endpoint,keys:{p256dh:device.data.p256dh,auth:device.data.auth}},JSON.stringify({test:true}),{TTL:60,urgency:"normal",timeout:10000,vapidDetails:{subject:URL,publicKey:k.public_key,privateKey:k.private_key}})}
  catch(e){if(e?.statusCode===404||e?.statusCode===410){await db.from(D).delete().eq("user_id",uid).eq("endpoint",device.data.endpoint);return fail(410,"Inscrição expirada. Ative novamente.")}return fail(502,"O serviço de push não aceitou o teste.")}
  return ok({accepted:true});
 }catch{return fail(500,"Serviço de teste temporariamente indisponível.")}
});
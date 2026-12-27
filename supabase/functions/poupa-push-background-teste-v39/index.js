import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
const ISSUER="https://token.actions.githubusercontent.com";
const AUD="poupa-fralda-premium-sandbox-background-v39";
const WORKFLOW="rmmancini/poupa-fralda/.github/workflows/premium-push-sandbox.yml@refs/heads/main";
const ORIGIN="https://rmmancini.github.io";
const ROUTE=ORIGIN+"/poupa-fralda/assinaturas-v39/";
const TABLE="poupa_push_premium_teste_v39_devices", RATE="poupa_push_premium_teste_v39_rate", KEYS="poupa_push_teste_v35_keys", ENT="poupa_premium_teste_v39_entitlements";
const jwks=createRemoteJWKSet(new URL(ISSUER+"/.well-known/jwks"),{timeoutDuration:5000,cooldownDuration:30000});
const response=(status,data)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
function endpointOK(x){try{if(typeof x!=="string"||x.length>2048)return false;const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&((u.hostname==="fcm.googleapis.com"&&u.pathname.startsWith("/fcm/send/"))||(u.hostname==="updates.push.services.mozilla.com"&&u.pathname.startsWith("/wpush/v2/"))||((u.hostname==="web.push.apple.com"||u.hostname.endsWith(".push.apple.com"))&&u.pathname.length>1))}catch{return false}}
function keyOK(x,n){try{if(typeof x!=="string"||!/^[A-Za-z0-9_-]+$/.test(x)||x.length!==Math.ceil(n*8/6))return false;const b=atob(x.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(x.length/4)*4,"="));return b.length===n&&(n!==65||b.charCodeAt(0)===4)}catch{return false}}
function premiumRow(s,now=Date.now()){return !!s&&["active","cancel_at_period_end","past_due"].includes(s.status)&&s.price_cents===990&&s.currency==="BRL"&&Date.parse(s.paid_from)<=now&&Date.parse(s.paid_through)>now}
function day(t){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(t));const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));return v.year+"-"+v.month+"-"+v.day;}

function claimsOK(p){return p.repository==="rmmancini/poupa-fralda"&&p.repository_id==="1503657702"&&p.repository_owner_id==="356796843"&&p.repository_visibility==="public"&&p.ref==="refs/heads/main"&&p.workflow_ref===WORKFLOW&&p.runner_environment==="github-hosted"&&["schedule","push","workflow_dispatch"].includes(p.event_name);}
async function authorize(token){if(typeof token!=="string"||token.length>12000||token.split(".").length!==3)return null;try{const r=await jwtVerify(token,jwks,{issuer:ISSUER,audience:AUD,algorithms:["RS256"],requiredClaims:["exp","iat","nbf","sub"],maxTokenAge:"10m",clockTolerance:10});return claimsOK(r.payload)?r.payload:null;}catch{return null;}}
async function reserveBudget(db,uid,today){const budget=await db.from(RATE).select("attempts").eq("user_id",uid).eq("day",today).maybeSingle();if(budget.error)throw Error("rate");if(budget.data?.attempts>=5)return false;const take=budget.data?await db.from(RATE).update({attempts:budget.data.attempts+1}).eq("user_id",uid).eq("day",today).eq("attempts",budget.data.attempts).select("attempts").maybeSingle():await db.from(RATE).insert({user_id:uid,day:today,attempts:1}).select("attempts").maybeSingle();return !take.error&&!!take.data;}
async function dispatchOne(db,d){
 if(!endpointOK(d.endpoint)||!Array.isArray(d.pending_keys)||!d.pending_keys.length||!d.background_enabled_at)return "skipped";
 const uid=d.user_id,now=new Date(),stamp=now.toISOString(),today=day(now);
 if(d.last_auto_at&&day(d.last_auto_at)===today)return "skipped";
 if(!await reserveBudget(db,uid,today))return "skipped";
 let q=db.from(TABLE).update({last_auto_at:stamp,sent_keys:[...new Set([...d.sent_keys,...d.pending_keys])].slice(-64)}).eq("user_id",uid).eq("endpoint",d.endpoint).eq("enabled_at",d.enabled_at).eq("background_enabled_at",d.background_enabled_at);
 q=d.last_auto_at?q.eq("last_auto_at",d.last_auto_at):q.is("last_auto_at",null);
 const reserved=await q.select("endpoint").maybeSingle();if(reserved.error)throw Error("reserve");if(!reserved.data)return "skipped";
 const [device,key,ent]=await Promise.all([
  db.from(TABLE).select("p256dh,auth,enabled_at,background_enabled_at").eq("user_id",uid).eq("endpoint",d.endpoint).maybeSingle(),
  db.from(KEYS).select("public_key,private_key").eq("id",1).single(),
  db.from(ENT).select("status,paid_from,paid_through,price_cents,currency").eq("user_id",uid).maybeSingle()
 ]);
 if(device.error||key.error||ent.error)throw Error("check");
 if(!device.data||device.data.enabled_at!==d.enabled_at||device.data.background_enabled_at!==d.background_enabled_at||!premiumRow(ent.data)||!keyOK(device.data.p256dh,65)||!keyOK(device.data.auth,16))return "skipped";
 const read=await db.from("poupa_avisos_lidos_premium_teste_v39").select("notice_key").eq("user_id",uid).in("notice_key",d.pending_keys);
 if(read.error)throw Error("read");if((read.data||[]).length>=d.pending_keys.length)return "skipped";
 try{await webpush.sendNotification({endpoint:d.endpoint,keys:{p256dh:device.data.p256dh,auth:device.data.auth}},JSON.stringify({kind:"premium-notice-test"}),{TTL:3600,urgency:"normal",timeout:5000,vapidDetails:{subject:ROUTE,publicKey:key.data.public_key,privateKey:key.data.private_key}});return "sent";}
 catch(e){if(e?.statusCode===404||e?.statusCode===410)await db.from(TABLE).delete().eq("user_id",uid).eq("endpoint",d.endpoint).eq("enabled_at",d.enabled_at).eq("background_enabled_at",d.background_enabled_at);return "failed";}
}
async function handler(req){
 if(req.method!=="POST")return response(405,{ok:false});
 const claims=await authorize(req.headers.get("x-poupa-job-token"));
 if(!claims)return response(401,{ok:false});
 try{
  const url=Deno.env.get("SUPABASE_URL"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!secret)throw Error("config");
  const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const r=await db.rpc("poupa_push_premium_teste_v39_candidates");if(r.error||!Array.isArray(r.data))throw Error("candidates");
  const stats={ok:true,mode:claims.event_name==="schedule"?"scheduled":"dry-run",candidates:r.data.length,sent:0,skipped:0,failed:0};
  if(stats.mode==="dry-run")return response(200,stats);
  const results=await Promise.all(r.data.map(async d=>{try{return await dispatchOne(db,d);}catch{return "failed";}}));
  for(const result of results)stats[result]++;
  return response(200,stats);
 }catch{return response(500,{ok:false});}
}
Deno.serve(handler);

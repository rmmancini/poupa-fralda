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
const SIZES = ["RN", "P", "M", "G", "XG", "XXG"];
const TYPES = ["Descartável", "Ecológica/premium", "Calça (pants)"];
const MAX_AGE_MS = 48 * 60 * 60 * 1000;
const text = (value, limit = 160) => typeof value === "string" ? value.trim().slice(0, limit) : "";
function safeLink(value) {
  try {
    if (typeof value !== "string" || value.length > 2000) return null;
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port || !u.hostname.includes('.') || /^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(u.hostname) || /\.(local|internal|localhost)$/.test(u.hostname)) return null;
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) {
      if (/^utm_/i.test(k) || ["gclid", "fbclid", "msclkid"].includes(k.toLowerCase())) u.searchParams.delete(k);
    }
    u.searchParams.sort();
    u.pathname = u.pathname.replace(/\/+$/, "") || "/";
    return { url: u.href, key: u.href };
  } catch { return null; }
}

// Only previously validated, production-search products; never customer rows or raw source payloads.
function catalogRows(rows, now) {
  const items = [];
  const seen = new Set();
  for (const row of rows) {
    if (items.length >= 500) break;
    const created = Date.parse(row.criado_em), expires = Date.parse(row.expira_em);
    if (!Number.isFinite(created) || !Number.isFinite(expires) ||
        created > now + 60000 || created < now - MAX_AGE_MS || expires <= created) continue;
    if (!SIZES.includes(row.tamanho) || !TYPES.includes(row.tipo) || row.resultado?.ao_vivo !== true) continue;
    let key;
    try { key = JSON.parse(row.chave); } catch { continue; }
    if (!Array.isArray(key) || key.length !== 5 || key[0] !== "producao" || key[1] !== "v1" || key[2] !== row.tamanho ||
        key[3] !== row.tipo.normalize("NFC").trim().toLowerCase()) continue;
    if (!Array.isArray(row.resultado.itens)) continue;
    for (const item of row.resultado.itens.slice(0,10)) {
      if (items.length >= 500) break;
      const produto = text(item?.produto), marca = text(item?.marca), loja = text(item?.loja);
      const unidades = item?.unidades, preco_total = item?.preco_total, link = safeLink(item?.url);
      if (!produto || !marca || !loja || !link || !Number.isSafeInteger(unidades) || unidades <= 0 || unidades > 10000 ||
          typeof preco_total !== "number" || !Number.isFinite(preco_total) || preco_total <= 0 || preco_total > 100000) continue;
      const unique = JSON.stringify([row.tamanho, row.tipo, link.key, unidades, created]);
      if (seen.has(unique)) continue;
      seen.add(unique);
      items.push({ produto, marca, loja, unidades, preco_total, url: link.url, observacao: text(item.observacao),
        tamanho: row.tamanho, tipo: row.tipo, atualizado_em: new Date(created).toISOString(),
        expira_em: new Date(expires).toISOString(), cache: true, vencido: expires <= now });
    }
  }
  return items;
}


const OBS="poupa_precos_reais_teste_v39";
const validKey=k=>typeof k==="string"&&/^[a-f0-9]{64}$/.test(k);
async function offerKey(x){
 const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([x.url,x.tamanho,x.tipo,x.unidades])));
 return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,"0")).join("");
}

async function collectReal(db,now=Date.now()){
 const {data:cache,error}=await db.from("cache_pesquisas").select("chave,tamanho,tipo,criado_em,expira_em,resultado").like("chave",'["producao","v1",%').gte("criado_em",new Date(now-MAX_AGE_MS).toISOString()).order("criado_em",{ascending:false}).limit(100).abortSignal(AbortSignal.timeout(5000));
 if(error)throw Error("cache");
 const list=await Promise.all(catalogRows(cache??[],now).map(async x=>({offer_key:await offerKey(x),collected_at:x.atualizado_em,expires_at:x.expira_em,produto:x.produto,loja:x.loja,unidades:x.unidades,total_cents:Math.round(x.preco_total*100)})));
 const dedup=[...new Map(list.filter(x=>x.total_cents>0).map(x=>[x.offer_key+"|"+x.collected_at,x])).values()];
 if(dedup.length){const r=await db.from(OBS).upsert(dedup,{onConflict:"offer_key,collected_at",ignoreDuplicates:true});if(r.error)throw Error("capture");}
 // Only offers actually present and valid in the just-read catalog can trigger new pushes.
 const latest=new Map();for(const x of dedup){if(!latest.has(x.offer_key)||Date.parse(latest.get(x.offer_key).collected_at)<Date.parse(x.collected_at))latest.set(x.offer_key,x);}
 return new Set([...latest.values()].filter(x=>Date.parse(x.expires_at)>now&&Date.parse(x.collected_at)<=now).map(x=>x.offer_key));
}
function mergeCandidates(sim,real,fresh){
 const map=new Map();
 for(const x of [...sim,...real.map(d=>({...d,pending_keys:d.pending_keys.filter(k=>fresh.has(k.split(":")[1]))}))]){
 if(!x.pending_keys?.length)continue;const id=x.user_id+"|"+x.endpoint,old=map.get(id);
 map.set(id,old?{...old,pending_keys:[...new Set([...old.pending_keys,...x.pending_keys])]}:x);
 }
 return [...map.values()].sort((a,b)=>Date.parse(a.last_auto_at||"1970-01-01")-Date.parse(b.last_auto_at||"1970-01-01")).slice(0,8);
}
async function currentKeys(db,uid,keys){if(!keys.some(k=>k.startsWith("real:")))return keys;const r=await db.rpc("poupa_push_reais_teste_v39_keys",{p_uid:uid});if(r.error||!Array.isArray(r.data))return keys.filter(k=>!k.startsWith("real:"));return keys.filter(k=>!k.startsWith("real:")||r.data.includes(k));}

async function dispatchOne(db,d){
 if(!endpointOK(d.endpoint)||!Array.isArray(d.pending_keys)||!d.pending_keys.length||!d.background_enabled_at)return "skipped";
 const uid=d.user_id,now=new Date(),stamp=now.toISOString(),today=day(now);
 const pending=await currentKeys(db,uid,d.pending_keys);if(!pending.length)return "skipped";d={...d,pending_keys:pending};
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
 const stillCurrent=await currentKeys(db,uid,d.pending_keys);if(!stillCurrent.length)return "skipped";d={...d,pending_keys:stillCurrent};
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
  let candidates=r.data;let realCheck="dry-run";if(claims.event_name==="schedule"){try{const fresh=await collectReal(db);const real=await db.rpc("poupa_push_reais_teste_v39_candidates");if(real.error||!Array.isArray(real.data))throw Error("real");candidates=mergeCandidates(r.data,real.data,fresh);realCheck="checked";}catch{realCheck="unavailable";}}
  const stats={ok:true,mode:claims.event_name==="schedule"?"scheduled":"dry-run",candidates:candidates.length,realCheck,sent:0,skipped:0,failed:0};
  if(stats.mode==="dry-run")return response(200,stats);
  const results=await Promise.all(candidates.map(async d=>{try{return await dispatchOne(db,d);}catch{return "failed";}}));
  for(const result of results)stats[result]++;
  return response(200,stats);
 }catch{return response(500,{ok:false});}
}
Deno.serve(handler);

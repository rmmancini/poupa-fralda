import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "https://rmmancini.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
const SIZES = ["RN", "P", "M", "G", "XG", "XXG"];
const TYPES = ["Descartável", "Ecológica/premium", "Calça (pants)"];
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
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


const OBS="poupa_precos_reais_teste_v39", ALERT="poupa_alertas_reais_premium_teste_v39";
const validKey=k=>typeof k==="string"&&/^[a-f0-9]{64}$/.test(k);
async function offerKey(x){
 const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([x.url,x.tamanho,x.tipo,x.unidades])));
 return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
function validPurchase(p,now){
 if(!p||!validKey(p.key)||typeof p.id!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(p.id))return false;
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(now));const f=Object.fromEntries(today.map(x=>[x.type,x.value]));
 return typeof p.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&Number.isFinite(Date.parse(p.date))&&new Date(p.date).toISOString().slice(0,10)===p.date&&p.date>="2000-01-01"&&p.date<=f.year+"-"+f.month+"-"+f.day&&Number.isSafeInteger(p.units)&&p.units>=1&&p.units<=10000&&Number.isSafeInteger(p.cents)&&p.cents>=1&&p.cents<=10000000;
}
function activePremium(row,now){return row?.plan==="premium"&&row.price_cents===990&&row.currency==="BRL"&&Date.parse(row.paid_through)>now;}
function summarize(rows,target,now){
 const latest=rows[0]??null, prior=rows.slice(1);
 const fresh=!!latest&&Date.parse(latest.expires_at)>now&&Date.parse(latest.collected_at)>=now-48*3600000;
 const average=prior.length>=2?prior.reduce((sum,r)=>sum+r.total_cents/r.unidades,0)/prior.length:null;
 return {latest,history:rows.slice(0,30),fresh,prior_mean_cents:average,
   variation_pct:fresh&&average>0?((latest.total_cents/latest.unidades)/average-1)*100:null,
   target_cents:target??null,alert_state:target==null?"none":!fresh?"waiting":latest.total_cents<=target*latest.unidades?"reached":"above"};
}
async function handler(req){
 if(req.headers.get("origin")!=="https://rmmancini.github.io")return json({erro:"Origem não autorizada."},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return json({erro:"Método inválido."},405);
 try{
  const token=req.headers.get("Authorization")??"";
  if(!token.startsWith("Bearer "))return json({erro:"Entre novamente."},401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!role)return json({erro:"Indisponível."},503);
  const auth=createClient(url,anon,{global:{headers:{Authorization:token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:session,error:ae}=await auth.auth.getUser();
  if(ae||!session?.user)return json({erro:"Entre novamente."},401);
  const {data:status,error:se}=await auth.rpc("poupa_premium_teste_v39_status");
  if(se||!Array.isArray(status)||status.length!==1||!activePremium(status[0],Date.now()))return json({erro:"Premium de teste necessário."},403);
  const payload=await req.text();if(payload.length>4096)return json({erro:"Pedido inválido."},400);
  let p;try{p=JSON.parse(payload)}catch{return json({erro:"Pedido inválido."},400)}
  if(!p||!["read","save","delete","economy","record_purchase"].includes(p.action)||p.key!=null&&!validKey(p.key)||["save","delete"].includes(p.action)&&!validKey(p.key)||p.action==="save"&&(!Number.isSafeInteger(p.target)||p.target<1||p.target>100000)||p.action==="record_purchase"&&!validPurchase(p,Date.now()))return json({erro:"Pedido inválido."},400);
  const uid=session.user.id,admin=createClient(url,role,{auth:{persistSession:false,autoRefreshToken:false}}),now=Date.now();
  const {data:cache,error:ce}=await admin.from("cache_pesquisas").select("chave,tamanho,tipo,criado_em,expira_em,resultado").like("chave",'["producao","v1",%').gte("criado_em",new Date(now-MAX_AGE_MS).toISOString()).order("criado_em",{ascending:false}).limit(100).abortSignal(AbortSignal.timeout(5000));
  if(ce)throw Error("cache");
  const validated=catalogRows(cache??[],now);
  const snapshots=await Promise.all(validated.map(async x=>({offer_key:await offerKey(x),collected_at:x.atualizado_em,expires_at:x.expira_em,produto:x.produto,loja:x.loja,unidades:x.unidades,total_cents:Math.round(x.preco_total*100)})));
  if(snapshots.length){const dedup=[...new Map(snapshots.filter(x=>x.total_cents>0).map(x=>[x.offer_key+"|"+x.collected_at,x])).values()];if(dedup.length){const {error}=await admin.from(OBS).upsert(dedup,{onConflict:"offer_key,collected_at",ignoreDuplicates:true});if(error)throw Error("snapshot");}}
  if(p.action==="record_purchase"){
   let item=null;
   for(const x of validated){if(await offerKey(x)===p.key){item=x;break;}}
   if(!item||p.units%item.unidades!==0||p.product!==item.produto||p.store!==item.loja||p.size!==item.tamanho)return json({erro:"Oferta não corresponde à compra. Registre manualmente caso necessário."},400);
   const {error}=await admin.rpc("poupa_economia_real_teste_v39_record",{p_uid:uid,p_id:p.id,p_key:p.key,p_pack:item.unidades,p_data:p.date,p_produto:item.produto,p_loja:item.loja,p_tamanho:item.tamanho,p_units:p.units,p_cents:p.cents});
   if(error)throw Error("record");
   return json({modo:"compra-real-teste",saved:true});
  }
  if(p.action==="economy"){
   const {data,error}=await admin.rpc("poupa_economia_real_teste_v39_report",{p_uid:uid});
   if(error||!data)throw Error("report");
   return json({modo:"economia-real-teste",report:data});
  }
  const {data:initial,error:ie}=await admin.from(ALERT).select("offer_key,target_cents").eq("user_id",uid).limit(51);if(ie)throw Error("alerts");
  const targets=new Map((initial??[]).map(x=>[x.offer_key,x.target_cents]));
  async function history(key){const {data,error}=await admin.from(OBS).select("offer_key,collected_at,expires_at,produto,loja,unidades,total_cents").eq("offer_key",key).gte("collected_at",new Date(now-MAX_AGE_MS).toISOString()).order("collected_at",{ascending:false}).limit(31);if(error)throw Error("history");return data??[];}
  if(p.action==="save"){
   if(!targets.has(p.key)&&targets.size>=20)return json({erro:"Limite de 20 alertas."},400);
   if(!(await history(p.key)).length)return json({erro:"Oferta sem histórico disponível."},400);
   const {error}=await admin.from(ALERT).upsert({user_id:uid,offer_key:p.key,target_cents:p.target},{onConflict:"user_id,offer_key"});if(error)throw Error("save");targets.set(p.key,p.target);
  }
  if(p.action==="delete"){const {error}=await admin.from(ALERT).delete().eq("user_id",uid).eq("offer_key",p.key);if(error)throw Error("delete");targets.delete(p.key);}
  const chosen=p.key?summarize(await history(p.key),targets.get(p.key),now):null;
  const alerts=await Promise.all([...targets].slice(0,20).map(async ([key,target])=>({key,...summarize(await history(key),target,now),history:undefined})));
  return json({modo:"premium-real-teste",chosen,alerts,consultado_em:new Date(now).toISOString()});
 }catch{return json({erro:"Não foi possível consultar os dados reais."},503);}
}
Deno.serve(handler);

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
const MAX_AGE_MS = 48 * 60 * 60 * 1000;
const text = (value, limit = 160) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const IMAGE_HOSTS=new Set(["m.media-amazon.com","images-na.ssl-images-amazon.com","images-amazon.com","a-static.mlcdn.com.br","http2.mlstatic.com","images.tcdn.com.br"]);
function safeImage(value){
 try{if(typeof value!=="string"||value.length>2000)return null;const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||!IMAGE_HOSTS.has(u.hostname)||u.hash)return null;return u.href;}catch{return null;}
}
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
      const unique = JSON.stringify([row.tamanho, row.tipo, link.key, unidades]);
      if (seen.has(unique)) continue;
      seen.add(unique);
      items.push({ produto, marca, loja, unidades, preco_total, url: link.url, observacao: text(item.observacao), imagem_url: safeImage(item.imagem_url??item.imagem),
        tamanho: row.tamanho, tipo: row.tipo, atualizado_em: new Date(created).toISOString(),
        expira_em: new Date(expires).toISOString(), cache: true, vencido: expires <= now });
    }
  }
  return items;
}

async function catalogKey(x){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([x.url,x.tamanho,x.tipo,x.unidades])));
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("");
}
function historicalMetrics(item, observations, now){
 const current=Date.parse(item.atualizado_em), cutoff=now-30*86400000;
 const prior=observations.filter(o=>o.produto===item.produto&&o.loja===item.loja&&o.unidades===item.unidades&&Number.isSafeInteger(o.total_cents)&&o.total_cents>0&&Date.parse(o.collected_at)>=cutoff&&Date.parse(o.collected_at)<current).sort((a,b)=>Date.parse(b.collected_at)-Date.parse(a.collected_at));
 const unique=[...new Map(prior.map(o=>[o.collected_at,o])).values()];
 const fresh=Date.parse(item.expira_em)>now&&current<=now;
 const unit=item.preco_total/item.unidades, prev=unique[0]?unique[0].total_cents/100/item.unidades:null;
 const avg=unique.length>=2?unique.reduce((n,o)=>n+o.total_cents/100/item.unidades,0)/unique.length:null;
 return {captures:unique.length,mean_30d:avg,delta_pct:fresh&&avg>0?(unit/avg-1)*100:null,last_delta_pct:fresh&&prev>0?(unit/prev-1)*100:null,lowest_30d:fresh&&unique.length>=2&&unique.every(o=>unit<=o.total_cents/100/item.unidades)};
}
async function enrichHistory(auth,admin,items,now){
 // Historical information is exclusively Premium, with the same server-side entitlement.
 try{
  const r=await auth.rpc("poupa_premium_teste_v39_status");const p=r.data?.[0];
  if(r.error||!p||p.plan!=="premium"||p.price_cents!==990||p.currency!=="BRL"||Date.parse(p.paid_through)<=now||!Number.isFinite(Date.parse(p.paid_through)))return;
  const pairs=await Promise.all(items.map(async x=>[await catalogKey(x),x]));
  for(let i=0;i<pairs.length;i+=30){
   const batch=pairs.slice(i,i+30),keys=batch.map(x=>x[0]);
   const {data,error}=await admin.from("poupa_precos_reais_teste_v39").select("offer_key,collected_at,produto,loja,unidades,total_cents").in("offer_key",keys).gte("collected_at",new Date(now-30*86400000).toISOString()).order("collected_at",{ascending:false}).limit(1000).abortSignal(AbortSignal.timeout(5000));
   if(error||!Array.isArray(data)||data.length>=1000)continue;
   const grouped=new Map();for(const o of data){if(!grouped.has(o.offer_key))grouped.set(o.offer_key,[]);grouped.get(o.offer_key).push(o);}
   for(const [k,x] of batch)x.history_30d=historicalMetrics(x,grouped.get(k)??[],now);
  }
 }catch{/* The catalog remains available when historical metadata is unavailable. */}
}
async function handler(req) {
  if (req.headers.get('origin') !== 'https://rmmancini.github.io') return json({ erro: 'Origem não autorizada.' }, 403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  try {
    const token = req.headers.get("Authorization") ?? "";
    if (!token.startsWith("Bearer ")) return json({ erro: "Entre na sua conta para consultar." }, 401);
    const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY"), role = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !role) return json({ erro: "Catálogo temporariamente indisponível." }, 503);
    const auth = createClient(url, anon, { global: { headers: { Authorization: token } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error: authError } = await auth.auth.getUser();
    if (authError || !data?.user || data.user.is_anonymous === true) return json({ erro: "Entre novamente na sua conta." }, 401);
    const admin = createClient(url, role, { auth: { persistSession: false, autoRefreshToken: false } });
    const now = Date.now();
    const { data: rows, error } = await admin.from("cache_pesquisas")
      .select("chave,tamanho,tipo,criado_em,expira_em,resultado")
      .like("chave", '["producao","v1",%')
      .gte("criado_em", new Date(now - MAX_AGE_MS).toISOString())
      .order("criado_em", { ascending: false }).limit(100).abortSignal(AbortSignal.timeout(5000));
    if (error) { console.warn("CATALOGO_LEITURA", error.code); return json({ erro: "Não foi possível carregar o catálogo." }, 503); }
    const items=catalogRows(rows??[],now);if(items.length)await enrichHistory(auth,admin,items,now);
    // Re-evaluate expiry after history lookup; this endpoint never triggers a paid search.
    const checkedAt=Date.now();
    const visible=items.filter(x=>Date.parse(x.atualizado_em)>=checkedAt-MAX_AGE_MS);
    for(const x of visible){
      x.vencido=Date.parse(x.expira_em)<=checkedAt;
      if(x.vencido&&x.history_30d){x.history_30d.delta_pct=null;x.history_30d.last_delta_pct=null;x.history_30d.lowest_30d=false;}
    }
    const fresh=visible.filter(x=>!x.vencido).length;
    return json({modo:'catalogo-cache-teste',itens:visible,consultado_em:new Date(checkedAt).toISOString(),
      frescura:{origem:'cache_previamente_coletado',validas:fresh,vencidas:visible.length-fresh,
        ultima_coleta:visible.length?new Date(Math.max(...visible.map(x=>Date.parse(x.atualizado_em)))).toISOString():null,
        consultas_externas:0}});
  } catch { return json({ erro: "Catálogo temporariamente indisponível." }, 503); }
}
Deno.serve(handler);

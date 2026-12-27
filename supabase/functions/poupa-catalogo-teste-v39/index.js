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
      items.push({ produto, marca, loja, unidades, preco_total, url: link.url, observacao: text(item.observacao),
        tamanho: row.tamanho, tipo: row.tipo, atualizado_em: new Date(created).toISOString(),
        expira_em: new Date(expires).toISOString(), cache: true, vencido: expires <= now });
    }
  }
  return items;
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
    if (authError || !data?.user) return json({ erro: "Entre novamente na sua conta." }, 401);
    const admin = createClient(url, role, { auth: { persistSession: false, autoRefreshToken: false } });
    const now = Date.now();
    const { data: rows, error } = await admin.from("cache_pesquisas")
      .select("chave,tamanho,tipo,criado_em,expira_em,resultado")
      .like("chave", '["producao","v1",%')
      .gte("criado_em", new Date(now - MAX_AGE_MS).toISOString())
      .order("criado_em", { ascending: false }).limit(100).abortSignal(AbortSignal.timeout(5000));
    if (error) { console.warn("CATALOGO_LEITURA", error.code); return json({ erro: "Não foi possível carregar o catálogo." }, 503); }
    return json({ modo: 'catalogo-cache-teste', itens: catalogRows(rows ?? [], now), consultado_em: new Date(now).toISOString() });
  } catch { return json({ erro: "Catálogo temporariamente indisponível." }, 503); }
}
Deno.serve(handler);

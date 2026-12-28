// Poupa Fralda V4.6 — preview privado, sem persistência nem publicação.
const BASE = "https://api.lomadee.com.br/affiliate/";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = s => typeof s === "string" ? s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase() : "";
function httpsHost(s) {
  try { const u = new URL(s); return u.protocol === "https:" && !u.username && !u.password && !u.port ? u.hostname.replace(/^www\./,"") : null; } catch { return null; }
}
function list(body) {
  if (!Array.isArray(body?.data) || body.success === false) throw new Error("Resposta Lomadee inválida");
  return body.data;
}
export async function preview({ apiKey, channelId, approvedOrganizations, fetcher = fetch }) {
  if (typeof apiKey !== "string" || !apiKey.trim() || !UUID.test(channelId || "") ||
      !Array.isArray(approvedOrganizations) || approvedOrganizations.length > 4 ||
      approvedOrganizations.some(x => !UUID.test(x))) throw new Error("Configuração incompleta");
  const approved = [...new Set(approvedOrganizations)];
  async function get(path, params = {}) {
    const url = new URL(path, BASE);
    for (const [k,v] of Object.entries(params)) url.searchParams.set(k,String(v));
    let resp;
    try { resp = await fetcher(url.href,{method:"GET", headers:{"x-api-key":apiKey, accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)}); }
    catch { throw new Error("Falha de conexão Lomadee"); }
    if (!resp.ok) throw new Error("Lomadee HTTP " + resp.status);
    try { return await resp.json(); } catch { throw new Error("Resposta Lomadee inválida"); }
  }
  const channels = list(await get("channels"));
  if (!channels.some(c => c.id === channelId && c.active === true)) throw new Error("Canal não confirmado como ativo");
  const report = { mode:"private-preview", channelActive:true, organizations:[], candidates:[], complete:false };
  for (const id of approved) {
    // Apenas marcas aprovadas explicitamente no painel para este canal.
    const brand = await get("brands/"+id);
    const b = brand.data ?? brand;
    const host = httpsHost(b.site);
    const c = Array.isArray(b.channels) && b.channels.find(c => c.id === channelId);
    // Exigimos sinal explícito de link disponível no canal, inclusive para Mar Aberto.
    if (b.id !== id || b.network?.active !== true || !host || !c || c.message !== null ||
        !Array.isArray(c.shortUrls) || !c.shortUrls.some(u => ["lmdee.link","compre.vc","oferta.vc"].includes(httpsHost(u)))) {
      report.organizations.push({id,status:"not-confirmed"}); continue;
    }
    const rows = list(await get("products",{organizationIds:id,search:"fralda",isAvailable:true,page:1,limit:25}));
    report.organizations.push({id,status:"sample-read",rawCount:rows.length});
    for (const p of rows) {
      // Não inferir variante de URL genérica; somente uma opção elegível, descrição inequívoca.
      if (p.organizationId !== id || p.available !== true || typeof p.id !== "string" ||
          httpsHost(p.url) !== host || !Array.isArray(p.options) || p.options.length !== 1) continue;
      const o = p.options[0];
      const title = text(o.name);
      if (!/\bfraldas?\b/.test(title) || /\b(adulto|adulta|geriatr\w*|pet|cao|cachorro|kit|combo|lencos?|reutilizavel|ecologica|piscina|boneca|bonecas|baby alive|hasbro|refil|livro|livros|tchauzinho|adeus)\b/.test(title)) continue;
      const units = [...title.matchAll(/\b(\d{1,3})\s*(?:unidades?|fraldas?|un\.?)(?=\s|$|[),.])/g)].map(m => Number(m[1]));
      const sizes = [...title.matchAll(/\b(?:tamanho|tam\.?)\s*[:\-]?\s*(rn|xxg|xg|eg|g|m|p)\b/g)].map(m => m[1].toUpperCase());
      if (sizes.length === 0) { const last = title.match(/\b\d{1,3}\s*(?:unidades?|fraldas?|un\.?)\s+(rn|xxg|xg|eg|g|m|p)\s*$/); if(last) sizes.push(last[1].toUpperCase()); }
      if (units.length !== 1 || units[0] < 1 || sizes.length !== 1 || o.available !== true || typeof o.id !== "string") continue;
      if (!Array.isArray(o.pricing) || o.pricing.length !== 1 || !Array.isArray(o.pricing[0].metadata) || o.pricing[0].metadata.length !== 0) continue;
      const cents = o.pricing[0].price;
      if (!Number.isSafeInteger(cents) || cents <= 0 || !Array.isArray(o.stocks) || o.stocks.length !== 1 || !Number.isSafeInteger(o.stocks[0].value) || o.stocks[0].value <= 0 || !Array.isArray(o.stocks[0].metadata) || o.stocks[0].metadata.length !== 0) continue;
      const key = JSON.stringify([id,p.id,o.id]);
      if (report.candidates.some(x=>x.key===key)) continue;
      report.candidates.push({key, organizationId:id, productId:p.id, optionId:o.id, title:o.name, size:sizes[0], units:units[0], priceCents:cents, centsPerUnit:cents/units[0], updatedAt: typeof p.updatedAt==="string"?p.updatedAt:null, eligibleForPublication:false});
    }
  }
  return report;
}

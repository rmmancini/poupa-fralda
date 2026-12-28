// V4.7 — núcleo de preparação, sem rede, persistência ou publicação.
// Entrada interna: somente um futuro adaptador autorizado deve produzir os campos.
const PROVIDERS = new Set(['shopee-direta','lomadee','awin']);
const SIZES = new Set(['RN','P','M','G','XG','XXG','EG']);
const clean = s => typeof s === 'string' ? s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim() : '';
const idOk = x => typeof x === 'string' && x.length > 0 && x.length <= 160 && x === x.trim() && !/[\x00-\x1f\x7f]/.test(x);
const iso = x => typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(Date.parse(x)).toISOString().replace('.000Z','Z') === x.replace('.000Z','Z');
const keyOf = x => JSON.stringify([x.provider,x.sellerId,x.productId,x.variantId]);
function normalize(row, permits, now, maxAgeMs) {
  if (!row || !PROVIDERS.has(row.provider) || !['sellerId','productId','variantId'].every(k=>idOk(row[k]))) return 'identity';
  if (!permits.some(p=>p.provider===row.provider && p.sellerId===row.sellerId &&
      p.catalogRead===true && p.comparatorAllowed===true && idOk(p.evidenceRef) &&
      iso(p.verifiedAt) && Date.parse(p.verifiedAt)<=now && iso(p.expiresAt) && Date.parse(p.expiresAt)>now)) return 'permission';
  if (row.available!==true || row.condition!=='unconditional' || row.currency!=='BRL' ||
      !Number.isSafeInteger(row.priceCents) || row.priceCents<=0) return 'price_or_stock';
  if (!iso(row.observedAt) || Date.parse(row.observedAt)>now || now-Date.parse(row.observedAt)>maxAgeMs ||
      (row.expiresAt!=null && (!iso(row.expiresAt)||Date.parse(row.expiresAt)<=now))) return 'stale';
  if (typeof row.title!=='string' || row.title.length>300 || row.category!=='infant-diapers') return 'category';
  const title=clean(row.title), size=row.size, units=row.units;
  if (!/\bfraldas?\b/.test(title) || /\b(adult[oa]s?|geriatr\w*|pet|cao|cachorro|kit|combo|lencos?|reutilizavel|ecologica|piscina|boneca[s]?|baby alive|hasbro|refil|livro[s]?|tchauzinho|adeus|sortid[oa]s?)\b/.test(title)) return 'category';
  if (!SIZES.has(size) || !Number.isSafeInteger(units) || units<1 || units>500 || row.singleVariant!==true) return 'variant';
  const unitMatches=[...title.matchAll(/\b(\d{1,3})\s*(?:unidades?|fraldas?|un\.?)(?=\s|$|[),.])/g)].map(m=>Number(m[1]));
  const explicit=[...title.matchAll(/\b(?:tamanho|tam\.?)\s*[:\-]?\s*(rn|xxg|xg|eg|g|m|p)\b/g)].map(m=>m[1].toUpperCase());
  const tail=title.match(/\b\d{1,3}\s*(?:unidades?|fraldas?|un\.?)\s+(rn|xxg|xg|eg|g|m|p)\s*$/);
  if (tail) explicit.push(tail[1].toUpperCase());
  if (unitMatches.length!==1 || unitMatches[0]!==units || !explicit.length || explicit.some(x=>x!==size) ||
      /\b\d+\s*[x×]\s*\d+\b|\b(?:rn|xxg|xg|eg|g|m|p)\s*[/+\-]\s*(?:rn|xxg|xg|eg|g|m|p)\b|\b(?:ou|variados?)\b/.test(title)) return 'ambiguous';
  return {key:keyOf(row),provider:row.provider,sellerId:row.sellerId,productId:row.productId,variantId:row.variantId,
    title:row.title,size,units,priceCents:row.priceCents,centsPerUnit:row.priceCents/units,observedAt:row.observedAt,
    eligibleForPublication:false};
}
export function previewCatalog({rows,permissions=[],now,maxAgeMs=6*60*60*1000}) {
  if (!Array.isArray(rows)||rows.length>1000||!Array.isArray(permissions)||permissions.length>1000||
      !iso(now)||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<1||maxAgeMs>86400000) throw new Error('invalid preview configuration');
  const permits=permissions.filter(p=>p && typeof p==='object');
  const rejected={}, groups=new Map(), conflicted=new Set();
  const reject=reason=>rejected[reason]=(rejected[reason]||0)+1;
  for (const row of rows) {
    const result=normalize(row,permits,Date.parse(now),maxAgeMs);
    if (typeof result==='string') {reject(result);continue;}
    if (conflicted.has(result.key)) {reject('conflict');continue;}
    const old=groups.get(result.key);
    if (old) {
      if (JSON.stringify(old)===JSON.stringify(result)) {reject('duplicate');continue;}
      groups.delete(result.key);conflicted.add(result.key);reject('conflict');reject('conflict');continue;
    }
    groups.set(result.key,result);
  }
  return {mode:'private-preview',publicationAllowed:false,received:rows.length,rejected,
    candidates:[...groups.values()].sort((a,b)=>a.centsPerUnit-b.centsPerUnit||a.key.localeCompare(b.key))};
}

// V4.5 — contrato oficial observado no portal brasileiro em 31/12/2026.
// Módulo puro: não executa fetch, não assina requisições, não persiste dados.
// A sondagem real exige autorização específica e revisão dos limites do parceiro.
const LIST = 'query FeedProbeList { listItemFeeds { feeds { datafeedId datafeedName referenceId description totalCount date feedMode } } }';
const DETAIL = 'query FeedProbeDetail($id: String!) { getItemFeedData(datafeedId: $id, offset: 0, limit: 1) { rows { columns updateType } pageInfo { offset limit totalCount hasMore } } }';
const plain = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const safeId = x => typeof x === 'string' && x.length > 0 && x.length <= 256 && x.trim() === x && !/[\x00-\x1f\x7f]/.test(x);
const textField = x => typeof x === 'string';
const count = x => {
  if (typeof x === 'number') return Number.isSafeInteger(x) && x >= 0 ? String(x) : null;
  return typeof x === 'string' && /^(0|[1-9]\d{0,18})$/.test(x) && BigInt(x) <= 9223372036854775807n ? x : null;
};
const fail = reason => ({ok:false,reason,publicationAllowed:false});
function errorSummary(payload) {
  if (!plain(payload)) return fail('invalid_response');
  if (!Object.hasOwn(payload,'errors')) return null;
  if (!Array.isArray(payload.errors)) return fail('invalid_response');
  if (payload.errors.length === 0) return null;
  const codes = [...new Set(payload.errors.slice(0,3).map(e => e?.extensions?.code ?? e?.code)
    .map(c => typeof c === 'number' && Number.isSafeInteger(c) ? String(c) : c)
    .filter(c => typeof c === 'string' && /^\d{1,8}$/.test(c)))];
  return {...fail('provider_graphql'),codes};
}
export function buildFeedListProbe() {
  // feedMode é opcional no contrato; não presumimos os valores do enum.
  return {query:LIST};
}
function inspectList(payload) {
  const error = errorSummary(payload);
  if (error) return error;
  const feeds = payload.data?.listItemFeeds?.feeds;
  if (!Array.isArray(feeds)) return fail('invalid_feed_list');
  // Guarda local de recursos; não representa a cota oficial.
  if (feeds.length > 1000) return fail('local_size_guard');
  const ids = new Set();
  for (const f of feeds) {
    if (!plain(f) || !safeId(f.datafeedId) || ids.has(f.datafeedId) ||
        !['datafeedName','referenceId','description','date','feedMode'].every(k => textField(f[k])) ||
        count(f.totalCount) === null) return fail('invalid_feed_metadata');
    ids.add(f.datafeedId);
  }
  return {ok:true,feeds,ids};
}
export function summarizeFeedList(payload) {
  const list = inspectList(payload);
  if (!list.ok) return list;
  // Nenhum identificador, nome ou descrição do catálogo é devolvido por este relatório.
  return {ok:true,feedCount:list.feeds.length,nonemptyFeeds:list.feeds.filter(f=>count(f.totalCount)!=='0').length,publicationAllowed:false};
}
export function buildFeedDetailProbe(listPayload, selectedId) {
  // Permite somente um ID proveniente de uma lista válida e selecionado explicitamente.
  const list = inspectList(listPayload);
  if (!list.ok) return list;
  if (!safeId(selectedId) || !list.ids.has(selectedId)) return fail('unknown_feed');
  if (count(list.feeds.find(f=>f.datafeedId===selectedId).totalCount)==='0') return fail('empty_feed');
  return {ok:true,request:{query:DETAIL,variables:{id:selectedId}},publicationAllowed:false};
}
export function summarizeFeedDetail(payload) {
  const error = errorSummary(payload);
  if (error) return error;
  const detail = payload.data?.getItemFeedData;
  if (!plain(detail) || !Array.isArray(detail.rows) || !plain(detail.pageInfo)) return fail('invalid_detail');
  const p=detail.pageInfo;
  const offset=count(p.offset), limit=count(p.limit), total=count(p.totalCount);
  if (offset!=='0' || limit!=='1' || total===null || typeof p.hasMore!=='boolean' ||
      detail.rows.length>1 || BigInt(total)<BigInt(detail.rows.length) ||
      p.hasMore !== (BigInt(total) > 1n) ||
      (total==='0' && detail.rows.length!==0) ||
      (total!=='0' && detail.rows.length!==1)) return fail('unexpected_pagination');
  let nonemptyColumns=0, updateTypePresent=0;
  for (const row of detail.rows) {
    if (!plain(row) || !Object.hasOwn(row,'columns') || !Object.hasOwn(row,'updateType') ||
        (row.columns!==null && typeof row.columns!=='string') ||
        (row.updateType!==null && typeof row.updateType!=='string')) return fail('invalid_row');
    if (typeof row.columns==='string' && row.columns.length>1000000) return fail('local_size_guard');
    if (typeof row.columns==='string' && row.columns.trim()) nonemptyColumns++;
    if (typeof row.updateType==='string' && row.updateType) updateTypePresent++;
  }
  // Formato de columns e semântica de updateType não verificados; sem conversão em ofertas.
  return {ok:true,rowCount:detail.rows.length,nonemptyColumns,updateTypePresent,hasMore:p.hasMore,totalCount:total,publicationAllowed:false};
}

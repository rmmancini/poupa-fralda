// Contrato offline, documentação brasileira Get Short Link (capturas de 01/01/2027).
// Sem fetch, assinatura, segredos, armazenamento, agendamento ou autorização de publicação.
const ident = v => typeof v === 'string' && /^[1-9]\d{0,19}$/.test(v);
const fail = (reason, codes = []) => ({ok:false, reason, codes, publicationAllowed:false});
const tags = Object.freeze(['poupafralda','teste']);
const valid = c => c && ident(c.shop_id) && ident(c.item_id) &&
  c.estado === 'aguardando_validacao' && c.publicavel === false &&
  c.product_url === 'https://shopee.com.br/product/'+c.shop_id+'/'+c.item_id;

// Deve receber candidato do importador privado, não dados arbitrários do cliente.
// Não valida por si só origem, permissões ou existência do produto.
export function buildShortLinkRequest(candidate, {tracking = false} = {}) {
  if (!valid(candidate) || typeof tracking !== 'boolean') return fail('candidato_invalido');
  const origin = candidate.product_url;
  const subIds = tracking ? ',subIds:'+JSON.stringify(tags) : '';
  const body = {query:'mutation { generateShortLink(input:{originUrl:'+JSON.stringify(origin)+subIds+'}) { shortLink } }'};
  return Object.freeze({ok:true, request:Object.freeze(body), shop_id:candidate.shop_id,
    item_id:candidate.item_id, origin_url:origin, publicationAllowed:false});
}

// Lista conservadora de hosts de encurtamento. A sintaxe não prova redirecionamento,
// titularidade, atribuição de comissão, nem permissão de publicar.
function checkShortLink(raw) {
  if (typeof raw !== 'string' || raw.length > 512 ||
      !/^https:\/\/(?:s\.shopee\.com\.br|shope\.ee)\/[A-Za-z0-9_-]{1,128}\/?$/.test(raw)) return null;
  return raw;
}
function codes(errors) {
  return [...new Set(errors.slice(0,5).map(e=>String(e?.extensions?.code??e?.code??''))
    .filter(v=>/^\d{1,8}$/.test(v)))];
}
export function inspectShortLinkResponse(candidate, payload) {
  if (!valid(candidate)) return fail('candidato_invalido');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return fail('resposta_invalida');
  if (Object.hasOwn(payload,'errors')) {
    if (!Array.isArray(payload.errors)) return fail('resposta_invalida');
    if (payload.errors.length) return fail('provider_graphql',codes(payload.errors));
  }
  const result = payload.data?.generateShortLink;
  if (!result || typeof result !== 'object' || Array.isArray(result)) return fail('resposta_invalida');
  const link = checkShortLink(result.shortLink);
  if (!link) return fail('link_curto_nao_validado');
  return {ok:true, candidate:{shop_id:candidate.shop_id,item_id:candidate.item_id,
    origin_url:candidate.product_url,link_curto_candidato:link,
    estado:'aguardando_validacao_destino_e_atribuicao',publicavel:false},publicationAllowed:false};
}

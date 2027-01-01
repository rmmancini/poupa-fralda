import {CANDIDATES} from './shopee-short-link-v55-once.mjs';
const c=CANDIDATES.huggies;
const price=v=>Number.isInteger(v)&&v>0&&v<=999999999;
export function productDiagnostic(candidate,rows){
 if(candidate.product_url!==c.product_url||candidate.tamanho!==c.tamanho||candidate.quantidade!==c.quantidade||!Array.isArray(rows)||rows.length!==2||new Set(rows.map(r=>r?.entry_key)).size!==2)return null;
 const claim=rows.find(r=>r.entry_key==='claim')?.payload,r=rows.find(r=>r.entry_key==='result')?.payload;
 if(claim?.method!=='productOfferV2'||claim.shop_id!==c.shop_id||claim.item_id!==c.item_id||r?.ok!==true||r.estado!=='produto_retornado'||r.consultas!==1||r.publicou!==false||r.publicavel!==false||r.shop_id!==c.shop_id||r.item_id!==c.item_id||r.product_url!==c.product_url||r.correspondencias!==1||r.retornados!==1||r.moeda_confirmada!==false||r.variante_compativel!==true||!price(r.preco_min_centavos)||!price(r.preco_max_centavos)||r.preco_max_centavos<r.preco_min_centavos||!Number.isFinite(Date.parse(r.consultado_em)))return null;
 return {fonte:'api_shopee_por_id',preco_min_centavos:r.preco_min_centavos,preco_max_centavos:r.preco_max_centavos,moeda_confirmada:false,consultado_em:r.consultado_em,publicavel:false};
}

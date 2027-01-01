import {CANDIDATES} from './shopee-short-link-v55-once.mjs';
const short=/^https:\/\/(?:s\.shopee\.com\.br|shope\.ee)\/[A-Za-z0-9_-]{1,128}\/?$/;
export function affiliateFor(c,rows){
 if(!Array.isArray(rows)||rows.length>6||new Set(rows.map(r=>r?.entry_key)).size!==rows.length)return null;
 const entry=Object.entries(CANDIDATES).find(([,x])=>c.product_url===x.product_url&&c.tamanho===x.tamanho&&c.quantidade===x.quantidade);
 if(!entry)return null;
 const [name,expected]=entry, read=key=>rows.find(r=>r?.entry_key===key+'_'+name)?.payload;
 const cl=read('claim'), res=read('result'), x=res?.candidate, d=read('destination');
 if(cl?.shop_id!==expected.shop_id||cl?.item_id!==expected.item_id||res?.ok!==true||res.consultas!==1||res.publicou!==false||res.publicationAllowed!==false||x?.shop_id!==expected.shop_id||x?.item_id!==expected.item_id||x?.origin_url!==expected.product_url||x.publicavel!==false||typeof x.link_curto_candidato!=='string'||!short.test(x.link_curto_candidato)||!Number.isFinite(Date.parse(res.consultado_em)))return null;
 const valid=d?.ok===true&&d.origin_url===expected.product_url&&d.link===x.link_curto_candidato&&d.destination_product_url===expected.product_url&&d.http_status===301&&d.observed_redirect==='https://shopee.com.br/opaanlp/'+expected.shop_id+'/'+expected.item_id&&typeof d.tracking_present==='boolean'&&Number.isFinite(Date.parse(d.consultado_em));
 return {url:x.link_curto_candidato,estado:valid?'destino_validado':'destino_pendente',atribuicao_comprovada:false,consultado_em:res.consultado_em};
}

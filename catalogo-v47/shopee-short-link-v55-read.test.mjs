import test from 'node:test';import assert from 'node:assert/strict';
import {affiliateFor} from './shopee-short-link-v55-read.mjs';
import {CANDIDATES} from './shopee-short-link-v55-once.mjs';
const c=CANDIDATES.huggies, time='2027-01-01T19:40:29Z', link='https://s.shopee.com.br/testfixture';
const entries=[
 {entry_key:'claim_huggies',payload:{shop_id:c.shop_id,item_id:c.item_id}},
 {entry_key:'result_huggies',payload:{ok:true,consultas:1,publicou:false,publicationAllowed:false,consultado_em:time,candidate:{shop_id:c.shop_id,item_id:c.item_id,origin_url:c.product_url,publicavel:false,link_curto_candidato:link}}},
 {entry_key:'destination_huggies',payload:{ok:true,origin_url:c.product_url,link,destination_product_url:c.product_url,observed_redirect:'https://shopee.com.br/opaanlp/'+c.shop_id+'/'+c.item_id,http_status:301,tracking_present:true,consultado_em:time}}
];
test('link com redirecionamento conferido permanece não comprovado para comissão',()=>assert.deepEqual(affiliateFor(c,entries),{url:link,estado:'destino_validado',atribuicao_comprovada:false,consultado_em:time}));
test('sem destino ou com identificador divergente, fica pendente',()=>{assert.equal(affiliateFor(c,entries.slice(0,2)).estado,'destino_pendente');const x=structuredClone(entries);x[2].payload.observed_redirect+='0';assert.equal(affiliateFor(c,x).estado,'destino_pendente');});
test('rejeita produto, variante, claim duplicado e link adulterado',()=>{assert.equal(affiliateFor(CANDIDATES.personal,entries),null);assert.equal(affiliateFor({...c,quantidade:41},entries),null);assert.equal(affiliateFor(c,[...entries,entries[0]]),null);const x=structuredClone(entries);x[1].payload.candidate.link_curto_candidato='https://evil.test/a';assert.equal(affiliateFor(c,x),null);});

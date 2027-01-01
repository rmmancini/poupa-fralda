import test from 'node:test';import assert from 'node:assert/strict';
import {CANDIDATES} from './shopee-short-link-v55-once.mjs';
import {productDiagnostic} from './shopee-product-v56-read.mjs';
const c=CANDIDATES.huggies,t='2027-01-01T19:57:57Z';
const rows=[{entry_key:'claim',payload:{method:'productOfferV2',shop_id:c.shop_id,item_id:c.item_id}},{entry_key:'result',payload:{ok:true,estado:'produto_retornado',consultas:1,publicou:false,publicavel:false,shop_id:c.shop_id,item_id:c.item_id,product_url:c.product_url,correspondencias:1,retornados:1,moeda_confirmada:false,variante_compativel:true,preco_min_centavos:7728,preco_max_centavos:7728,consultado_em:t}}];
test('diagnóstico exato, não publicável e não assume moeda',()=>assert.deepEqual(productDiagnostic(c,rows),{fonte:'api_shopee_por_id',preco_min_centavos:7728,preco_max_centavos:7728,moeda_confirmada:false,consultado_em:t,publicavel:false}));
test('segrega produto, variante, diário e valores inválidos',()=>{assert.equal(productDiagnostic(CANDIDATES.personal,rows),null);assert.equal(productDiagnostic({...c,quantidade:41},rows),null);assert.equal(productDiagnostic(c,rows.slice(0,1)),null);const d=structuredClone(rows);d[1].payload.preco_min_centavos=0;assert.equal(productDiagnostic(c,d),null);});

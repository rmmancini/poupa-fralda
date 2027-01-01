import test from 'node:test';import assert from 'node:assert/strict';
import {createHandler} from './shopee-catalog-v55-entry.mjs';
import {BASE,ORIGIN} from './shopee-feed-edge.mjs';
import {prepareBatch} from './shopee-catalog-v51.mjs';
import {CANDIDATES} from './shopee-short-link-v55-once.mjs';
const c=CANDIDATES.huggies, uid='11111111-1111-1111-1111-111111111111',time='2027-01-01T19:41:00Z';
const snap={source_observed_at:time,payload:prepareBatch([[{columns:JSON.stringify({title:'Fralda Huggies Tamanho M 40 Unidades',itemId:c.item_id,price:'90',salePrice:'70',imageLink:'https://down-br.img.susercontent.com/file/fixture',productLink:c.product_url}),updateType:null}]])};
function setup(admin=true,review=true){
 const calls=[];const h=createHandler({env:{get:k=>({SUPABASE_URL:BASE,SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'role'})[k]},net:async(url,req)=>{
 calls.push(url);assert.ok(url.startsWith(BASE+'/'));
 if(url.includes('/auth/v1/user'))return Response.json({id:uid});
 if(url.includes('/rpc/'))return Response.json(admin);
 assert.notEqual(req.method,'POST');
 if(url.includes('v52_snapshots'))return Response.json([snap]);
 if(url.includes('v53_journal'))return Response.json([]);
 if(url.includes('v54_reviews'))return Response.json(review?[{product_url:c.product_url,tamanho:c.tamanho,quantidade:c.quantidade,moeda:'BRL',preco_centavos:7728,conferido_em:time}]:[]);
 if(url.includes('v55_journal'))return Response.json([{entry_key:'claim_huggies',payload:{shop_id:c.shop_id,item_id:c.item_id}},{entry_key:'result_huggies',payload:{ok:true,consultas:1,publicou:false,publicationAllowed:false,consultado_em:time,candidate:{shop_id:c.shop_id,item_id:c.item_id,origin_url:c.product_url,publicavel:false,link_curto_candidato:'https://s.shopee.com.br/fixture'}}}]);
 throw Error('unexpected');
 }});
 return {calls,request:data=>h(new Request('https://fixture.test',{method:'POST',headers:{origin:ORIGIN,authorization:'Bearer a.b.c'},body:JSON.stringify(data)}))};
}
test('status V5.5 somente leitura, link restrito à revisão da conta',async()=>{let x=setup(),r=await(await x.request({acao:'status'})).json();assert.equal(r.versao,'5.5');assert.equal(r.chamadasNovas,0);assert.equal(r.total,1);assert.equal(r.candidatos[0].afiliado.estado,'destino_pendente');assert.equal(r.candidatos[0].publicavel,false);r=await(await setup(true,false).request({acao:'status'})).json();assert.equal(r.candidatos[0].afiliado,null);});
test('não administrador não acessa diário; geração bloqueada',async()=>{const x=setup(false);assert.equal((await x.request({acao:'status'})).status,403);assert.ok(!x.calls.some(u=>u.includes('v55_journal')));assert.equal((await x.request({acao:'gerar'})).status,400);});

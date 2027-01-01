import test from 'node:test';
import assert from 'node:assert/strict';
import {buildShortLinkRequest,inspectShortLinkResponse} from './shopee-short-link-v50.mjs';
import {inspectCandidate} from './shopee-catalog-v50.mjs';
const item='1234567890123456789';
const c=inspectCandidate({columns:JSON.stringify({title:'Fralda Pampers Tamanho G 60 Unidades',itemId:item,price:'120.00',salePrice:'102.38',imageLink:'https://down-br.img.susercontent.com/file/fixture',productLink:'https://shopee.com.br/product/123/'+item})}).candidate;
const payload=shortLink=>({data:{generateShortLink:{shortLink}}});
test('contrato oficial mutation, input originUrl e resultado shortLink; nenhum subId por padrão',()=>{
 const r=buildShortLinkRequest(c);assert.equal(r.ok,true);
 assert.equal(r.request.query,'mutation { generateShortLink(input:{originUrl:"'+c.product_url+'"}) { shortLink } }');
 assert.equal(r.item_id,item);assert.equal(r.publicationAllowed,false);assert.ok(Object.isFrozen(r.request));
});
test('rastreamento opcional só com rótulos fixos não pessoais',()=>{
 const r=buildShortLinkRequest(c,{tracking:true});assert.match(r.request.query,/subIds:\["poupafralda","teste"\]/);
 assert.equal(buildShortLinkRequest(c,{tracking:'yes'}).ok,false);
});
test('não converte URL arbitrária, anúncio trocado, candidato publicado ou injeção',()=>{
 for(const bad of [null,{}, {...c,item_id:'456'}, {...c,shop_id:'123\"},evil'}, {...c,publicavel:true}, {...c,estado:'publicado'}, {...c,product_url:c.product_url+'?x=1'}, {...c,product_url:'https://evil.test/product/123/'+item}, {...c,item_id:Number(item)}]) {
 assert.equal(buildShortLinkRequest(bad).ok,false);assert.equal(inspectShortLinkResponse(bad,payload('https://s.shopee.com.br/fixture')).ok,false);
 }
});
test('aceita formato HTTPS de encurtador e preserva identidade, nunca habilita publicação',()=>{
 for(const url of ['https://s.shopee.com.br/fixture','https://shope.ee/fixture']) {
 const r=inspectShortLinkResponse(c,payload(url));assert.equal(r.ok,true);assert.equal(r.candidate.link_curto_candidato,url);assert.equal(r.candidate.item_id,item);assert.equal(r.candidate.publicavel,false);assert.equal(r.publicationAllowed,false);assert.ok(!Object.hasOwn(r.candidate,'link_afiliado'));
 }
});
test('rejeita host imitador, esquema, credenciais, porta, query, fragmento, caminho e URL de produto',()=>{
 for(const url of [null,[], '', 'http://s.shopee.com.br/a','https://s.shopee.com.br.evil.test/a','https://s.shopee.com.br@evil.test/a','https://user@s.shopee.com.br/a','https://s.shopee.com.br:443/a','https://s.shopee.com.br/a?url=https://evil.test','https://s.shopee.com.br/a#x','https://s.shopee.com.br/%2f','https://s.shopee.com.br/a/../b','https://s.shopee.com.br/','https://s.shopee.com.br/a b',c.product_url])assert.equal(inspectShortLinkResponse(c,payload(url)).ok,false);
});
test('GraphQL parcial com erro falha; mensagens brutas não são retornadas',()=>{
 const r=inspectShortLinkResponse(c,{...payload('https://s.shopee.com.br/fixture'),errors:[{message:'private',extensions:{code:10000}},{code:'10000'},{code:'not_numeric'}]});
 assert.deepEqual(r,{ok:false,reason:'provider_graphql',codes:['10000'],publicationAllowed:false});
});
test('rejeita respostas ausentes, formatos inesperados e resultado em caminho errado',()=>{
 for(const x of [null,[],{}, {data:{shortLink:'https://shope.ee/a'}},{data:{generateShortLink:[]}},{...payload('https://shope.ee/a'),errors:null}]) assert.equal(inspectShortLinkResponse(c,x).ok,false);
 assert.equal(inspectShortLinkResponse(c,{...payload('https://shope.ee/a'),errors:[]}).ok,true);
});

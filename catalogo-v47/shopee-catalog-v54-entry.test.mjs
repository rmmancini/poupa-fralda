import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from './shopee-catalog-v54-entry.mjs';
import {BASE,ORIGIN} from './shopee-feed-edge.mjs';
import {prepareBatch} from './shopee-catalog-v51.mjs';
const uid='11111111-1111-1111-1111-111111111111',uid2='22222222-2222-2222-2222-222222222222';
const row=(id,title)=>({columns:JSON.stringify({title,itemId:id,price:'90',salePrice:'70',imageLink:'https://down-br.img.susercontent.com/file/fixture',productLink:'https://shopee.com.br/product/12/'+id}),updateType:null});
const snap={source_observed_at:'2027-01-01T12:31:03Z',payload:prepareBatch([[row('23','Fralda Huggies Tamanho M 40 Unidades'),row('24','Fralda Personal Tamanho XXG 24 Unidades')]])};
const product_url='https://shopee.com.br/product/12/23';
const save={acao:'conferir',product_url,tamanho:'M',quantidade:40,preco_centavos:7990,moeda:'BRL',variante_confirmada:true,anuncio_disponivel:true,preco_sem_frete:true};
function setup(){
 let user=uid,admin=true,rows=new Map(),writes=0,urls=[];
 const h=createHandler({env:{get:k=>({SUPABASE_URL:BASE,SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'role'})[k]},net:async(url,req)=>{
 urls.push(url);assert.ok(url.startsWith(BASE+'/'));if(url.includes('/auth/v1/user'))return Response.json({id:user});if(url.includes('/rpc/'))return Response.json(admin);
 if(url.includes('v52_snapshots')){assert.equal(req.method,undefined);return Response.json([snap]);}
 if(url.includes('v53_journal'))return Response.json([]);
 assert.ok(url.includes('v54_reviews'));assert.equal(req.headers.authorization,'Bearer role');
 if(req.method==='POST'){writes++;const record=JSON.parse(req.body);assert.equal(record.user_id,user);assert.match(req.headers.Prefer,/merge-duplicates/);rows.set(record.user_id+record.product_url,record);return Response.json([record]);}
 assert.match(url,new RegExp('user_id=eq.'+user));return Response.json([...rows.values()].filter(x=>x.user_id===user));
 }});
 const request=(data,auth=true,origin=ORIGIN)=>h(new Request('https://fixture.test',{method:'POST',headers:{origin,...(auth?{authorization:'Bearer a.b.c'}:{})},body:JSON.stringify(data)}));
 return {request,urls,rows,get writes(){return writes},set user(x){user=x},set admin(x){admin=x}};
}
test('leitura de candidatos, grava uma conferência manual, atualização não duplica, outra conta não vê',async()=>{
 const x=setup();let r=await (await x.request({acao:'status'})).json();assert.equal(r.total,2);assert.ok(r.candidatos.every(c=>c.revisao===null));assert.equal(x.writes,0);
 r=await(await x.request(save)).json();assert.equal(r.revisao.preco_centavos,7990);assert.equal(r.revisao.fonte,'conferencia_manual');assert.equal(r.publicou,false);assert.equal(r.chamadasNovas,0);assert.ok(!('user_id' in r.revisao));
 r=await(await x.request({acao:'status'})).json();assert.equal(r.candidatos.find(c=>c.product_url===product_url).revisao.preco_centavos,7990);assert.ok(r.candidatos.every(c=>c.preco_validado===false&&c.link_validado===false&&c.publicavel===false));
 await x.request({...save,preco_centavos:7090});assert.equal(x.rows.size,1);
 x.user=uid2;r=await(await x.request({acao:'status'})).json();assert.ok(r.candidatos.every(c=>c.revisao===null));assert.equal(x.writes,2);
});
test('rejeita variantes alteradas, dados inválidos, origem diversa, não admins e ações externas',async()=>{
 const x=setup();for(const bad of [{...save,quantidade:41},{...save,tamanho:'G'},{...save,product_url:'https://shopee.com.br/product/12/99'},{...save,preco_centavos:0},{...save,preco_centavos:1000000000},{...save,preco_centavos:1.1},{...save,moeda:'USD'},{...save,variante_confirmada:false},{...save,anuncio_disponivel:false},{...save,preco_sem_frete:false},{...save,user_id:uid2},{acao:'iniciar'},{acao:'generateShortLink'}])assert.equal((await x.request(bad)).status,400);
 assert.equal((await x.request(save,false)).status,401);assert.equal((await x.request(save,true,'https://outro.test')).status,403);x.admin=false;assert.equal((await x.request(save)).status,403);assert.equal(x.writes,0);
});
test('conferência incompatível com o candidato atual não é exibida',async()=>{
 const x=setup();x.rows.set(uid+product_url,{user_id:uid,product_url,tamanho:'G',quantidade:40,preco_centavos:1000,moeda:'BRL',conferido_em:'2027-01-01T12:00:00Z'});
 const r=await(await x.request({acao:'status'})).json();assert.ok(r.candidatos.every(c=>c.revisao===null));
});

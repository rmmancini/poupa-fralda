import test from 'node:test';
import assert from 'node:assert/strict';
import {createCategoryHandler,buildQuery,classifyPage,CATEGORY,LIMIT} from './shopee-category-v49.mjs';
const base='https://opiwcoxnsttvdbsjcqnz.supabase.co',origin='https://rmmancini.github.io';
const env=new Map([['SUPABASE_URL',base],['SUPABASE_ANON_KEY','fake-anon'],['SHOPEE_APP_ID','123'],['SHOPEE_APP_SECRET','fake-secret']]);
const req=(action='status',page=1,headers={})=>new Request('https://example.test',{method:'POST',headers:{origin,authorization:'Bearer aaa.bbb.ccc',...headers},body:JSON.stringify(action==='status'?{acao:action}:action==='consultar'?{acao:action,pagina:page}:action)});
const item=(brand='Pampers',n=1)=>({productName:'Fralda '+brand+' Tamanho G 60 Unidades',priceMin:'90.00',priceMax:'90.00',offerLink:'https://shope.ee/fixture'+n,imageUrl:'https://down-br.img.susercontent.com/fixture'+n});
const payload=(page=1,next=true,nodes=[item(),item('Huggies',2)])=>({data:{productOfferV2:{nodes,pageInfo:{page,limit:20,hasNextPage:next}}}});
function fixture({rows=new Map(),samples=[],admin=true,failWrite}={}){
 let clock=Date.UTC(2027,0,1),calls=[],logs=[];
 const net=async(url,o)=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'admin-fixture'});
  if(url.endsWith('/rpc/crm_is_admin'))return Response.json(admin);
  if(url.includes('/poupa_shopee_category_teste_v49_journal')){
   if(o.method!=='POST')return Response.json([...rows.values()]);
   const {entry_key,payload}=JSON.parse(o.body);
   if(entry_key===failWrite)return new Response(null,{status:503});
   if(rows.has(entry_key))return new Response(null,{status:409});
   rows.set(entry_key,{entry_key,payload,created_at:new Date(clock).toISOString()});return new Response(null,{status:201});
  }
  assert.equal(url,'https://open-api.affiliate.shopee.com.br/graphql');calls.push(JSON.parse(o.body));return Response.json(samples.shift()??payload(calls.length,calls.length===1));
 };
 return {handler:createCategoryHandler({env,net,now:()=>clock,log:l=>logs.push(l)}),advance:ms=>clock+=ms,calls,rows,logs};
}
test('consulta fixa na categoria oficial, sem palavra-chave e com imagem/offerLink',()=>{assert.equal(CATEGORY,101003);assert.equal(LIMIT,20);assert.match(buildQuery(1).query,/productCatId:101003,page:1,limit:20/);assert.match(buildQuery(2).query,/imageUrl/);assert.match(buildQuery(2).query,/offerLink/);assert.doesNotMatch(buildQuery(1).query,/keyword/);assert.throws(()=>buildQuery(3));});
test('classificador homologado preserva cálculos, marcas e fotos; descarta ambiguidade, fraude e duplicata',()=>{
 const a=item(),b=item('Huggies',2),r=classifyPage(payload(1,true,[a,b,a,{...a,productName:'Fralda Pampers Adultos 60 Unidades Tamanho G'},{...a,priceMax:'100.00'},{...a,offerLink:'https://evil.example/1'},{...b,offerLink:'https://shope.ee/fixture3',imageUrl:'https://evil.example/1'}]),1);
 assert.equal(r.aceitas,3);assert.equal(r.com_foto,2);assert.deepEqual(r.marcas,['Pampers','Huggies']);assert.equal(r.ofertas[0].preco_unitario_brl,1.5);assert.equal(r.ofertas[2].imagem_url,null);assert.equal(r.descartes.duplicada,1);
});
test('rejeita contrato de página divergente e erros parciais',()=>{assert.equal(classifyPage(payload(2),1).sucesso,false);assert.equal(classifyPage({...payload(),errors:[{code:10000,message:'private'}]},1).sucesso,false);assert.equal(classifyPage(payload(1,true,[]),1).sucesso,false);});
test('status sem consulta; paginação sob trava global, cooldown e limite de duas',async()=>{
 const x=fixture();assert.equal((await(await x.handler(req())).json()).proxima,1);assert.equal(x.calls.length,0);
 assert.equal((await x.handler(req('consultar',2))).status,409);const r=await(await x.handler(req('consultar',1))).json();assert.equal(r.aceitas,2);assert.equal(x.calls.length,1);
 assert.equal((await x.handler(req('consultar',1))).status,409);assert.equal((await x.handler(req('consultar',2))).status,409);x.advance(15000);assert.equal((await(await x.handler(req())).json()).proxima,2);
 assert.equal((await x.handler(req('consultar',2))).status,200);assert.equal((await x.handler(req('consultar',2))).status,409);assert.equal(x.calls.length,2);assert.equal((await(await x.handler(req())).json()).estado,'concluido');
 for(const v of [JSON.stringify([...x.rows]),...x.logs]){assert.doesNotMatch(v,/fixture|offerLink|fake-secret|Fralda Pampers|90\.00/);}
});
test('dois isolates concorrentes fazem somente uma chamada por página',async()=>{const rows=new Map(),a=fixture({rows}),b=fixture({rows});const rs=await Promise.all([a.handler(req('consultar')),b.handler(req('consultar'))]);assert.deepEqual(rs.map(r=>r.status).sort(),[200,409]);assert.equal(a.calls.length+b.calls.length,1);});
test('erro 10000 termina sem segunda chamada e sem repetir; status conserva código seguro',async()=>{const x=fixture({samples:[{errors:[{code:10000,message:'raw-secret'}]}]});assert.equal((await x.handler(req('consultar'))).status,502);x.advance(15000);assert.equal((await x.handler(req('consultar',2))).status,409);const s=await(await x.handler(req())).json();assert.equal(s.estado,'interrompido');assert.deepEqual(s.resultados[0].codigos,['10000']);assert.doesNotMatch(JSON.stringify(s),/raw-secret/);assert.equal(x.calls.length,1);});
test('ultima página não libera outra; falha de trava ou de resultado não permite repetir',async()=>{const x=fixture({samples:[payload(1,false)]});await x.handler(req('consultar'));x.advance(15000);assert.equal((await x.handler(req('consultar',2))).status,409);const y=fixture({failWrite:'claim-1'});assert.equal((await y.handler(req('consultar'))).status,503);assert.equal(y.calls.length,0);const z=fixture({failWrite:'result-1'});assert.equal((await z.handler(req('consultar'))).status,503);z.advance(61000);assert.equal((await(await z.handler(req())).json()).estado,'interrompido');assert.equal((await z.handler(req('consultar'))).status,409);assert.equal(z.calls.length,1);});
test('usuários não administradores, páginas extras, categoria injetada e origem externa não consomem chamadas',async()=>{const x=fixture({admin:false});assert.equal((await x.handler(req('consultar'))).status,403);const y=fixture();assert.equal((await y.handler(req('consultar',3))).status,400);assert.equal((await y.handler(req({acao:'consultar',pagina:1,productCatId:1}))).status,400);assert.equal((await y.handler(req('consultar',1,{origin:'https://evil.example'}))).status,403);assert.equal(x.calls.length+y.calls.length,0);});

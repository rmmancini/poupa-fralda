import test from 'node:test';
import assert from 'node:assert/strict';
import {createV47Handler,createV48Handler,summarizePage,APPROVED_PAGE_LIMIT,APPROVED_V48_PAGE_LIMIT} from './shopee-feed-v47.mjs';
const base='https://opiwcoxnsttvdbsjcqnz.supabase.co',origin='https://rmmancini.github.io';
const env=new Map([['SUPABASE_URL',base],['SUPABASE_ANON_KEY','fake-anon'],['SHOPEE_APP_ID','123'],['SHOPEE_APP_SECRET','fake-secret']]);
const req=(mode='status-v47',over={})=>new Request('https://example.test',{method:'POST',headers:{origin,authorization:'Bearer aaa.bbb.ccc',...over},body:JSON.stringify(typeof mode==='string'?{diagnostico:mode}:mode)});
const feed=i=>({datafeedId:'secret-catalog-'+i,datafeedName:i===2?'Fraldas':'Geral',referenceId:'secret-ref',description:'fixture',totalCount:'5',date:'fixture',feedMode:'FAKE'});
const list={data:{listItemFeeds:{feeds:[1,2,3,4].map(feed)}}};
const row={columns:'{"productName":"Fralda Pampers secret-product","price":"4.50","imageUrl":"https://example.test/image","offerLink":"https://example.test/oferta","itemId":"secret-item","private_key":"must-not-return"}',updateType:'FAKE'};
const page=(n=2,offset=0)=>({data:{getItemFeedData:{rows:Array.from({length:n},()=>row),pageInfo:{offset,limit:n,totalCount:String(Math.max(5,offset+n+1)),hasMore:true}}}});
function fixture({limit=2,admin=true,journal=new Map(),samples=[],failWrite=null,hold=false,version=47,feedList=list}={}){
 const calls=[],jobs=[],logs=[],waits=[];let clock=1798730000000,release; const gate=new Promise(r=>release=r);
 const net=async(url,o)=>{
  calls.push({url,o});
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'test-user'});
  if(url.endsWith('/rpc/crm_is_admin'))return Response.json(admin);
  if(url.includes('/poupa_shopee_feed_teste_v'+version+'_journal')){
   if(o.method!=='POST')return Response.json([...journal.values()]);
   const {entry_key,payload}=JSON.parse(o.body);
   if(entry_key===failWrite)return new Response(null,{status:503});
   if(journal.has(entry_key))return new Response(null,{status:409});
   journal.set(entry_key,{entry_key,payload,created_at:new Date(clock).toISOString()});return new Response(null,{status:201});
  }
  assert.equal(url,'https://open-api.affiliate.shopee.com.br/graphql');
  const q=JSON.parse(o.body);
  if(q.query.includes('listItemFeeds')){if(hold)await gate;return Response.json(feedList);}
  assert.equal(q.variables.limit,limit);assert.equal(q.variables.offset,version===48?20:0);return Response.json(samples.shift()??page(limit,version===48?20:0));
 };
 const handler=(version===48?createV48Handler:createV47Handler)({env,approvedLimit:limit,net,now:()=>clock,pause:async ms=>{waits.push(ms);clock+=ms;},background:p=>jobs.push(p),log:l=>logs.push(l)});
 return {handler,calls,jobs,logs,waits,journal,provider:()=>calls.filter(c=>c.url.includes('open-api.')),advance:ms=>{clock+=ms;},release:()=>release?.()};
}
test('configuração sem confirmação mantém start bloqueado e status não consulta Shopee',async()=>{const x=fixture({limit:0});const st=await(await x.handler(req())).json();assert.equal(st.estado,'aguardando_limite');assert.equal((await x.handler(req('iniciar-v47'))).status,409);assert.equal(x.provider().length,0);assert.equal(x.journal.size,0);});
test('start assíncrono responde 202 sem esperar o provedor e status recupera resultado',async()=>{const x=fixture({hold:true});const r=await x.handler(req('iniciar-v47'));assert.equal(r.status,202);assert.equal(x.journal.size,1);assert.equal((await(await x.handler(req())).json()).estado,'em_andamento');x.release();await Promise.all(x.jobs);const st=await(await x.handler(req())).json();assert.equal(st.estado,'concluido');assert.equal(st.resultado.consultas,5);assert.equal(st.resultado.amostras.length,4);assert.equal(x.provider().length,5);assert.deepEqual(x.waits,[15000,15000,15000,15000]);assert.equal(st.resultado.amostras[0].ordem,2);assert.equal(st.resultado.amostras[0].fraldasNome,2);assert.deepEqual(st.resultado.amostras[0].marcas,['Pampers']);assert.equal(st.resultado.amostras[0].comFoto,2);for(const raw of [JSON.stringify(st),JSON.stringify([...x.journal]),...x.logs])for(const v of ['secret-catalog','secret-product','secret-item','private_key','must-not-return','example.test','fake-secret','test-user'])assert.ok(!raw.includes(v));});
test('duas instâncias não ultrapassam cinco chamadas, status é somente leitura',async()=>{const journal=new Map();const a=fixture({journal}),b=fixture({journal});const rs=await Promise.all([a.handler(req('iniciar-v47')),b.handler(req('iniciar-v47'))]);assert.deepEqual(rs.map(r=>r.status).sort(),[202,409]);await Promise.all([...a.jobs,...b.jobs]);for(let i=0;i<3;i++)assert.equal((await(await b.handler(req())).json()).estado,'concluido');assert.equal(a.provider().length+b.provider().length,5);});
test('erro Shopee encerra sem repetir e resultado sobrevive atualização',async()=>{const x=fixture({samples:[page(),{errors:[{code:10000,message:'private-error'}]}]});await x.handler(req('iniciar-v47'));await Promise.all(x.jobs);const st=await(await x.handler(req())).json();assert.equal(st.estado,'interrompido');assert.equal(st.resultado.consultas,3);assert.equal(st.resultado.amostras.length,1);assert.deepEqual(st.resultado.codigos,['10000']);assert.ok(!JSON.stringify(st).includes('private-error'));});
test('não chama provedor quando a trava falha; falha de progresso interrompe',async()=>{const a=fixture({failWrite:'claim'});assert.equal((await a.handler(req('iniciar-v47'))).status,503);assert.equal(a.provider().length,0);const b=fixture({failWrite:'stage-1'});await b.handler(req('iniciar-v47'));await Promise.all(b.jobs);assert.equal(b.provider().length,1);assert.equal((await(await b.handler(req())).json()).estado,'interrompido');});
test('resultado final ausente retorna progresso persistido, sem reexecução',async()=>{const x=fixture({failWrite:'result'});await x.handler(req('iniciar-v47'));await Promise.all(x.jobs);x.advance(166000);const st=await(await x.handler(req())).json();assert.equal(st.estado,'interrompido');assert.equal(st.resultado.consultas,5);assert.equal((await x.handler(req('iniciar-v47'))).status,409);assert.equal(x.provider().length,5);});
test('paginação divergente, linhas impossíveis e erro parcial não viram resultados',()=>{const p=page();p.data.getItemFeedData.pageInfo.limit=10;assert.equal(summarizePage(p,2).ok,false);assert.equal(summarizePage({...page(),errors:[{code:10000}]},2).ok,false);assert.equal(summarizePage(page(),25).ok,false);});
test('nonadmin, origem e parâmetros do cliente bloqueados',async()=>{const a=fixture({admin:false});assert.equal((await a.handler(req('iniciar-v47'))).status,403);const b=fixture();assert.equal((await b.handler(req({diagnostico:'iniciar-v47',limit:20}))).status,400);assert.equal((await b.handler(req('iniciar-v47',{origin:'https://evil.test'}))).status,403);assert.equal(a.provider().length+b.provider().length,0);});

test('limite homologado de 20: cinco chamadas e 80 linhas no máximo, sem persistir produtos',async()=>{
 assert.equal(APPROVED_PAGE_LIMIT,20);
 const x=fixture({limit:APPROVED_PAGE_LIMIT});const initial=await(await x.handler(req())).json();assert.equal(initial.estado,'pronto');assert.equal(initial.limitePorCatalogo,20);assert.equal(x.provider().length,0);
 assert.equal((await x.handler(req('iniciar-v47'))).status,202);await Promise.all(x.jobs);
 const st=await(await x.handler(req())).json();assert.equal(st.estado,'concluido');assert.equal(st.resultado.consultas,5);assert.equal(st.resultado.amostras.reduce((n,a)=>n+a.linhas,0),80);assert.equal(x.provider().length,5);
 assert.equal(st.resultado.publicou,false);assert.ok(!JSON.stringify(st).includes('secret-product'));
});
test('limite local permanece 20 mesmo se a API permite 500',async()=>{
 for(const limit of [21,500]){const x=fixture({limit});assert.equal((await x.handler(req('iniciar-v47'))).status,409);assert.equal(x.provider().length,0);assert.equal(x.journal.size,0);}
});

// Regressão: os campos observados no diário real incluem imageLink e productLink.
// Valores abaixo são sintéticos; nenhum produto ou URL real foi recuperado.
test('reconhece imageLink sem confundir productLink com oferta afiliada',()=>{
 const p=page(2);p.data.getItemFeedData.rows=[{columns:JSON.stringify({title:'Fralda Pampers G 60 un fictícia',price:'80',salePrice:'75',itemId:'synthetic-id',imageLink:'https://example.test/image',productLink:'https://example.test/product'}),updateType:'FAKE'},{columns:JSON.stringify({title:'Fralda Huggies fictícia',price:'80',image_link:'https://example.test/image',product_link:'https://example.test/product'}),updateType:'FAKE'}];
 const a=summarizePage(p,2);assert.equal(a.ok,true);assert.equal(a.comFoto,2);assert.equal(a.comLink,2);assert.equal(a.comLinkOferta,0);assert.equal(a.fraldasNome,2);assert.deepEqual(a.marcas,['Pampers','Huggies']);assert.ok(!JSON.stringify(a).includes('example.test'));
});
test('imageLink ausente ou não HTTPS não conta como foto',()=>{
 for(const imageLink of [null,'','http://example.test/image','javascript:alert(1)','https://user:pass@example.test/image']){const p=page(2);p.data.getItemFeedData.rows=Array.from({length:2},()=>({columns:JSON.stringify({title:'Produto fictício',price:'5',imageLink}),updateType:'FAKE'}));const a=summarizePage(p,2);assert.equal(a.ok,true);assert.equal(a.comFoto,0);}
});

const list48={data:{listItemFeeds:{feeds:[1,2,3,4].map(i=>({...feed(i),totalCount:'10000'}))}}};
const req48=(mode='status-v48',over={})=>req(mode,over);
test('V4.8: 400 linhas a partir do índice 20, cinco chamadas, leitura de status sem nova consulta',async()=>{
 assert.equal(APPROVED_V48_PAGE_LIMIT,100);const x=fixture({version:48,limit:100,feedList:list48});
 const st0=await(await x.handler(req48())).json();assert.equal(st0.versao,'4.8-diagnostico');assert.equal(st0.offset,20);assert.equal(st0.limitePorCatalogo,100);assert.equal(st0.estado,'pronto');assert.equal(x.provider().length,0);
 assert.equal((await x.handler(req48('iniciar-v48'))).status,202);await Promise.all(x.jobs);const st=await(await x.handler(req48())).json();assert.equal(st.estado,'concluido');assert.equal(st.resultado.consultas,5);assert.equal(st.resultado.amostras.reduce((n,a)=>n+a.linhas,0),400);assert.ok(st.resultado.amostras.every(a=>a.offset===20));assert.deepEqual(x.waits,[15000,15000,15000,15000]);assert.equal(x.provider().length,5);assert.equal(st.resultado.publicou,false);assert.ok(!JSON.stringify(st).includes('secret-product'));
 assert.equal((await x.handler(req48('iniciar-v48'))).status,409);assert.equal(x.provider().length,5);
});
test('V4.8 não repete primeiras 20 linhas nem solicita catálogo que não tem novos índices',async()=>{
 const many={data:{listItemFeeds:{feeds:[{...feed(1),totalCount:'20'},...list48.data.listItemFeeds.feeds.slice(1)]}}};const x=fixture({version:48,limit:100,feedList:many});await x.handler(req48('iniciar-v48'));await Promise.all(x.jobs);const d=await(await x.handler(req48())).json();assert.equal(d.resultado.amostras.length,3);assert.equal(d.resultado.consultas,4);assert.equal(d.resultado.resultado,'amostragem_parcial');assert.equal(x.provider().length,4);
});
test('V4.8: página parcial no final do catálogo, índice e hasMore coerentes',()=>{
 const p=page(100,20);p.data.getItemFeedData.rows=p.data.getItemFeedData.rows.slice(0,3);p.data.getItemFeedData.pageInfo={offset:20,limit:100,totalCount:'23',hasMore:false};assert.equal(summarizePage(p,100,20).linhas,3);
 assert.equal(summarizePage(p,100,0).ok,false);p.data.getItemFeedData.pageInfo.hasMore=true;assert.equal(summarizePage(p,100,20).ok,false);
});
test('V4.8: trava única e limite local 100, parâmetros e versão rejeitados',async()=>{
 for(const limit of [0,101,500]){const x=fixture({version:48,limit,feedList:list48});assert.equal((await x.handler(req48('iniciar-v48'))).status,409);assert.equal(x.provider().length,0);}
 const journal=new Map(),a=fixture({version:48,limit:100,feedList:list48,journal}),b=fixture({version:48,limit:100,feedList:list48,journal});assert.equal((await a.handler(req('iniciar-v47'))).status,400);assert.equal((await a.handler(req({diagnostico:'iniciar-v48',offset:0}))).status,400);const rs=await Promise.all([a.handler(req48('iniciar-v48')),b.handler(req48('iniciar-v48'))]);assert.deepEqual(rs.map(x=>x.status).sort(),[202,409]);await Promise.all([...a.jobs,...b.jobs]);assert.equal(a.provider().length+b.provider().length,5);
});
test('V4.8: desconto apenas indício numérico, imagem e link de produto não implicam comissão',()=>{
 const p=page(2,20);p.data.getItemFeedData.rows=[{columns:JSON.stringify({title:'Fralda Pampers fictícia',price:'80',salePrice:'70',imageLink:'https://example.test/image',productLink:'https://example.test/product'}),updateType:'FAKE'},{columns:JSON.stringify({title:'Fralda Huggies fictícia',price:'70',salePrice:'80',imageLink:'https://example.test/image',productLink:'https://example.test/product'}),updateType:'FAKE'}];const d=summarizePage(p,2,20);assert.equal(d.comPrecoVenda,2);assert.equal(d.comVendaAbaixoPreco,1);assert.equal(d.comFoto,2);assert.equal(d.comLink,2);assert.equal(d.comLinkOferta,0);assert.equal(d.fraldasNome,2);assert.ok(!JSON.stringify(d).includes('example.test'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createV46Handler,inspectSample,RUN_KEY} from './shopee-feed-v46.mjs';
const origin='https://rmmancini.github.io',base='https://opiwcoxnsttvdbsjcqnz.supabase.co';
const env=new Map([['SUPABASE_URL',base],['SUPABASE_ANON_KEY','fake-anon'],['SHOPEE_APP_ID','123'],['SHOPEE_APP_SECRET','fake-secret']]);
const req=(body={diagnostico:'catalogos-v46'},headers={})=>new Request('https://example.test',{method:'POST',headers:{origin,authorization:'Bearer aaa.bbb.ccc',...headers},body:JSON.stringify(body)});
const feed=(i,name='Geral',totalCount='5')=>({datafeedId:'secret-id-'+i,datafeedName:name,referenceId:'secret-ref',description:'fixture',totalCount,date:'fixture',feedMode:'SINTETICO'});
const list=(...feeds)=>({data:{listItemFeeds:{feeds}}});
const detail=(columns='{"productName":"Fralda Huggies secret-product","price":"3.50","imageUrl":"https://example.test/img","offerLink":"https://example.test/affiliate"}')=>({data:{getItemFeedData:{rows:[{columns,updateType:'SINTETICO'}],pageInfo:{offset:0,limit:1,totalCount:'5',hasMore:true}}}});
function fixture({admin=true,user=true,payload=list(feed(1),feed(2,'Fraldas'),feed(3),feed(4)),samples=[],state={claimed:false},lockStatus=null}={}){
 const requests=[],logs=[],waits=[];
 const net=async(url,opts)=>{
  requests.push({url,opts});
  if(url.endsWith('/auth/v1/user'))return Response.json(user?{id:'test-user'}:{},{status:user?200:401});
  if(url.endsWith('/rpc/crm_is_admin'))return Response.json(admin);
  if(url.endsWith('/poupa_shopee_feed_teste_v46_once')){
   assert.deepEqual(JSON.parse(opts.body),{run_key:RUN_KEY});assert.equal(opts.headers.Prefer,'return=minimal');
   if(lockStatus!==null)return new Response(null,{status:lockStatus});
   if(state.claimed)return new Response(null,{status:409});state.claimed=true;return new Response(null,{status:201});
  }
  assert.equal(url,'https://open-api.affiliate.shopee.com.br/graphql');const q=JSON.parse(opts.body);
  if(q.query.includes('listItemFeeds'))return Response.json(payload);
  const s=samples.shift()??detail();return s instanceof Response?s:Response.json(s);
 };
 const handler=createV46Handler({env,net,now:()=>1798722000000,pause:async ms=>waits.push(ms),log:l=>logs.push(l)});
 return {handler,requests,logs,waits,provider:()=>requests.filter(c=>c.url.includes('open-api.'))};
}
test('máximo cinco chamadas sequenciais, prioridade aos metadados, sem dados brutos',async()=>{
 const x=fixture(),r=await x.handler(req()),d=await r.json(),p=x.provider();
 assert.equal(r.status,200);assert.equal(d.consultas,5);assert.equal(d.travaConsumida,true);assert.equal(d.salvou,false);assert.equal(d.publicou,false);
 assert.deepEqual(d.amostras.map(a=>a.ordem),[2,1,3,4]);assert.deepEqual(x.waits,[15000,15000,15000,15000]);assert.equal(p.length,5);
 assert.equal(p[1].opts.body.includes('secret-id-2'),true);assert.match(p[1].opts.headers.Authorization,/^SHA256 Credential=123, Timestamp=\d+, Signature=[a-f0-9]{64}$/);
 for(const a of d.amostras){assert.equal(a.fraldaNoNome,true);assert.deepEqual(a.marcas,['Huggies']);assert.equal(a.fotoHttps,true);assert.equal(a.linkOfertaHttps,true);assert.equal(a.precoNumerico,true);}
 for(const raw of [JSON.stringify(d),...x.logs])for(const secret of ['secret-id','secret-ref','secret-product','fake-secret','test-user','example.test'])assert.ok(!raw.includes(secret));
});
test('trava compartilhada impede chamadas em outros isolates e concorrência',async()=>{
 const state={claimed:false},a=fixture({state}),b=fixture({state});const rs=await Promise.all([a.handler(req()),b.handler(req())]);
 assert.deepEqual(rs.map(r=>r.status).sort(),[200,429]);assert.equal(a.provider().length+b.provider().length,5);assert.equal((await a.handler(req())).status,429);
});
test('sem trava confirmada, nenhuma chamada externa',async()=>{for(const lockStatus of [200,400,403,409,500]){const x=fixture({lockStatus});assert.ok([429,503].includes((await x.handler(req())).status));assert.equal(x.provider().length,0);}});
test('origem, corpo, JWT e não administrador bloqueados',async()=>{for(const [options,request] of [[{},req({diagnostico:'catalogos-v46',limit:10})],[{},req(undefined,{origin:'https://bad.test'})],[{},req(undefined,{authorization:'Bearer x'})],[{admin:false},req()],[{user:false},req()]]){const x=fixture(options);assert.ok([400,401,403].includes((await x.handler(request)).status));assert.equal(x.provider().length,0);}});
test('stop imediato diante de GraphQL 10000 preservando amostra anterior',async()=>{const x=fixture({samples:[detail(),{errors:[{code:10000,message:'raw-error'}]}]});const r=await x.handler(req()),d=await r.json();assert.equal(r.status,502);assert.equal(d.consultas,3);assert.equal(d.amostras.length,1);assert.deepEqual(d.codigos,['10000']);assert.equal(x.provider().length,3);assert.ok(!JSON.stringify(d).includes('raw-error'));});
test('sem retry após HTTP, dados malformados ou lista vazia',async()=>{for(const [options,calls] of [[{samples:[new Response(null,{status:429})]},2],[{samples:[{}]},2],[{payload:list()},1],[{payload:{errors:[{code:10000}]}},1]]){const x=fixture(options);await x.handler(req());assert.equal(x.provider().length,calls);}});
test('lista com mais de quatro catálogos respeita limite e indica parcial',async()=>{const x=fixture({payload:list(...Array.from({length:7},(_,i)=>feed(i)))});const d=await (await x.handler(req())).json();assert.equal(d.consultas,5);assert.equal(d.resultado,'amostragem_parcial');assert.equal(d.lista.nonemptyFeeds,7);});
test('vazios não são consultados e não se confunde marca sem fralda',async()=>{const x=fixture({payload:list(feed(1,'Geral',0),feed(2,'Geral',5)),samples:[detail('{"name":"Huggies lenço","price":"x","image":"http://example.test","url":"javascript:alert(1)"}')]});const d=await(await x.handler(req())).json();assert.equal(d.consultas,2);const a=d.amostras[0];assert.equal(a.ordem,2);assert.deepEqual(a.marcas,[]);assert.equal(a.fraldaNoNome,false);assert.equal(a.precoNumerico,false);assert.equal(a.fotoHttps,false);assert.equal(a.linkHttps,false);});
test('formato desconhecido e lista JSON não são interpretados',()=>{for(const raw of ['[]','foo;bar',null]){const x=inspectSample(raw);assert.equal(x.fraldaNoNome,false);assert.equal(x.linkOfertaHttps,false);assert.deepEqual(x.marcas,[]);}});

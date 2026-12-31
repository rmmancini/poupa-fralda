import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from './shopee-feed-edge.mjs';
const origin='https://rmmancini.github.io', auth='Bearer aaa.bbb.ccc';
const base='https://opiwcoxnsttvdbsjcqnz.supabase.co';
const env=new Map([['SUPABASE_URL',base],['SUPABASE_ANON_KEY','fake-anon'],['SHOPEE_APP_ID','123'],['SHOPEE_APP_SECRET','dummy-secret']]);
const req=(body={diagnostico:'feed'},headers={})=>new Request('https://example.test',{method:'POST',headers:{origin,authorization:auth,...headers},body:JSON.stringify(body)});
const f=(id='fake-feed',name='Fraldas',totalCount='5')=>({datafeedId:id,datafeedName:name,referenceId:'fake-ref',description:'fixture',totalCount,date:'fixture',feedMode:'SINTETICO'});
const list=(...feeds)=>({data:{listItemFeeds:{feeds}}});
const detail={data:{getItemFeedData:{rows:[{columns:'{"productName":"FAKE-ITEM","price":3,"imageUrl":"https://example.test","offerLink":"secret-link"}',updateType:'SINTETICO'}],pageInfo:{offset:0,limit:1,totalCount:'5',hasMore:true}}}};
function fixture({admin=true,user=true,payload=list(f()),sample=detail,configuration=env}={}){
 const calls=[],logs=[],waits=[];
 const net=async(url,opts)=>{
  calls.push({url,opts});if(url.endsWith('/auth/v1/user'))return Response.json(user?{id:'test-user'}:{},{status:user?200:401});
  if(url.endsWith('/rpc/crm_is_admin'))return Response.json(admin);
  if(url!=='https://open-api.affiliate.shopee.com.br/graphql')throw Error('unexpected url');
  const q=JSON.parse(opts.body);return Response.json(q.query.includes('listItemFeeds')?payload:sample);
 };
 const handler=createHandler({env:configuration,net,now:()=>1798722000000,pause:async ms=>waits.push(ms),log:l=>logs.push(l)});
 return {handler,calls,logs,waits,provider:()=>calls.filter(c=>c.url.includes('open-api.'))};
}
test('origem, JWT e formato inválidos não acionam API',async()=>{const z=fixture();assert.equal((await z.handler(req({}, {origin:'https://bad.test'}))).status,403);assert.equal((await z.handler(req({}, {authorization:'Bearer x'}))).status,401);assert.equal((await z.handler(req({diagnostico:'feed',limit:500}))).status,400);assert.equal(z.calls.length,0);});
test('sessão inválida ou usuário não administrador bloqueiam provedor',async()=>{for(const opt of [{user:false},{admin:false}]){const z=fixture(opt);assert.ok([401,403].includes((await z.handler(req())).status));assert.equal(z.provider().length,0);}});
test('sem configuração falha sem chamar serviços',async()=>{const z=fixture({configuration:new Map()});assert.equal((await z.handler(req())).status,503);assert.equal(z.calls.length,0);});
test('lista e detalhe com assinatura e intervalo; nunca vaza identificador ou linha',async()=>{const z=fixture({payload:list(f('other','Geral'),f('fake-feed','Fraldas'))});const r=await z.handler(req()), data=await r.json();assert.equal(r.status,200);assert.equal(data.consultas,2);assert.equal(data.lista.feedCount,2);assert.equal(data.selecao,'metadados_fraldas');assert.equal(data.amostra.rowCount,1);assert.deepEqual(data.amostra.signals,['nome','preco','foto','link']);assert.deepEqual(z.waits,[15000]);const prov=z.provider();assert.equal(prov.length,2);assert.equal(JSON.parse(prov[1].opts.body).variables.id,'fake-feed');for(const x of prov){assert.match(x.opts.headers.Authorization,/^SHA256 Credential=123, Timestamp=\d+, Signature=[a-f0-9]{64}$/);assert.equal(x.opts.redirect,'error');}for(const raw of [JSON.stringify(data),...z.logs])for(const value of ['fake-feed','FAKE-ITEM','secret-link','dummy-secret','test-user'])assert.ok(!raw.includes(value));assert.equal((await z.handler(req())).status,429);assert.equal(z.provider().length,2);});
test('lista vazia ou com feeds vazios não consulta detalhe',async()=>{for(const p of [list(),list(f('empty','Fraldas',0))]){const z=fixture({payload:p});const d=await (await z.handler(req())).json();assert.equal(d.resultado,'sem_feed_nao_vazio');assert.equal(d.consultas,1);assert.equal(z.provider().length,1);assert.equal(d.amostra,null);}});
test('erro 10000 na lista interrompe sem retry ou detalhe',async()=>{const z=fixture({payload:{errors:[{message:'não divulgar',extensions:{code:10000}}]}});const r=await z.handler(req()),d=await r.json();assert.equal(r.status,502);assert.deepEqual(d.codigos,['10000']);assert.equal(z.provider().length,1);assert.ok(!JSON.stringify(d).includes('não divulgar'));});
test('erro detalhe preserva somente contagens da lista e não repete',async()=>{const z=fixture({sample:{errors:[{code:10000}]}});const r=await z.handler(req()),d=await r.json();assert.equal(r.status,502);assert.equal(d.lista.feedCount,1);assert.equal(d.consultas,2);assert.equal(z.provider().length,2);assert.deepEqual(d.codigos,['10000']);});
test('concorrrência no mesmo isolate não gera consultas extras',async()=>{const z=fixture();const rs=await Promise.all([z.handler(req()),z.handler(req())]);assert.deepEqual(rs.map(r=>r.status).sort(),[200,429]);assert.equal(z.provider().length,2);});

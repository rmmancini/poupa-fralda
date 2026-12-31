import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(process.env.POUPA_TEST_INDEX||new URL('../index.html',import.meta.url),'utf8');
const fn=html.slice(html.indexOf('async function shopeeFeedTest(){'),html.indexOf('$("shopee-feed-test").onclick=shopeeFeedTest;'));
function setup(opts={}){
 const nodes=new Map(),calls=[],storage=[];
 const $=id=>{if(!nodes.has(id))nodes.set(id,{disabled:false,textContent:''});return nodes.get(id);};
 const ctx=vm.createContext({$: $,engAmbiente:'teste',currentUserId:'admin-fixture',sb:{auth:{getSession:async()=>({data:{session:{access_token:'fake'}}})}},shopeeBusy:false,shopeeFeedAttempted:false,shopeeNext:0,sessionEpoch:1,mesmaSessao:()=>true,shopeeCoverageDraw:()=>{},shopeeMoreState:()=>{},sessionStorage:{setItem:(...x)=>storage.push(x)},SUPABASE_URL:'https://fake.example',SUPABASE_ANON_KEY:'fake-key',AbortSignal,fetch:async(url,o)=>{calls.push({url,o});return {status:200,ok:true,json:async()=>({ambiente:'teste',versao:'4.6-diagnostico',consultas:2,travaConsumida:true,salvou:false,publicou:false,sucesso:true,lista:{feedCount:1,nonemptyFeeds:1},amostras:[{ordem:1,registros:'9',linhas:1,format:'json_objeto',metadadosFralda:true,marcas:['Huggies','not-a-real-field'],precoNumerico:true,fotoHttps:false,linkOfertaHttps:true}],resultado:'amostragem_concluida'})}},...opts});
 vm.runInContext(fn,ctx);
 return {ctx,nodes,calls,storage};
}
test('controle explícito e isolado; sem invocação automática',()=>{assert.match(html,/<details id="shopee-feed-tools" hidden>/);assert.equal((html.match(/\/functions\/v1\/shopee-feed-teste-v46/g)||[]).length,1);assert.equal((html.match(/shopeeFeedTest\(\);/g)||[]).length,0);assert.match(html,/\$\("shopee-feed-test"\)\.onclick=shopeeFeedTest/);assert.match(html,/shopee-interface-teste-v41/);});
test('fora de teste ou sem sessão não consulta',async()=>{for(const opts of [{engAmbiente:'prod'},{currentUserId:null},{shopeeBusy:true}]){const x=setup(opts);await vm.runInContext('shopeeFeedTest()',x.ctx);assert.equal(x.calls.length,0);}});
test('diagnóstico manual único, dados agregados e sem nova tentativa',async()=>{const x=setup();await vm.runInContext('shopeeFeedTest()',x.ctx);assert.equal(x.calls.length,1);assert.deepEqual(JSON.parse(x.calls[0].o.body),{diagnostico:'catalogos-v46'});assert.equal(x.storage.length,1);assert.match(x.nodes.get('shopee-feed-status').textContent,/Catálogos: 1/);assert.match(x.nodes.get('shopee-feed-status').textContent,/Catálogo 1: 1 amostra/);assert.match(x.nodes.get('shopee-feed-status').textContent,/Marcas: Huggies/);assert.doesNotMatch(x.nodes.get('shopee-feed-status').textContent,/not-a-real-field/);assert.ok(x.nodes.get('shopee-feed-test').disabled);await vm.runInContext('shopeeFeedTest()',x.ctx);assert.equal(x.calls.length,1);});

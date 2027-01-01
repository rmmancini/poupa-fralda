import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(process.env.POUPA_TEST_INDEX||new URL('../index.html',import.meta.url),'utf8');
const fn=html.slice(html.indexOf('async function shopeeCatalogV50Status(){'),html.indexOf('function shopeeCategorySummary(d){'));
function setup({admin=true,count=0,env='teste',error=null,valid=true}={}){
 const nodes=new Map(),calls=[],$=id=>{if(!nodes.has(id))nodes.set(id,{disabled:false,textContent:''});return nodes.get(id);};
 const sb={rpc:async(name)=>{calls.push(name);return {data:admin}},from:(name)=>{calls.push(name);return {select:async(fields,options)=>{calls.push([fields,options]);return {count,error}}}}};
 const ctx=vm.createContext({$,sb,engAmbiente:env,currentUserId:'admin-fixture',sessionEpoch:1,mesmaSessao:()=>valid,fetch:()=>{throw Error('rede proibida')}});
 vm.runInContext(fn,ctx);return {ctx,nodes,calls};
}
test('painel V5.0 de status, consultas antigas ocultas e bloqueadas',()=>{assert.match(html,/catálogo V5.5 em homologação/);assert.match(html,/id="shopee-legacy-controls" hidden inert/);assert.match(html,/async function shopeeLoad\(legacy,more\)\{\s*if\(SHOPEE_V50_PREP\)return/);assert.match(html,/async function shopeePhotoTest\(\)\{\s*if\(SHOPEE_V50_PREP\)return/);});
test('exibe contagem administrativa sem chamar Shopee',async()=>{const x=setup({count:2});await vm.runInContext('shopeeCatalogV50Status()',x.ctx);assert.match(x.nodes.get('shopee-catalog-v50-result').textContent,/2 candidato/);assert.equal(x.calls[1],'poupa_shopee_catalog_teste_v50');assert.equal(x.calls[2][1].head,true);assert.equal(x.calls[2][1].count,'exact');});
test('não admin, produção e troca de sessão não consultam tabela',async()=>{for(const opts of [{admin:false},{env:'prod'},{valid:false}]){const x=setup(opts);await vm.runInContext('shopeeCatalogV50Status()',x.ctx);assert.ok(x.calls.length<=1);}});
test('erro ou contagem inválida não inventa resultado',async()=>{for(const opts of [{error:'fixture'},{count:null}]){const x=setup(opts);await vm.runInContext('shopeeCatalogV50Status()',x.ctx);assert.match(x.nodes.get('shopee-catalog-v50-result').textContent,/indisponível/);}});

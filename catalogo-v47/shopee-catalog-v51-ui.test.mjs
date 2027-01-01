import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(process.env.POUPA_TEST_INDEX||new URL('../index.html',import.meta.url),'utf8');
const fn=html.slice(html.indexOf('async function shopeeCatalogV51Status(){'),html.indexOf('async function shopeeCatalogV50Status(){'));
function setup({status=200,valid=true,env='teste',payload={}}={}){
 const nodes=new Map(),calls=[];
 const el=(tag,cls,textContent='')=>({tag,cls,textContent,children:[],append(...x){this.children.push(...x)},appendChild(x){this.children.push(x)},replaceChildren(){this.children=[]}});
 const $=id=>{if(!nodes.has(id))nodes.set(id,el('div',''));return nodes.get(id);};
 const ctx=vm.createContext({$,el,sb:{auth:{getSession:async()=>({data:{session:{access_token:'test'}}})}},engAmbiente:env,currentUserId:'fixture',sessionEpoch:1,mesmaSessao:()=>valid,SUPABASE_URL:'https://example.test',SUPABASE_ANON_KEY:'test',AbortSignal,fetch:async(url,opts)=>{calls.push({url,body:JSON.parse(opts.body)});return {status,ok:status===200,json:async()=>({sucesso:true,ambiente:'teste',versao:'5.1',publicou:false,estado:'aguardando_autorizacao',chamadasReservadas:0,linhas:0,totalCandidatos:0,candidatos:[],...payload})}}});
 vm.runInContext(fn,ctx);return {ctx,nodes,calls};
}
test('V5.1 somente status, sem botão de importação nem consultas antigas acessíveis',()=>{assert.match(html,/catálogo V5.8 em homologação/);assert.match(html,/id="shopee-legacy-controls" hidden inert/);assert.match(html,/id="shopee-catalog-v50" hidden inert/);assert.doesNotMatch(fn,/acao:\s*"iniciar"/);});
test('estado inicial e leitura passiva, sem Shopee',async()=>{const x=setup();await vm.runInContext('shopeeCatalogV51Status()',x.ctx);assert.equal(x.calls.length,1);assert.deepEqual(x.calls[0].body,{acao:'status'});assert.match(x.nodes.get('shopee-catalog-v51-result').textContent,/0\/5/);});
test('candidatos sem link, preço ou HTML injetado',async()=>{const x=setup({payload:{estado:'concluido',chamadasReservadas:5,linhas:500,totalCandidatos:1,candidatos:[{nome:'<img onerror=alert(1)>',marca:'Pampers',tamanho:'M',quantidade:84}]}});await vm.runInContext('shopeeCatalogV51Status()',x.ctx);const cards=x.nodes.get('shopee-catalog-v51-list').children;assert.equal(cards.length,1);assert.equal(cards[0].children[0].textContent,'<img onerror=alert(1)>');assert.equal(cards[0].children[2].textContent,'Preço e link em validação');});
test('sem sessão válida ou fora do ambiente nenhuma consulta; 403 não mostra candidatos',async()=>{for(const opts of [{valid:false},{env:'prod'},{status:403}]){const x=setup(opts);await vm.runInContext('shopeeCatalogV51Status()',x.ctx);assert.equal(x.calls.length,opts.status===403?1:0);assert.equal(x.nodes.get('shopee-catalog-v51-list')?.children.length??0,0);}});

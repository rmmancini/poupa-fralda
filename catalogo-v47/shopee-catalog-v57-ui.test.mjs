import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';import {SEEDS} from './shopee-product-v57-seeds.mjs';
const html=readFileSync(process.env.POUPA_TEST_INDEX||new URL('../index.html',import.meta.url),'utf8');
const fn=html.slice(html.indexOf('function shopeeV57Candidate('),html.indexOf('var shopeeV52Rows=[]'));
function setup(){const nodes=new Map(),calls=[],opts={status:200,valid:true};
 const el=(tag,cls,textContent='')=>({tag,cls,textContent,children:[],append(...v){this.children.push(...v)},appendChild(v){this.children.push(v)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(){}}),$=id=>{if(!nodes.has(id))nodes.set(id,el('div',''));return nodes.get(id)};
 const rows=SEEDS.map((c,i)=>({...c,estado:i===0?'retornado':'pendente',resultado:i===0?{preco_centavos:7200,moeda_confirmada:false,publicavel:false,consultado_em:'2027-01-01T20:00:00Z',imagem_url:'https://down-br.img.susercontent.com/file/fixture',link_afiliado:'https://s.shopee.com.br/fixture'}:null}));
 const ctx=vm.createContext({$,el,document:{createTextNode:x=>x},shopeePhoto:x=>x,engAmbiente:'teste',currentUserId:'admin',sessionEpoch:1,mesmaSessao:()=>opts.valid,sb:{auth:{getSession:async()=>({data:{session:{access_token:'test'}}})}},SUPABASE_URL:'https://fixture.test',SUPABASE_ANON_KEY:'anon',AbortSignal,fetch:async(url,req)=>{calls.push({url,body:JSON.parse(req.body)});return {status:opts.status,ok:opts.status===200,json:async()=>({sucesso:true,ambiente:'teste',versao:'5.7',publicou:false,chamadasNovas:0,total:16,reservadas:1,concluidas:1,retornados:1,candidatos:rows})}}});
 vm.runInContext(fn,ctx);return {ctx,$,calls,opts};
}
test('V5.7 somente status administrativo; valor sem moeda, link de teste, fila sem oferta',async()=>{const x=setup();await vm.runInContext('shopeeV57Status()',x.ctx);assert.deepEqual(x.calls[0].body,{acao:'status'});assert.match(x.$('shopee-catalog-v57-result').textContent,/1\/8 chamadas reservadas/);const list=x.$('shopee-catalog-v57-list');assert.equal(list.children.length,2);const card=list.children[0];assert.match(card.children.at(-1).textContent,/moeda não confirmada/);assert.equal(card.children[3].href,'https://s.shopee.com.br/fixture');assert.match(list.children[1].children[0].textContent,/15 candidatos/);x.opts.status=403;await vm.runInContext('shopeeV57Status()',x.ctx);assert.equal(list.children.length,0);});
test('painel legado não reabilitado, executor não chamado e limpeza ao trocar sessão',()=>{assert.match(html,/id="shopee-catalog-v57" hidden/);assert.match(html,/id="shopee-legacy-controls" hidden inert/);assert.doesNotMatch(fn,/v57-once|acao.*consultar/);assert.match(html,/function shopeeReset\(\)\{\s*\$\("shopee-catalog-v57"\).hidden=engAmbiente!=="teste"\|\|!currentUserId/);});

test('V5.8 calcula o menor preço real informado, sem desconto presumido, com método e custo unitário',()=>{
 const x=setup();const best=vm.runInContext('shopeeV58Lowest("191,67","201,75","Cartão",56,true)',x.ctx);
 assert.equal(best.cents,19167);assert.equal(best.methods[0],"Pix");assert.equal(best.unit,191.67/56);
 assert.equal(vm.runInContext('shopeeV58Lowest("100","90","Boleto",40,true).methods[0]',x.ctx),"Boleto");
 assert.equal(vm.runInContext('shopeeV58Lowest("100","100","Cartão",40,true).methods.length',x.ctx),2);
 assert.equal(vm.runInContext('shopeeV58Lowest("","99,90","Cartão",40,true).entries.length',x.ctx),1);
 for(const expr of ['"","","",40,true','"0","100","Cartão",40,true','"1.234,50","","",40,true','"100","90","",40,true','"100","","",40,false','"100","","",0,true'])assert.equal(vm.runInContext('shopeeV58Lowest('+expr+')',x.ctx),null);
});
test('V5.8 não apresenta preço unitário da API como oferta nem aplica descontos estimados',async()=>{
 const x=setup();await vm.runInContext('shopeeV57Status()',x.ctx);
 const card=x.$('shopee-catalog-v57-list').children[0];assert.match(card.children.at(-1).textContent,/Referência da API/);
 const review=card.children[1],details=review.children[2];assert.match(details.children[0].textContent,/Conferir menor preço/);
 assert.match(review.children[1].textContent,/Nenhum preço/);
 const pix=details.children[3],other=details.children[5],select=details.children[7],check=details.children[8].children[0],button=details.children[9],result=review.children[0];
 pix.value='191,67';other.value='201,75';select.value='Cartão';check.checked=true;button.onclick();
 assert.match(result.children[1].textContent,/191,67.*Pix/);assert.match(result.children[3].textContent,/201,75.*Cartão/);
 check.checked=false;button.onclick();assert.equal(result.children.length,0);assert.equal(x.calls.length,1);
});

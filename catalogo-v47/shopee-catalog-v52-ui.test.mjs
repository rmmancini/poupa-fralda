import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(process.env.POUPA_TEST_INDEX||new URL('../index.html',import.meta.url),'utf8');
const fn=html.slice(html.indexOf('var shopeeV52Rows=[]'),html.indexOf('async function shopeeCatalogV51Status(){'));
const candidate={nome:'Fralda Huggies M 40 Unidades',marca:'Huggies',tamanho:'M',quantidade:40,consultado_em:'2027-01-01T12:31:03Z',imagem_url:'https://down-br.img.susercontent.com/file/fixture',product_url:'https://shopee.com.br/product/12/23',valor_feed:'77.28',moeda_declarada:null,preco_validado:false,link_validado:false,publicavel:false,revisao:null,afiliado:null,diagnostico:null};
function setup(){
 const nodes=new Map(),calls=[],options={status:200,token:'test',valid:true};
 const el=(tag,cls,textContent='')=>({tag,cls,textContent,children:[],value:'',events:{},append(...x){this.children.push(...x)},appendChild(x){this.children.push(x)},replaceChildren(){this.children=[]},addEventListener(k,f){this.events[k]=f},setAttribute(){}});
 const $=id=>{if(!nodes.has(id))nodes.set(id,el('div',''));return nodes.get(id)};
 const ctx=vm.createContext({$,el,shopeeOptions(){},shopeePhoto:x=>x.startsWith('https://down-br.img.susercontent.com/')?x:null,sb:{auth:{getSession:async()=>({data:{session:options.token?{access_token:options.token}:null}})}},engAmbiente:'teste',currentUserId:'test',sessionEpoch:1,mesmaSessao:()=>options.valid,SUPABASE_URL:'https://example.test',SUPABASE_ANON_KEY:'anon',AbortSignal,fetch:async(url,req)=>{calls.push({url,body:JSON.parse(req.body)});return {status:options.status,ok:options.status===200,json:async()=>JSON.parse(req.body).acao==="conferir"?({sucesso:true,ambiente:"teste",versao:"5.4",publicou:false,chamadasNovas:0,product_url:candidate.product_url,revisao:{preco_centavos:JSON.parse(req.body).preco_centavos,moeda:"BRL",conferido_em:"2027-01-01T13:00:00Z",fonte:"conferencia_manual",publicavel:false}}):({sucesso:true,ambiente:'teste',versao:'5.6',publicou:false,importacaoLiberada:false,chamadasNovas:0,lote:{estado:'concluido',reservadas:5,linhas:2000,novosCandidatos:0,codigos:[]},total:1,candidatos:[candidate]})}}});
 vm.runInContext(fn,ctx);return {ctx,$,calls,options};
}
test('status only, picture, direct link, non-offer and manual unit price',async()=>{const x=setup();await vm.runInContext('shopeeCatalogV52Status()',x.ctx);assert.deepEqual(x.calls[0].body,{acao:'status'});assert.match(x.$('shopee-catalog-v52-result').textContent,/2000 registros analisados. 0 candidatos encontrados/);const card=x.$('shopee-catalog-v52-list').children[0];assert.equal(card.children[0].children[0].children[0].src,candidate.imagem_url);assert.match(card.children[1].textContent,/moeda não confirmada/);assert.equal(card.children[2].href,candidate.product_url);assert.match(card.children[4].textContent,/ainda não validados/);let input=card.children[3].children[2];input.value='80,00';input.events.input();assert.match(card.children[3].children[3].textContent,/2,00 por unidade/);for(const val of ['-12','12foo','1.234,99','NaN'])assert.equal(vm.runInContext('shopeeV52Unit('+JSON.stringify(val)+',40)',x.ctx),null);});
test('failed request preserves old cards, authorization failure clears them',async()=>{const x=setup();await vm.runInContext('shopeeCatalogV52Status()',x.ctx);x.options.status=503;await vm.runInContext('shopeeCatalogV52Status()',x.ctx);assert.equal(x.$('shopee-catalog-v52-list').children.length,1);assert.match(x.$('shopee-catalog-v52-result').textContent,/não são resultados atualizados/);x.options.status=403;await vm.runInContext('shopeeCatalogV52Status()',x.ctx);assert.equal(x.$('shopee-catalog-v52-list').children.length,0);});
test('no import trigger, historic panels remain isolated',()=>{assert.match(html,/id="shopee-catalog-v51" hidden inert/);assert.match(html,/id="shopee-legacy-controls" hidden inert/);assert.doesNotMatch(fn,/acao.*iniciar/);});

test('conferência explícita salva, calcula unidade e preserva indicação de não oferta',async()=>{
 const x=setup();await vm.runInContext('shopeeCatalogV52Status()',x.ctx);
 let card=x.$('shopee-catalog-v52-list').children[0], details=card.children[3], input=details.children[2], check=details.children[4].children[0], save=details.children[5];
 input.value='80,00';input.events.input();assert.equal(save.disabled,true);check.checked=true;check.events.change();assert.equal(save.disabled,false);
 await save.onclick();assert.deepEqual(x.calls[1].body,{acao:'conferir',product_url:candidate.product_url,tamanho:'M',quantidade:40,preco_centavos:8000,moeda:'BRL',variante_confirmada:true,anuncio_disponivel:true,preco_sem_frete:true});
 card=x.$('shopee-catalog-v52-list').children[0];assert.match(card.children[3].textContent,/2,00\/un./);assert.match(card.children[4].textContent,/Não é preço em tempo real/);assert.match(x.$('shopee-catalog-v52-count').textContent,/1 com preço conferido · não são ofertas/);
});
test('link V5.5 aparece somente com revisão e destino legítimo',async()=>{
 const x=setup();await vm.runInContext('shopeeCatalogV52Status()',x.ctx);const r={...candidate,revisao:{preco_centavos:7728,moeda:'BRL',conferido_em:'2027-01-01T13:00:00Z',fonte:'conferencia_manual',publicavel:false},afiliado:{url:'https://s.shopee.com.br/fixture',estado:'destino_validado',atribuicao_comprovada:false,consultado_em:'2027-01-01T19:40:29Z'}};
 x.ctx.fixture=r;vm.runInContext('shopeeV52Rows=[shopeeV52Candidate(fixture)];shopeeV52Draw()',x.ctx);
 const card=x.$('shopee-catalog-v52-list').children[0];assert.equal(card.children.at(-2).href,r.afiliado.url);assert.match(card.children.at(-1).textContent,/Atribuição de comissão ainda não comprovada/);
 x.ctx.fixture={...r,afiliado:{...r.afiliado,url:'https://evil.test/'}};assert.equal(vm.runInContext('shopeeV52Candidate(fixture)',x.ctx),null);
 x.ctx.fixture={...r,revisao:null};assert.equal(vm.runInContext('shopeeV52Candidate(fixture)',x.ctx),null);
});
test('resultado API por ID não substitui revisão manual e aparece somente no candidato correto',async()=>{
 const x=setup();await vm.runInContext('shopeeCatalogV52Status()',x.ctx);
 const r={...candidate,product_url:'https://shopee.com.br/product/1547988074/23798567251',revisao:{preco_centavos:7728,moeda:'BRL',conferido_em:'2027-01-01T13:00:00Z',fonte:'conferencia_manual',publicavel:false},diagnostico:{fonte:'api_shopee_por_id',preco_min_centavos:7728,preco_max_centavos:7728,moeda_confirmada:false,publicavel:false,consultado_em:'2027-01-01T19:57:57Z'}};
 x.ctx.fixture=r;vm.runInContext('shopeeV52Rows=[shopeeV52Candidate(fixture)];shopeeV52Draw()',x.ctx);
 const card=x.$('shopee-catalog-v52-list').children[0];assert.match(card.children[5].textContent,/Consulta API por ID: 77,28.*coincide com o valor conferido manualmente/);assert.match(card.children[4].textContent,/Não é preço em tempo real/);
 x.ctx.fixture={...r,product_url:'https://shopee.com.br/product/12/23'};assert.equal(vm.runInContext('shopeeV52Candidate(fixture)',x.ctx),null);
});

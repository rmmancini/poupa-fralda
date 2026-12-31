const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('admin-v2-teste.html','utf8'),script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
class El{constructor(){this.children=[];this.style={};this.dataset={};this.value='';this.textContent='';this.hidden=false;this.disabled=false;}append(...e){this.children.push(...e)}replaceChildren(...e){this.children=e;this.textContent=''}setAttribute(k,v){this[k]=v}removeAttribute(k){delete this[k]}}
const els=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new El()]));
els.app.hidden=true;els.perfPeriod.value=els.engPeriod.value=els.activityPeriod.value=els.premiumPeriod.value=els.affPeriod.value='30';els.affEnv.value='teste';
const data={environment:'teste',start:'2025-01-01',end:'2025-01-07',snapshot_date:'2025-01-07',partners:[{loja:'Loja A',situacao:'pending',catalogos:0,catalogos_disponiveis:0,ofertas:0,precos_brl:0,links_https:0}],syncs:[],catalog:[{loja:'Loja A',fonte:'simulacao',n:2,validas:0,precos:2,imagens:0,links_produto:2,links_afiliado:0}],prices:[{loja:'Loja A',n:1,validas:0,precos:1},{loja:'Loja B',n:2,validas:1,precos:2}],price_days:[{loja:'Loja A',dia:'2025-01-02',n:1}],clicks:[{loja:'Loja A',dia:'2025-01-03',tipo_link:'direct',n:2}],commission_brl:null,sales_attributed:null,epc_brl:null,affiliate_clicks:null,click_coverage:null};
const prod={...data,environment:'producao',partners:[],syncs:[],catalog:[],prices:[],price_days:[]};
let fixture=data,calls=[],failure=false,delay=null;
const ctx=vm.createContext({console,Node:El,document:{getElementById:id=>els[id],createElement:()=>new El()},window:{supabase:{createClient:()=>({auth:{onAuthStateChange(){},signOut:async()=>{}},rpc:async(name,args)=>{calls.push([name,args]);if(delay)await delay;return failure?{error:{code:'500'}}:{data:fixture}}})}},location:{pathname:'/crm-v2/'},Intl,Date,URL,Blob,setTimeout,confirm:()=>false,data,prod});
vm.runInContext(script,ctx);const js=s=>vm.runInContext(s,ctx);
(async()=>{
 const r=js("activityRange('2025-01-01','2025-01-07')");
 assert.equal(js("affValidate(data,activityRange(data.start,data.end),'teste').prices.length"),2);
 for(const patch of [{commission_brl:0},{epc_brl:1},{clicks:[{loja:'A',dia:'2025-01-09',tipo_link:'direct',n:2}]},{prices:[{loja:'A',n:1,validas:2,precos:1}]},{clicks:[{loja:'A',dia:'2025-01-03',tipo_link:'affiliate',n:2}]}]){ctx.patch=patch;assert.throws(()=>js("affValidate({...data,...patch},activityRange(data.start,data.end),'teste')"))}
 assert.throws(()=>js("affValidate({...data,environment:'producao'},activityRange(data.start,data.end),'producao')"));
 els.app.hidden=false;els.affStart.value=r.start;els.affEnd.value=r.end;await js('affLoad()');
 assert(!els.affResult.hidden);assert.equal(els.affClickChart.children.length,7);assert.equal(els.affPriceChart.children.length,7);
 assert(els.affFinance.children.every(x=>x.children[1].textContent==='Indisponível'));
 assert(els.affPricesMetrics.children[0].children[1].textContent==='3');
 els.affShop.value='Loja A';js('affRender()');assert(els.affPricesMetrics.children[0].children[1].textContent==='1');
 els.affShop.value='';els.affEnv.value='producao';fixture=prod;await js('affLoad()');assert(!els.affResult.hidden&&els.affTestOnly.hidden);assert.equal(els.affCatalog.children.length,0);assert.equal(calls.at(-1)[1].p_ambiente,'producao');
 failure=true;await js('affLoad()');assert(els.affResult.hidden);assert(els.affStatus.textContent.includes('indisponíveis'));
 failure=false;let release;delay=new Promise(r=>release=r);const pending=js('affLoad()');js('affClear()');release();await pending;assert(els.affResult.hidden);
 assert(calls.every(c=>c[0]==='crm_affiliates_v23'));
 console.log('PASS V2.3: filtros, ambientes, gráficos, qualidade, cliques sem atribuição, finanças indisponíveis, erros e cancelamento.');
})().catch(e=>{console.error(e);process.exit(1)});

const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync('sandbox/assinaturas/index.html','utf8');
const source=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n').replace('enter().catch(()=>clear());','');
class E {constructor(){this.hidden=false;this.disabled=false;this.textContent='';this.value='';this.className='';this.children=[];this.attrs={};this.style={};this.dataset={};}setAttribute(k,v){this.attrs[k]=v;}replaceChildren(){this.children=[];}append(...x){this.children.push(...x);}}
const els=new Map(),get=id=>{if(!els.has(id))els.set(id,new E());return els.get(id);};
const mk=()=>['m80','g64','xg48'].map(offer=>Object.assign(new E(),{dataset:{offer}}));
const buttons=mk(),alerts=mk();let calls=[],nextRpc;
const ctx=vm.createContext({document:{getElementById:get,querySelectorAll:s=>s==='.feature'?buttons:alerts,createElement:()=>new E(),addEventListener(){}},supabase:{createClient:()=>({rpc:async(name,body)=>{calls.push({name,body});return nextRpc(name,body);},auth:{onAuthStateChange(){}}})},setInterval(){},Date,Intl,Number,Math,URL,URLSearchParams,location:{search:'',pathname:'/assinaturas-v39/'},history:{replaceState(){}},confirm:()=>true});
vm.runInContext(source+'\nthis.test={requestManagement,showView,clear,refresh,expireOrRefresh,centsInput,setAccess:(a,t)=>{user={id:"test"};access=a;paidUntil=t;view="organize";controls()},state:()=>({access,view,managementData})};',ctx);
const t=ctx.test,future=Date.now()+1000000;
const row={mode:'test',fixture:true,alerts:[{offer_id:'m80',target_cents:100,current_cents:95,reached:true}],stock:[{size:'M',units:30,daily_use:6,reorder_days:7,recorded_on:'2026-12-26',estimated_units:30,days_remaining:5,depletion_date:'2026-12-31',needs_reorder:true}],paid_through:new Date(future).toISOString()};
(async()=>{
t.setAccess('free',0);assert.equal(get('manage-locked').hidden,false);await t.requestManagement('read');assert.equal(calls.length,0);assert.equal(get('manage-content').hidden,true);
t.setAccess('premium',future);nextRpc=async()=>({data:row,error:null});await t.requestManagement('read');assert.equal(get('manage-content').hidden,false);assert.equal(get('alert-list').children.length,1);assert.equal(get('stock-list').children.length,1);assert.match(get('alert-list').children[0].children[2].textContent,/atingido/);assert.match(get('stock-list').children[0].children[1].textContent,/5 dias/);assert.match(get('stock-list').children[0].children[4].textContent,/reposição/);
assert.equal(t.centsInput('0,95'),95);assert.equal(t.centsInput('1.2'),120);assert.ok(Number.isNaN(t.centsInput('1e2')));
await t.requestManagement('save_alert',{p_key:'m80',p_target:100});assert.equal(calls.at(-1).body.p_action,'save_alert');await t.requestManagement('save_stock',{p_key:'M',p_units:30,p_daily:6,p_reorder:7});assert.equal(calls.at(-1).body.p_units,30);
nextRpc=async n=>n.endsWith('_status')?{data:[{plan:'free',subscription_status:'expired',price_cents:990,currency:'BRL'}]}:{error:{code:'42501'}};await t.requestManagement('read');assert.equal(t.state().access,'free');assert.equal(get('alert-list').children.length,0);assert.equal(get('stock-list').children.length,0);assert.equal(get('manage-content').hidden,true);
t.setAccess('premium',future);let resolve;nextRpc=()=>new Promise(r=>resolve=r);let pending=t.requestManagement('read');t.clear();resolve({data:row,error:null});await pending;assert.equal(get('manage-content').hidden,true);assert.equal(get('alert-list').children.length,0);
t.setAccess('premium',Date.now()-1);nextRpc=async()=>({data:[{plan:'free',subscription_status:'expired',price_cents:990,currency:'BRL'}]});t.expireOrRefresh();await new Promise(r=>setImmediate(r));assert.equal(t.state().access,'free');assert.equal(get('manage-content').hidden,true);
assert.ok(!/poupa-catalogo-prod|poupa_sync_producao|poupa-push-prod|planPreviewPremium/.test(html));console.log('PASS: free gate, authorized alert and stock, threshold and estimate display, save RPC, denied/expired/stale session, isolated source');
})().catch(e=>{console.error(e);process.exitCode=1});

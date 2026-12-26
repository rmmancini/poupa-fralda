const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync('sandbox/assinaturas/index.html','utf8');
const source=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n').replace('enter().catch(()=>clear());','');
class E {constructor(){this.hidden=false;this.disabled=false;this.textContent='';this.value='';this.className='';this.children=[];this.attrs={};this.style={};this.dataset={};}setAttribute(k,v){this.attrs[k]=v;}replaceChildren(){this.children=[];}append(...x){this.children.push(...x);} }
const els=new Map(),get=id=>{if(!els.has(id))els.set(id,new E());return els.get(id);};
const buttons=['m80','g64','xg48'].map(offer=>Object.assign(new E(),{dataset:{offer}}));
let calls=[],nextRpc,authChange;
const ctx=vm.createContext({document:{getElementById:get,querySelectorAll:()=>buttons,createElement:()=>new E(),addEventListener(){}},supabase:{createClient:()=>({rpc:async(name,body)=>{calls.push({name,body});return nextRpc(name,body);},auth:{onAuthStateChange:fn=>authChange=fn}})},setInterval(){},Date,Intl,Number,Math,URL,URLSearchParams,location:{search:'',pathname:'/assinaturas-v39/'},history:{replaceState(){}},confirm:()=>true});
vm.runInContext(source+'\nthis.test={openInsights,showView,clear,refresh,expireOrRefresh,setAccess:(a,t)=>{user={id:"test"};access=a;paidUntil=t;view="offers";controls()},state:()=>({access,view,selectedOffer})};',ctx);
const t=ctx.test,future=Date.now()+1000000;
const row={mode:'test',fixture:true,offer:'m80',units:100,prices_cents:[115,110,107,105,99,95],current_cents:95,average_cents:107,variation_percent:-11.2,estimated_savings_cents:1200,paid_through:new Date(future).toISOString()};
(async()=>{
t.setAccess('free',0);assert.equal(get('upgrade').hidden,false);assert.equal(get('offer-plan').textContent,'Gratuito');
await t.openInsights('m80');assert.equal(calls.length,0);assert.equal(t.state().view,'plan');assert.equal(get('insights').hidden,true);
t.setAccess('premium',future);assert.equal(get('upgrade').hidden,true);
nextRpc=async()=>({data:row,error:null});await t.openInsights('m80');assert.equal(get('insights').hidden,false);assert.equal(get('chart').children.length,6);assert.match(get('savings').textContent,/12,00/);assert.equal(calls.at(-1).name,'poupa_premium_teste_v39_insights');
nextRpc=async name=>name==='poupa_premium_teste_v39_status'?{data:[{plan:'free',subscription_status:'expired',price_cents:990,currency:'BRL'}]}:{error:{code:'42501'}};
await t.openInsights('m80');assert.equal(get('insights').hidden,true);assert.equal(get('chart').children.length,0);assert.equal(t.state().access,'free');
t.setAccess('premium',future);let resolve;nextRpc=()=>new Promise(r=>resolve=r);const pending=t.openInsights('m80');t.clear();resolve({data:row,error:null});await pending;assert.equal(get('insights').hidden,true);assert.equal(get('chart').children.length,0);
t.setAccess('premium',Date.now()-1);nextRpc=async()=>({data:[{plan:'free',subscription_status:'expired',price_cents:990,currency:'BRL'}]});t.expireOrRefresh();await new Promise(r=>setImmediate(r));assert.equal(t.state().access,'free');assert.equal(get('insights').hidden,true);
assert.ok(!/poupa-catalogo-prod|poupa_sync_producao|poupa-push-prod|planPreviewPremium/.test(html));
console.log('PASS: free upsell, premium RPC rendering, backend denial, stale account, expiry, isolated source');
})().catch(e=>{console.error(e);process.exitCode=1});

const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('admin-v2-teste.html','utf8'),script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
class El{constructor(){this.children=[];this.style={};this.dataset={};this.value='';this.textContent='';this.hidden=false;this.disabled=false;}append(...e){this.children.push(...e)}replaceChildren(...e){this.children=e;this.textContent=''}setAttribute(k,v){this[k]=v}removeAttribute(k){delete this[k]}}
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]),els=Object.fromEntries(ids.map(x=>[x,new El()]));
els.app.hidden=true;els.perfPeriod.value=els.engPeriod.value=els.activityPeriod.value=els.premiumPeriod.value='30';els.premiumEnv.value='sandbox';
const data={environment:'sandbox',start:'2025-01-01',end:'2025-01-07',snapshot_date:'2025-01-07',price_cents:990,accounts:2,access_active:2,recurring_active:1,mrr_cents:990,intents:2,intents_with_invoice:1,events:3,applied:2,ignored:1,invoice_paid_applied:1,invoice_failed_applied:0,invoice_failed_ignored:1,statuses:[{status:'active',n:1},{status:'cancel_at_period_end',n:1}],renewals:[{dia:'2025-02-01',status:'active',n:1}],types:[{event_type:'invoice.paid',outcome:'applied',n:1},{event_type:'invoice.payment_failed',outcome:'ignored',n:1},{event_type:'customer.subscription.updated',outcome:'applied',n:1}],daily:[{dia:'2025-01-01',total:3,applied:2,ignored:1}],coverage_start:'2025-01-01T00:00:00Z'};
let calls=[],failure=false,delayed=null;
const ctx=vm.createContext({console,Node:El,document:{getElementById:id=>els[id],createElement:()=>new El()},window:{supabase:{createClient:()=>({auth:{onAuthStateChange(){},signOut:async()=>{}},rpc:async(name,args)=>{calls.push(name);if(delayed)await delayed;if(failure)return{error:{code:'500'}};return{data}}})}},location:{pathname:'/crm-v2/'},Intl,Date,URL,Blob,setTimeout,confirm:()=>false,data});
vm.runInContext(script,ctx);const js=s=>vm.runInContext(s,ctx);
(async()=>{
 const r=js("activityRange('2025-01-01','2025-01-07')");
 assert.equal(js("premiumValidate(data,activityRange('2025-01-01','2025-01-07')).mrr_cents"),990);
 for(const patch of [{environment:'real'},{mrr_cents:1980},{events:4},{intents_with_invoice:3},{daily:[]}]){ctx.patch=patch;assert.throws(()=>js("premiumValidate({...data,...patch},activityRange('2025-01-01','2025-01-07'))"))}
 els.app.hidden=false;els.premiumStart.value=r.start;els.premiumEnd.value=r.end;
 await js('premiumLoad()');assert(!els.premiumResult.hidden);assert.equal(els.premiumChart.children.length,7);
 const values=els.premiumMetrics.children.map(x=>x.children[1].textContent.replace(/\s/g,' '));assert(values.includes('R$ 9,90'));assert(values.includes('R$ 118,80'));assert(values.includes('Indisponível'));
 assert(els.premiumConversion.children.some(x=>x.children[1].textContent==='50%'));assert(els.premiumConversion.children.some(x=>x.children[1].textContent==='Indisponível'));
 const n=calls.length;els.premiumEnv.value='real';await js('premiumLoad()');assert(els.premiumResult.hidden);assert.equal(calls.length,n);
 els.premiumEnv.value='sandbox';failure=true;await js('premiumLoad()');assert(els.premiumResult.hidden);assert(els.premiumStatus.textContent.includes('indisponíveis'));
 failure=false;let release;delayed=new Promise(r=>release=r);const pending=js('premiumLoad()');js('premiumClear()');release();await pending;assert(els.premiumResult.hidden);
 assert(calls.every(n=>n==='crm_premium_sandbox_v22'));assert(!html.includes('stripe.com/v1/'));
 console.log('PASS V2.2: MRR/ARR em BRL, consistência, sandbox separado, datas, eventos, falha, cancelamento, ausência de cobrança e API somente leitura.');
})().catch(e=>{console.error(e);process.exit(1)});

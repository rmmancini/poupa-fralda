const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync(process.argv[2]||'admin-v2-teste.html','utf8');
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
class El{constructor(){this.children=[];this.style={};this.dataset={};this.value='';this.textContent='';this.hidden=false;this.disabled=false;}append(...e){this.children.push(...e)}replaceChildren(...e){this.children=e;this.textContent=''}setAttribute(k,v){this[k]=v}removeAttribute(k){delete this[k]}}
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]),els=Object.fromEntries(ids.map(x=>[x,new El()]));
els.app.hidden=true;els.perfPeriod.value=els.engPeriod.value=els.activityPeriod.value='30';
const group=[{id:'a',created_at:'2025-01-01T02:59:59Z'},{id:'b',created_at:'2025-01-01T03:00:00Z'},{id:'c',created_at:'2025-01-10T12:00:00Z'}];
const histories=new Map([
 ['a',{pesquisas:[{data:'2024-12-25T03:00:00Z'},{data:'2025-01-01T03:00:00Z'},{data:'2025-01-07T23:59:59-03:00'},{data:'2025-01-08T03:00:00Z'}],compras:[{data:'2025-01-01',preco:45.5,unidades:20}]}],
 ['b',{pesquisas:[{data:'2024-12-31T22:00:00-03:00'}],compras:[{data:'2025-01-07',preco:54.5,unidades:30}]}],
 ['c',{pesquisas:[],compras:[{data:null,preco:100,unidades:10}]}]
]);
let failure=false, delayed=null, calls=[];
const ctx=vm.createContext({console,Node:El,document:{getElementById:id=>els[id],createElement:()=>new El()},window:{supabase:{createClient:()=>({auth:{onAuthStateChange(){},signOut:async()=>{}},rpc:async(name,args)=>{calls.push(name);if(name==='crm_historico'){if(delayed)await delayed;if(failure)return{error:{code:'500'}};return{data:histories.get(args.cliente_id)}};return{data:[]}}})}},location:{pathname:'/crm-v2/'},Intl,Date,URL,Blob,setTimeout,confirm:()=>false,group,histories});
vm.runInContext(script,ctx);
const js=s=>vm.runInContext(s,ctx);
(async()=>{
 const r=js("activityRange('2025-01-01','2025-01-07')");
 assert.equal(r.previousStart,'2024-12-25');assert.equal(r.previousEnd,'2024-12-31');
 assert.equal(js("activityDay('2025-01-01T02:59:59Z')"),'2024-12-31');
 assert.equal(js("activityDay('2025-01-01T03:00:00Z')"),'2025-01-01');
 const a=js("activityAggregate(group,histories,activityRange('2025-01-01','2025-01-07'))");
 for(const [k,v] of Object.entries({base:3,newUsers:1,searches:2,purchases:2,spent:100,units:50,searchers:1,buyers:2,active:2,prior:2,returning:1,missingDates:1}))assert.equal(a[k],v,k);
 assert.equal(a.rows.length,7);assert.equal(a.rows[0].pesquisas,1);assert.equal(a.rows[6].compras,1);
 const empty=js("activityAggregate([],new Map(),activityRange('2025-01-01','2025-01-31'))");assert.equal(empty.prior,0);assert.equal(empty.searches,0);
 assert.equal(js("activityAggregate([],new Map(),activityRange('2025-01-01','2025-03-31')).rows.length"),13);
 assert.throws(()=>js("activityRange('2025-01-08','2025-01-01')"));assert.throws(()=>js("activityRange('2023-01-01','2025-01-01')"));
 assert.throws(()=>js("activityAggregate(group,new Map(),activityRange('2025-01-01','2025-01-07'))"));
 js('clients=group');els.app.hidden=false;els.activityStart.value='2025-01-01';els.activityEnd.value='2025-01-07';
 await js('activityLoad()');assert.equal(els.activityResult.hidden,false);assert.equal(els.activityChart.children.length,7);assert.equal(els.activityMetrics.children.length,9);assert.equal(els.activityRetention.children[2].children[1].textContent,'50%');
 failure=true;await js('activityLoad()');assert(els.activityResult.hidden);assert(els.activityStatus.textContent.includes('Nenhum resultado parcial'));
 failure=false;let release;delayed=new Promise(r=>release=r);const pending=js('activityLoad()');js('activityClear()');release();await pending;assert(els.activityResult.hidden);
 assert(calls.every(n=>n==='crm_historico'));
 console.log('PASS V2.1: limites Brasília, períodos equivalentes, retenção, totais, gráficos, vazio, falha sem parcial, cancelamento e RPC somente leitura.');
})().catch(e=>{console.error(e);process.exit(1)});

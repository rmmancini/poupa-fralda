const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const html=fs.readFileSync("sandbox/assinaturas/index.html","utf8");
const body=html.slice(html.indexOf("<body"),html.indexOf("const sb=supabase"));
const ids=[...body.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(new Set(ids).size,ids.length);
assert.match(body,/<details id="catalog-filter-details"[\s\S]*?id="catalog-size"[\s\S]*?<\/details>/);
assert.match(body,/<details id="manage-lab"[\s\S]*?id="alert-list"[\s\S]*?<\/details>[\s\S]*?Estoque e reposição/);
assert.match(body,/<details class="catalog-fixtures" id="dashboard-lab"[\s\S]*?id="purchase-form"[\s\S]*?<\/details><\/div><div class="dash-block" id="push-panel"/);
assert.match(body,/Tudo do Gratuito/);assert.match(body,/R\$ 9,90/);
const src=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join("\n").replace("enter().catch(()=>clear());","");
class E{constructor(){this.hidden=false;this.disabled=false;this.textContent="";this.value="";this.className="";this.children=[];this.style={};this.dataset={};this.open=false;}setAttribute(){}replaceChildren(...x){this.children=x;}append(...x){this.children.push(...x);}}
const els=new Map(),get=id=>{if(!els.has(id))els.set(id,new E());return els.get(id);};
const ctx=vm.createContext({document:{getElementById:get,querySelectorAll:()=>[],createElement:()=>new E(),addEventListener(){}},supabase:{createClient:()=>({auth:{onAuthStateChange(){}}})},URL,URLSearchParams,Date,Intl,Number,Math,atob,Uint8Array,TextEncoder,location:{search:"",pathname:"/assinaturas-v39/"},history:{replaceState(){}},setInterval(){},setTimeout,confirm:()=>true});
vm.runInContext(src+"\nthis.t={controls,clearCatalog,catalogRender,clear,set:(p)=>{user={id:'fixture'};access=p;paidUntil=p==='premium'?Date.now()+600000:0;view='dashboard';controls()}};",ctx);
const t=ctx.t;t.set("free");assert.equal(get("dashboard-locked").hidden,false);assert.equal(get("push-panel").hidden,true);assert.equal(get("organize-real-tools").hidden,true);assert.equal(get("upgrade").hidden,false);
t.set("premium");assert.equal(get("push-panel").hidden,false);assert.equal(get("dashboard-content").hidden,true,"Push must be independent of fixture dashboard data");assert.equal(get("organize-real-tools").hidden,false);assert.equal(get("upgrade").hidden,true);assert.equal(get("real-open").textContent,"Meus alertas");
get("catalog-size").value="M";t.catalogRender();assert.equal(get("catalog-filter-label").textContent,"Filtrar ofertas (1)");get("catalog-filter-details").open=true;t.clearCatalog();assert.equal(get("catalog-filter-details").open,false);assert.equal(get("catalog-filter-label").textContent,"Filtrar ofertas");
t.clear();assert.equal(get("push-panel").hidden,true);assert.equal(get("organize-real-tools").hidden,true);console.log("PASS: plan comparison, free vs Premium controls, real alerts navigation, collapsed fixtures, notification controls independent of simulated dashboard, filters and logout");

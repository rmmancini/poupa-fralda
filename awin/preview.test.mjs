import { classify, normalizeProduct, previewAwin } from "./preview.mjs";
import assert from "node:assert/strict";
// Dados sintéticos exclusivamente em memória: nunca representam ofertas nem são gravados.
const partner="17665", pub="12345", joined=new Set([partner]);
const row={locale:"pt_BR",advertiserIds:[partner],trackingLink:"https://www.awin1.com/pclick.php?p=123&a=12345&m=17665",product:{id:"fixture-only",title:"Fralda TESTE tamanho M 20 unidades",brand:"FIXTURE",price:"20.00 BRL",availability:"IN_STOCK",condition:"NEW"}};
assert.deepEqual(classify(row.product.title),{tamanho:"M",quantidade:20});
for(const title of ["Fralda M","Fralda M 20 un 30 un","Fralda M G 20 un","Fralda geriátrica M 20 un","Kit fralda M 2x20 un","Lenços M 20 un","Fralda reutilizável M 20 unidades"])assert.equal(classify(title),null,title);
assert.equal(normalizeProduct(row,partner,pub,joined).preco_unitario,1);
for(const variant of [
 {...row,locale:"en_US"}, {...row,advertiserIds:[partner,"64086"]}, {...row,joinUrl:"https://example.invalid/"},
 {...row,trackingLink:row.trackingLink.replace("m=17665","m=64086")}, {...row,trackingLink:"https://example.invalid/"},
 {...row,product:{...row.product,price:"20.00 EUR"}}, {...row,product:{...row.product,availability:"OUT_OF_STOCK"}}
])assert.equal(normalizeProduct(variant,partner,pub,joined),null);
assert.equal(normalizeProduct(row,partner,pub,new Set()),null);
let calls=0;
const empty=await previewAwin({publisherId:pub,token:"fixture",fetcher:async()=>{calls++;return {ok:true,json:async()=>[]}}});
assert.equal(calls,1);assert.equal(empty.offers.length,0);
calls=0;
const preview=await previewAwin({publisherId:pub,token:"fixture",fetcher:async(u)=>{calls++;if(u.pathname.endsWith("/programmes"))return {ok:true,json:async()=>[{id:partner}]};assert.equal(u.searchParams.get("advertiserIds"),partner);return {ok:true,json:async()=>({results:[row,row]})}}});
assert.equal(calls,2);assert.equal(preview.offers.length,1);assert.equal(preview.discarded,1);
await assert.rejects(previewAwin({publisherId:pub,token:"fixture",fetcher:async()=>({ok:false,status:403})}),/403/);
console.log("Awin preview: testes OK; nenhum acesso externo nem gravação.");

import test from 'node:test';import assert from 'node:assert/strict';
import {createOnceHandler,buildQuery,inspect,TABLE} from './shopee-product-v56-once.mjs';
import {BASE,PROVIDER,digest} from './shopee-feed-edge.mjs';
const n={shopId:1547988074,itemId:23798567251,productName:'Fralda Huggies M 40 Unidades',priceMin:'77.28',priceMax:'77.28',offerLink:'https://s.shopee.com.br/fixture',imageUrl:'https://down-br.img.susercontent.com/file/fixture'};
const payload={data:{productOfferV2:{nodes:[n]}}},token='a'.repeat(64),time=Date.parse('2027-01-01T20:00Z');
test('consulta fixa, valida os IDs e não publica preço',()=>{assert.match(buildQuery().query,/shopId:1547988074,itemId:23798567251/);const r=inspect(payload);assert.equal(r.estado,'produto_retornado');assert.equal(r.preco_min_centavos,7728);assert.equal(r.preco_unitario_provisorio,1.932);assert.equal(r.publicavel,false);assert.equal(r.moeda_confirmada,false);});
test('não associa produto incorreto ou preço de variante ambígua',()=>{assert.equal(inspect({data:{productOfferV2:{nodes:[{...n,itemId:12}]}}}).estado,'produto_nao_retornado');assert.equal(inspect({data:{productOfferV2:{nodes:[{...n,priceMax:'90'}]}}}).preco_unitario_provisorio,null);assert.equal(inspect({errors:[{extensions:{code:10000}}]}).codes[0],'10000');});
async function setup(err=false){
 const rows=new Map();let calls=0;const h=createOnceHandler({env:{get:k=>({SUPABASE_URL:BASE,SUPABASE_SERVICE_ROLE_KEY:'role',SHOPEE_APP_ID:'123',SHOPEE_APP_SECRET:'fixture'})[k]},tokenHash:await digest(token),expiresAt:time+60000,now:()=>time,net:async(url,req)=>{
 if(url===PROVIDER){calls++;assert.deepEqual(JSON.parse(req.body),buildQuery());assert.match(req.headers.Authorization,/^SHA256 Credential=123, Timestamp=/);return Response.json(err?{errors:[{extensions:{code:10000}}]}:payload);}
 assert.equal(url,BASE+'/rest/v1/'+TABLE);const row=JSON.parse(req.body);if(rows.has(row.entry_key))return new Response(null,{status:409});rows.set(row.entry_key,row.payload);return new Response(null,{status:201});
 }});
 const req=(body={acao:'consultar'},t=token)=>h(new Request('https://fixture.test',{method:'POST',headers:{'x-poupa-once':t},body:JSON.stringify(body)}));
 return {req,rows,calls:()=>calls};
}
test('corrida simultânea: apenas uma chamada; erros sem repetição',async()=>{for(const err of [false,true]){const x=await setup(err);const answers=await Promise.all([x.req(),x.req(),x.req()]);assert.equal(x.calls(),1);assert.equal(x.rows.size,2);assert.equal(answers.filter(r=>r.status===409).length,2);assert.equal((await x.req()).status,409);assert.equal(x.calls(),1);}});
test('token ausente e entrada arbitrária bloqueados',async()=>{const x=await setup();assert.equal((await x.req({acao:'consultar'},'')).status,403);assert.equal((await x.req({acao:'consultar',itemId:1})).status,400);assert.equal(x.calls(),0);});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createOnceHandler,CANDIDATES,TABLE} from './shopee-short-link-v55-once.mjs';
import {BASE,PROVIDER,digest} from './shopee-feed-edge.mjs';
const token='a'.repeat(64),tokenHash=await digest(token),now=()=>1798800000000;
const env=new Map([['SUPABASE_URL',BASE],['SUPABASE_SERVICE_ROLE_KEY','fixture-role'],['SHOPEE_APP_ID','12345'],['SHOPEE_APP_SECRET','fixture-secret']]);
const req=(produto='huggies',value=token,extra={})=>new Request('https://fixture.test',{method:'POST',headers:{'x-poupa-once':value},body:JSON.stringify({acao:'gerar',produto,...extra})});
function setup({review=true,error=false,resultFail=false}={}){
 const diary=new Map(),calls=[];
 const handler=createOnceHandler({env,tokenHash,expiresAt:now()+60000,now,net:async(url,opts)=>{
 if(url.includes('v54_reviews'))return Response.json(review?Object.values(CANDIDATES).map(c=>({...c,moeda:'BRL',preco_centavos:8000})):[]);
 if(url===BASE+'/rest/v1/'+TABLE){const {entry_key,payload}=JSON.parse(opts.body);if(diary.has(entry_key))return new Response(null,{status:409});if(resultFail&&entry_key.startsWith('result'))return new Response(null,{status:500});diary.set(entry_key,payload);return new Response(null,{status:201});}
 assert.equal(url,PROVIDER);const query=JSON.parse(opts.body).query;const id=Object.keys(CANDIDATES).find(id=>query.includes(CANDIDATES[id].product_url));assert.ok(id);assert.equal(opts.headers.Authorization,'SHA256 Credential=12345, Timestamp='+Math.floor(now()/1000)+', Signature='+await digest('12345'+Math.floor(now()/1000)+opts.body+'fixture-secret'));calls.push(id);
 return Response.json(error?{errors:[{extensions:{code:10000},message:'private'}]}:{data:{generateShortLink:{shortLink:'https://s.shopee.com.br/'+id}}});
 }});return {handler,diary,calls};
}
test('two fixed products, atomic independent claims, concurrent replay rejected',async()=>{const m=setup();const r=await Promise.all([m.handler(req()),m.handler(req()),m.handler(req('personal')),m.handler(req('personal'))]);assert.deepEqual(r.map(x=>x.status).sort(),[200,200,409,409]);assert.deepEqual(m.calls.sort(),['huggies','personal']);assert.equal(m.diary.size,4);assert.equal(m.diary.get('result_personal').candidate.origin_url,CANDIDATES.personal.product_url);});
test('invalid token, arbitrary product and additional fields denied',async()=>{const m=setup();assert.equal((await m.handler(req('huggies','b'.repeat(64)))).status,403);assert.equal((await m.handler(req('other'))).status,400);assert.equal((await m.handler(req('personal',token,{url:'https://evil.test'}))).status,400);assert.equal(m.calls.length,0);});
test('no compatible review, no claim or provider call',async()=>{const m=setup({review:false});assert.equal((await m.handler(req())).status,409);assert.equal(m.diary.size,0);assert.equal(m.calls.length,0);});
test('GraphQL failure or unavailable journal result never retries a reserved item',async()=>{for(const o of [{error:true},{resultFail:true}]){const m=setup(o);assert.ok(!(await m.handler(req())).ok);assert.equal((await m.handler(req())).status,409);assert.equal(m.calls.length,1);}});

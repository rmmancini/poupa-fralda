import test from 'node:test';
import assert from 'node:assert/strict';
import {createOnceHandler,CANDIDATE,TABLE} from './shopee-short-link-v50-once.mjs';
import {BASE,PROVIDER,digest} from './shopee-feed-edge.mjs';
const token='a'.repeat(64), tokenHash=await digest(token), now=()=>1798800000000;
const env=new Map([['SUPABASE_URL',BASE],['SUPABASE_SERVICE_ROLE_KEY','fake-internal'],['SHOPEE_APP_ID','12345'],['SHOPEE_APP_SECRET','fake-secret']]);
const req=(value=token,args={acao:'gerar'})=>new Request('https://test.invalid',{method:'POST',headers:{'x-poupa-once':value,'Content-Type':'application/json'},body:JSON.stringify(args)});
function mock({providerError=false,claimStatus=201,resultStatus=201}={}){
 let calls=0;const diary=new Map();
 const net=async(url,options)=>{
  if(url===BASE+'/rest/v1/'+TABLE){
   const {entry_key,payload}=JSON.parse(options.body);assert.equal(options.headers.apikey,'fake-internal');
   if(diary.has(entry_key))return new Response(null,{status:409});
   const status=entry_key==='claim'?claimStatus:resultStatus;
   if(status===201)diary.set(entry_key,payload);
   return new Response(null,{status});
  }
  assert.equal(url,PROVIDER);calls++;
  const b=JSON.parse(options.body);assert.match(b.query,/mutation \{ generateShortLink\(input:\{originUrl:/);
  assert.ok(b.query.includes(CANDIDATE.product_url));assert.ok(!b.query.includes('subIds'));
  assert.equal(options.headers.Authorization,'SHA256 Credential=12345, Timestamp='+Math.floor(now()/1000)+', Signature='+await digest('12345'+Math.floor(now()/1000)+options.body+'fake-secret'));
  assert.equal(options.redirect,'error');
  return Response.json(providerError?{errors:[{extensions:{code:10000},message:'private'}]}:{data:{generateShortLink:{shortLink:'https://s.shopee.com.br/fixture'}}});
 };
 const handler=createOnceHandler({env,tokenHash,expiresAt:now()+60000,net,now});
 return {handler,diary,calls:()=>calls};
}
test('token incorreto ou escopo diferente não faz chamada externa',async()=>{const m=mock();assert.equal((await m.handler(req('b'.repeat(64)))).status,403);assert.equal((await m.handler(req(token,{acao:'gerar',url:'https://evil.test'}))).status,400);assert.equal(m.calls(),0);});
test('token expirado não faz chamada',async()=>{let called=0;const h=createOnceHandler({env,tokenHash,expiresAt:now(),net:()=>{called++;},now});assert.equal((await h(req())).status,403);assert.equal(called,0);});
test('reserva global atômica: concorrência, no máximo uma chamada',async()=>{const m=mock();const rs=await Promise.all([m.handler(req()),m.handler(req()),m.handler(req())]);assert.equal(m.calls(),1);assert.deepEqual(rs.map(r=>r.status).sort(),[200,409,409]);assert.equal(m.diary.get('result').candidate.publicavel,false);});
test('sem reserva, sem chamada',async()=>{const m=mock({claimStatus:500});assert.equal((await m.handler(req())).status,503);assert.equal(m.calls(),0);});
test('erro GraphQL 10000 registrado, sem nova tentativa',async()=>{const m=mock({providerError:true});assert.equal((await m.handler(req())).status,502);assert.equal((await m.handler(req())).status,409);assert.equal(m.calls(),1);assert.deepEqual(m.diary.get('result').codes,['10000']);assert.ok(!JSON.stringify([...m.diary]).includes('private'));});
test('falha ao gravar resultado não libera nova chamada',async()=>{const m=mock({resultStatus:500});assert.equal((await m.handler(req())).status,503);assert.equal((await m.handler(req())).status,409);assert.equal(m.calls(),1);});

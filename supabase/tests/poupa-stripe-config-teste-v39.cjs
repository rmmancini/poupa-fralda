const assert=require('node:assert/strict'),fs=require('node:fs');
const checkout=fs.readFileSync('supabase/functions/poupa-stripe-checkout-teste-v39/index.js','utf8').replace('Deno.serve(handler);','return {handler,config,checkoutReady,publishedReturnReady};');
const webhook=fs.readFileSync('supabase/functions/poupa-stripe-webhook-teste-v39/index.js','utf8').replace('Deno.serve(handler);','return {cfg};');
const env={SUPABASE_URL:'https://test-db',SUPABASE_ANON_KEY:'fake-anon',POUPA_STRIPE_TEST_SECRET_KEY:'sk_test_fake',POUPA_STRIPE_TEST_PRICE_ID:'invalid_old',STRIPE_PRICE_ID:' price_example ',POUPA_STRIPE_TEST_WEBHOOK_SECRET:'whsec_fake',POUPA_STRIPE_TEST_ENABLE_CHECKOUT:'false'};
global.Deno={env:{get:k=>env[k]}};
const c=new Function(checkout)(),w=new Function(webhook)();
const price={id:'price_example',product:'prod_VsfQvOaxjAu5Yq',object:'price',livemode:false,active:true,currency:'brl',unit_amount:990,type:'recurring',billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
let calls=0,published=false;global.fetch=async(url,opt)=>{calls++;if(url.endsWith('/assinaturas-v39/'))return new Response(published?'id="plan-checkout" poupa-stripe-checkout-teste-v39 POUPA FRALDA — ASSINATURAS SANDBOX':'not published',{status:published?200:404});if(url.endsWith('/auth/v1/user'))return Response.json({id:'12345678-1234-1234-1234-123456789abc'});if(url.endsWith('/prices/price_example'))return Response.json(price);throw Error('unexpected upstream');};
async function run(){assert.equal(c.config().price,'price_example');assert.equal(w.cfg().price,'price_example');assert.equal(c.checkoutReady(),false);
const req=action=>new Request('https://fake-checkout',{method:'POST',headers:{Authorization:'Bearer fictitious'},body:JSON.stringify({action})});
let r=await c.handler(req('check'));assert.equal(r.status,200);assert.deepEqual(await r.json(),{mode:'test',price_verified:true,amount_cents:990,currency:'BRL',interval:'month',checkout_enabled:false});assert.equal(calls,2);
r=await c.handler(req('checkout'));assert.equal(r.status,503);assert.equal((await r.json()).error,'checkout_disabled');
env.POUPA_STRIPE_TEST_ENABLE_CHECKOUT='true';assert.equal(c.checkoutReady(),true);assert.equal(await c.publishedReturnReady(),false);published=true;assert.equal(await c.publishedReturnReady(),true);published=false;env.POUPA_STRIPE_TEST_ENABLE_CHECKOUT='false';
price.livemode=true;r=await c.handler(req('check'));assert.equal(r.status,409);
price.livemode=false;price.unit_amount=999;r=await c.handler(req('check'));assert.equal(r.status,409);
env.POUPA_STRIPE_TEST_SECRET_KEY='sk_live_fake';r=await c.handler(req('check'));assert.equal(r.status,503);
delete env.STRIPE_PRICE_ID;env.POUPA_STRIPE_TEST_PRICE_ID='price_fallback';assert.equal(c.config().price,'price_fallback');assert.equal(w.cfg().price,'price_fallback');
console.log('PASS: configured alias, legacy fallback, test mode, BRL 9.90 monthly, incorrect price/live rejection, disabled checkout');}
run().catch(e=>{console.error(e);process.exit(1)});

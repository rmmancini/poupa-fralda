import {BASE,PROVIDER,digest,smallJSON} from './shopee-feed-edge.mjs';
import {PILOT} from './shopee-product-v57-seeds.mjs';
import {inspect as inspectIdentity} from './shopee-product-v57-once.mjs';
export const TABLE='poupa_shopee_product_teste_v59_journal', INTERVAL_MS=15000;
export const TARGETS=Object.freeze([PILOT[1],PILOT[7]]);
const seed=k=>TARGETS.find(c=>c.key===k);
const reply=(b,status=200)=>Response.json({ambiente:'teste',versao:'5.9',publicou:false,...b},{status,headers:{'Cache-Control':'no-store'}});
export function buildQuery(k){const c=seed(k);if(!c)throw Error('não autorizado');return {query:`{ productOfferV2(shopId:${c.shop_id},itemId:${c.item_id},page:1,limit:20) { nodes { shopId itemId productName priceMin priceMax priceDiscountRate } } }`};}
export function inspect(k,payload){
 const c=seed(k);if(!c)throw Error('não autorizado');
 const r=inspectIdentity(k,payload);
 if(!r.ok)return r;
 if(r.estado!=='produto_retornado'||!r.variante_compativel||!Number.isInteger(r.preco_min_centavos)||r.preco_min_centavos<=0||!Number.isInteger(r.preco_max_centavos)||r.preco_max_centavos<r.preco_min_centavos)return {ok:false,reason:'produto_ou_preco_nao_confirmado',estado:r.estado,publicavel:false};
 const n=payload.data.productOfferV2.nodes.find(n=>String(n.shopId)===c.shop_id&&String(n.itemId)===c.item_id);
 const raw=n.priceDiscountRate;
 return {ok:true,estado:'produto_retornado',shop_id:c.shop_id,item_id:c.item_id,marca:c.marca,tamanho:c.tamanho,quantidade:c.quantidade,preco_min_centavos:r.preco_min_centavos,preco_max_centavos:r.preco_max_centavos,moeda_contextual:'BRL',desconto_percentual_api:Number.isInteger(raw)&&raw>=0&&raw<=100?raw:null,desconto_campo_presente:Object.hasOwn(n,'priceDiscountRate'),pix_confirmado:false,publicavel:false};
}
export function nextPilot(rows,now){
 if(!Array.isArray(rows)||rows.length>4||rows.some(r=>!r||!/^(claim|result)_p(2|8)$/.test(r.entry_key))||new Set(rows.map(r=>r.entry_key)).size!==rows.length)return {ok:false,reason:'diario_invalido'};
 for(const [i,c] of TARGETS.entries()){
  const claim=rows.find(r=>r.entry_key==='claim_'+c.key),res=rows.find(r=>r.entry_key==='result_'+c.key);
  if(!claim){if(res||TARGETS.slice(i+1).some(t=>rows.some(r=>r.entry_key.endsWith('_'+t.key))))return {ok:false,reason:'diario_invalido'};return {ok:true,key:c.key};}
  if(!res)return {ok:false,reason:'reserva_sem_resultado'};
  if(res.payload?.ok!==true)return {ok:false,reason:'lote_interrompido'};
  const at=Date.parse(res.created_at);if(!Number.isFinite(at))return {ok:false,reason:'diario_invalido'};
  if(now-at<INTERVAL_MS)return {ok:false,reason:'intervalo'};
 }
 return {ok:false,reason:'lote_concluido'};
}
export function createOnceHandler({env,tokenHash,expiresAt,net=fetch,now=Date.now}={}){
 return async req=>{
  if(req.method!=='POST')return reply({ok:false,reason:'method'},405);
  const token=req.headers.get('x-poupa-once')??'';
  if(!/^[a-f0-9]{64}$/.test(token)||!/^[a-f0-9]{64}$/.test(tokenHash)||!Number.isFinite(expiresAt)||now()>=expiresAt||await digest(token)!==tokenHash)return reply({ok:false,reason:'not_authorized'},403);
  let args;try{args=await smallJSON(req,128);}catch{return reply({ok:false,reason:'invalid_request'},400);}
  if(args?.acao!=='consultar'||Object.keys(args).length!==2||!seed(args.produto))return reply({ok:false,reason:'invalid_request'},400);
  const c=seed(args.produto),base=env.get('SUPABASE_URL'),role=env.get('SUPABASE_SERVICE_ROLE_KEY'),appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
  if(base!==BASE||!role||!appId||!/^\d+$/.test(appId)||!secret)return reply({ok:false,reason:'configuracao'},503);
  const headers={authorization:'Bearer '+role,apikey:role,'Content-Type':'application/json',Prefer:'return=minimal'},url=base+'/rest/v1/'+TABLE;
  const append=async(key,payload)=>(await net(url,{method:'POST',headers,body:JSON.stringify({entry_key:key,payload}),redirect:'error',signal:AbortSignal.timeout(5000)})).status;
  try{
   const get=await net(url+'?select=entry_key,payload,created_at&limit=5',{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!get.ok)return reply({ok:false,reason:'diario_indisponivel'},503);
   const next=nextPilot(await smallJSON(get,200000),now());
   if(!next.ok||next.key!==c.key)return reply({ok:false,reason:next.reason??'ordem_invalida'},409);
   if(now()>=expiresAt)return reply({ok:false,reason:'not_authorized'},403);
   const body=JSON.stringify(buildQuery(c.key)),lock=await append('claim_'+c.key,{shop_id:c.shop_id,item_id:c.item_id,method:'productOfferV2',diagnostico:'desconto'});
   if(lock!==201)return reply({ok:false,reason:lock===409?'ja_reservado':'trava_indisponivel'},lock===409?409:503);
   let outcome;
   try{const ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
    const r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(15000)});
    outcome=r.ok?inspect(c.key,await smallJSON(r,500000)):{ok:false,reason:'http_shopee',http:r.status};
   }catch(e){outcome={ok:false,reason:e?.name==='TimeoutError'?'timeout':'falha_shopee'};}
   const entry={...outcome,produto:c.key,marca:c.marca,consultas:1,publicou:false,consultado_em:new Date(now()).toISOString()};
   if(await append('result_'+c.key,entry)!==201)return reply({ok:false,reason:'resultado_nao_gravado',consultas:1},503);
   return reply(entry,outcome.ok?200:502);
  }catch{return reply({ok:false,reason:'falha_trava_ou_registro'},503);}
 };
}

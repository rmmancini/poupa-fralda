import {BASE,PROVIDER,digest,smallJSON} from './shopee-feed-edge.mjs';
import {CANDIDATES} from './shopee-short-link-v55-once.mjs';
import {classify,photoURL} from './shopee-category-classificar.mjs';
export const TABLE='poupa_shopee_product_teste_v56_journal';
const C=CANDIDATES.huggies;
export const buildQuery=()=>({query:`{ productOfferV2(shopId:${C.shop_id},itemId:${C.item_id},page:1,limit:20) { nodes { shopId itemId productName priceMin priceMax offerLink imageUrl } pageInfo { page limit hasNextPage } } }`});
const reply=(b,status=200)=>Response.json({ambiente:'teste',versao:'5.6',publicou:false,...b},{status,headers:{'Cache-Control':'no-store'}});
const price=v=>typeof v==='string'&&/^\d{1,7}(?:\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=9999999&&Math.abs(v*100-Math.round(v*100))<1e-6?Math.round(v*100):null;
export function inspect(payload){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return {ok:false,reason:'formato_invalido'};
 if(Object.hasOwn(payload,'errors')&&(!Array.isArray(payload.errors)||payload.errors.length)){
  const codes=Array.isArray(payload.errors)?[...new Set(payload.errors.slice(0,5).map(e=>String(e?.extensions?.code??e?.code??'')).filter(s=>/^\d{1,8}$/.test(s)))]:[];
  return {ok:false,reason:'provider_graphql',codes};
 }
 const data=payload.data?.productOfferV2,nodes=data?.nodes;
 if(!Array.isArray(nodes)||nodes.length>20)return {ok:false,reason:'formato_invalido'};
 const n=nodes.filter(n=>String(n?.shopId)===C.shop_id&&String(n?.itemId)===C.item_id);
 if(n.length!==1)return {ok:true,estado:n.length?'duplicidade':'produto_nao_retornado',retornados:nodes.length,correspondencias:n.length,publicavel:false};
 const row=n[0],min=price(row.priceMin),max=price(row.priceMax),parsed=classify(row);
 const compatible=parsed.oferta?.marca==='Huggies'&&parsed.oferta?.tamanho===C.tamanho&&parsed.oferta?.quantidade===C.quantidade;
 return {ok:true,estado:'produto_retornado',retornados:nodes.length,correspondencias:1,product_url:C.product_url,shop_id:C.shop_id,item_id:C.item_id,nome:typeof row.productName==='string'?row.productName.slice(0,300):null,preco_min_centavos:min,preco_max_centavos:max,moeda_confirmada:false,variante_compativel:compatible,preco_unitario_provisorio:compatible&&min===max&&min>0?Number((min/100/C.quantidade).toFixed(4)):null,imagem_https:!!photoURL(row.imageUrl),link_https:typeof row.offerLink==='string'&&/^https:\/\/(?:s\.shopee\.com\.br|shope\.ee)\/[A-Za-z0-9_-]{1,128}\/?$/.test(row.offerLink),publicavel:false};
}
export function createOnceHandler({env,tokenHash,expiresAt,net=fetch,now=Date.now}={}){
 return async req=>{
  if(req.method!=='POST')return reply({ok:false,reason:'method'},405);
  const token=req.headers.get('x-poupa-once')??'';
  if(!/^[a-f0-9]{64}$/.test(token)||!(/^[a-f0-9]{64}$/.test(tokenHash))||!Number.isFinite(expiresAt)||now()>=expiresAt||await digest(token)!==tokenHash)return reply({ok:false,reason:'not_authorized'},403);
  let args;try{args=await smallJSON(req,128);}catch{return reply({ok:false,reason:'invalid_request'},400);}
  if(args?.acao!=='consultar'||Object.keys(args).length!==1)return reply({ok:false,reason:'invalid_request'},400);
  const base=env.get('SUPABASE_URL'),role=env.get('SUPABASE_SERVICE_ROLE_KEY'),appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
  if(base!==BASE||!role||!appId||!/^\d+$/.test(appId)||!secret)return reply({ok:false,reason:'configuracao'},503);
  const headers={authorization:'Bearer '+role,apikey:role,'Content-Type':'application/json',Prefer:'return=minimal'};
  const append=async(key,payload)=>(await net(base+'/rest/v1/'+TABLE,{method:'POST',headers,body:JSON.stringify({entry_key:key,payload}),redirect:'error',signal:AbortSignal.timeout(5000)})).status;
  try{
   if(now()>=expiresAt)return reply({ok:false,reason:'not_authorized'},403);
   const body=JSON.stringify(buildQuery()),ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
   const lock=await append('claim',{shop_id:C.shop_id,item_id:C.item_id,method:'productOfferV2'});
   if(lock!==201)return reply({ok:false,reason:lock===409?'ja_reservado':'trava_indisponivel'},lock===409?409:503);
   let outcome;
   try{const r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(15000)});
    outcome=r.ok?inspect(await smallJSON(r,500000)):{ok:false,reason:'http_shopee',http:r.status};
   }catch(e){outcome={ok:false,reason:e?.name==='TimeoutError'?'timeout':'falha_shopee'};}
   const entry={...outcome,consultas:1,publicou:false,consultado_em:new Date(now()).toISOString()};
   if(await append('result',entry)!==201)return reply({ok:false,reason:'resultado_nao_gravado',consultas:1},503);
   return reply(entry,outcome.ok?200:502);
  }catch{return reply({ok:false,reason:'falha_trava_ou_registro'},503);}
 };
}

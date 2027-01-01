import {BASE,PROVIDER,digest,smallJSON} from './shopee-feed-edge.mjs';
import {classify,photoURL} from './shopee-category-classificar.mjs';
import {PILOT} from './shopee-product-v57-seeds.mjs';
export const TABLE='poupa_shopee_product_teste_v57_journal', INTERVAL_MS=15000;
const seed=k=>PILOT.find(c=>c.key===k);
export function buildQuery(k){const c=seed(k);if(!c)throw Error('não autorizado');return {query:`{ productOfferV2(shopId:${c.shop_id},itemId:${c.item_id},page:1,limit:20) { nodes { shopId itemId productName priceMin priceMax offerLink imageUrl } pageInfo { page limit hasNextPage } } }`};}
const reply=(b,status=200)=>Response.json({ambiente:'teste',versao:'5.7',publicou:false,...b},{status,headers:{'Cache-Control':'no-store'}});
const price=v=>typeof v==='string'&&/^\d{1,7}(?:\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=9999999&&Math.abs(v*100-Math.round(v*100))<1e-6?Math.round(v*100):null;
const id=v=>typeof v==='string'?v:typeof v==='number'&&Number.isSafeInteger(v)?String(v):null;
const shortLink=v=>typeof v==='string'&&/^https:\/\/(?:s\.shopee\.com\.br|shope\.ee)\/[A-Za-z0-9_-]{1,128}\/?$/.test(v)?v:null;
export function inspect(k,payload){
 const c=seed(k);if(!c)throw Error('não autorizado');
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return {ok:false,reason:'formato_invalido'};
 if(Object.hasOwn(payload,'errors')&&(!Array.isArray(payload.errors)||payload.errors.length)){
  const codes=Array.isArray(payload.errors)?[...new Set(payload.errors.slice(0,5).map(e=>String(e?.extensions?.code??e?.code??'')).filter(s=>/^\d{1,8}$/.test(s)))]:[];
  return {ok:false,reason:'provider_graphql',codes};
 }
 const nodes=payload.data?.productOfferV2?.nodes;
 if(!Array.isArray(nodes)||nodes.length>20)return {ok:false,reason:'formato_invalido'};
 const n=nodes.filter(n=>id(n?.shopId)===c.shop_id&&id(n?.itemId)===c.item_id);
 if(n.length!==1)return {ok:true,estado:n.length?'duplicidade':'produto_nao_retornado',retornados:nodes.length,correspondencias:n.length,publicavel:false};
 const row=n[0],min=price(row.priceMin),max=price(row.priceMax);
 // Classifier is used only to test metadata; price and URL checked independently.
 const parsed=classify({...row,priceMin:'1.00',priceMax:'1.00',offerLink:'https://s.shopee.com.br/fixture'});
 const compatible=parsed.oferta?.marca===c.marca&&parsed.oferta?.tamanho===c.tamanho&&parsed.oferta?.quantidade===c.quantidade;
 return {ok:true,estado:'produto_retornado',retornados:nodes.length,correspondencias:1,product_url:c.product_url,shop_id:c.shop_id,item_id:c.item_id,marca:c.marca,tamanho:c.tamanho,quantidade:c.quantidade,nome:typeof row.productName==='string'?row.productName.slice(0,300):null,preco_min_centavos:min,preco_max_centavos:max,moeda_confirmada:false,variante_compativel:compatible,preco_unitario_provisorio:compatible&&min===max&&min>0?Number((min/100/c.quantidade).toFixed(4)):null,imagem_url:photoURL(row.imageUrl),link_afiliado:shortLink(row.offerLink),publicavel:false};
}
export function nextPilot(rows,now){
 if(!Array.isArray(rows)||rows.length>16||new Set(rows.map(r=>r.entry_key)).size!==rows.length)return {ok:false,reason:'diario_invalido'};
 if(rows.some(r=>!r||! /^(claim|result)_p[1-8]$/.test(r.entry_key)))return {ok:false,reason:'diario_invalido'};
 for(const c of PILOT){
  const claim=rows.find(r=>r.entry_key==='claim_'+c.key),res=rows.find(r=>r.entry_key==='result_'+c.key);
  if(!claim){if(rows.some(r=>Number(r.entry_key.split('_p')[1])>=Number(c.key.slice(1))))return {ok:false,reason:'diario_invalido'};return {ok:true,key:c.key};}
  if(!res)return {ok:false,reason:'reserva_sem_resultado'};
  if(res.payload?.ok!==true)return {ok:false,reason:'lote_interrompido'};
  const at=Date.parse(res.created_at);if(!Number.isFinite(at))return {ok:false,reason:'diario_invalido'};
  if(now-at<INTERVAL_MS)return {ok:false,reason:'intervalo',wait_ms:INTERVAL_MS-(now-at)};
 }
 return {ok:false,reason:'lote_concluido'};
}
export function createOnceHandler({env,tokenHash,expiresAt,net=fetch,now=Date.now}={}){
 return async req=>{
  if(req.method!=='POST')return reply({ok:false,reason:'method'},405);
  const token=req.headers.get('x-poupa-once')??'';
  if(!/^[a-f0-9]{64}$/.test(token)||!(/^[a-f0-9]{64}$/.test(tokenHash))||!Number.isFinite(expiresAt)||now()>=expiresAt||await digest(token)!==tokenHash)return reply({ok:false,reason:'not_authorized'},403);
  let args;try{args=await smallJSON(req,128);}catch{return reply({ok:false,reason:'invalid_request'},400);}
  if(args?.acao!=='consultar'||Object.keys(args).length!==2||!seed(args.produto))return reply({ok:false,reason:'invalid_request'},400);
  const c=seed(args.produto),base=env.get('SUPABASE_URL'),role=env.get('SUPABASE_SERVICE_ROLE_KEY'),appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
  if(base!==BASE||!role||!appId||!/^\d+$/.test(appId)||!secret)return reply({ok:false,reason:'configuracao'},503);
  const headers={authorization:'Bearer '+role,apikey:role,'Content-Type':'application/json',Prefer:'return=minimal'},url=base+'/rest/v1/'+TABLE;
  const append=async(key,payload)=>(await net(url,{method:'POST',headers,body:JSON.stringify({entry_key:key,payload}),redirect:'error',signal:AbortSignal.timeout(5000)})).status;
  try{
   const get=await net(url+'?select=entry_key,payload,created_at&limit=17',{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!get.ok)return reply({ok:false,reason:'diario_indisponivel'},503);
   const next=nextPilot(await smallJSON(get,200000),now());
   if(!next.ok||next.key!==c.key)return reply({ok:false,reason:next.reason??'ordem_invalida'},409);
   if(now()>=expiresAt)return reply({ok:false,reason:'not_authorized'},403);
   const body=JSON.stringify(buildQuery(c.key));
   const lock=await append('claim_'+c.key,{shop_id:c.shop_id,item_id:c.item_id,marca:c.marca,method:'productOfferV2'});
   if(lock!==201)return reply({ok:false,reason:lock===409?'ja_reservado':'trava_indisponivel'},lock===409?409:503);
   let outcome;
   try{const ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
    const r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(15000)});
    outcome=r.ok?inspect(c.key,await smallJSON(r,500000)):{ok:false,reason:'http_shopee',http:r.status};
   }catch(e){outcome={ok:false,reason:e?.name==='TimeoutError'?'timeout':'falha_shopee'};}
   const entry={...outcome,produto:c.key,marca:c.marca,consultas:1,publicou:false,consultado_em:new Date(now()).toISOString()};
   if(await append('result_'+c.key,entry)!==201)return reply({ok:false,reason:'resultado_nao_gravado',consultas:1},503);
   // External response is a summary only: URLs are retained solely in the private journal.
   const {imagem_url,link_afiliado,...safe}=entry;
   return reply({...safe,imagem_https:!!imagem_url,link_https:!!link_afiliado},outcome.ok?200:502);
  }catch{return reply({ok:false,reason:'falha_trava_ou_registro'},503);}
 };
}

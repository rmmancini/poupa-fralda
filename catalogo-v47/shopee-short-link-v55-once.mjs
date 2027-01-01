import {buildShortLinkRequest,inspectShortLinkResponse} from './shopee-short-link-v50.mjs';
import {BASE,PROVIDER,digest,smallJSON} from './shopee-feed-edge.mjs';

// Fixed candidate list, both manually reviewed in V5.4. No arbitrary URL.
export const CANDIDATES=Object.freeze({
 huggies:Object.freeze({shop_id:'1547988074',item_id:'23798567251',product_url:'https://shopee.com.br/product/1547988074/23798567251',tamanho:'M',quantidade:40,estado:'aguardando_validacao',publicavel:false}),
 personal:Object.freeze({shop_id:'893869193',item_id:'22297154637',product_url:'https://shopee.com.br/product/893869193/22297154637',tamanho:'XXG',quantidade:24,estado:'aguardando_validacao',publicavel:false}),
});
export const TABLE='poupa_shopee_short_link_teste_v55_journal';
const result=(body,status=200)=>Response.json({ambiente:'teste',versao:'5.5',publicou:false,...body},{status,headers:{'Cache-Control':'no-store'}});
export function createOnceHandler({env,tokenHash,expiresAt,net=fetch,now=Date.now}={}){
 return async req=>{
  if(req.method!=='POST')return result({ok:false,reason:'method'},405);
  const token=req.headers.get('x-poupa-once')??'';
  if(!/^[a-f0-9]{64}$/.test(token)||!(/^[a-f0-9]{64}$/.test(tokenHash))||!Number.isFinite(expiresAt)||now()>=expiresAt||await digest(token)!==tokenHash)return result({ok:false,reason:'not_authorized'},403);
  let args;try{args=await smallJSON(req,128);}catch{return result({ok:false,reason:'invalid_request'},400);}
  if(args?.acao!=='gerar' || Object.keys(args).length!==2 || !Object.hasOwn(CANDIDATES,args.produto))return result({ok:false,reason:'invalid_request'},400);
  const CANDIDATE=CANDIDATES[args.produto];
  const base=env.get('SUPABASE_URL'),role=env.get('SUPABASE_SERVICE_ROLE_KEY'),appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
  if(base!==BASE||!role||!appId||!/^\d+$/.test(appId)||!secret)return result({ok:false,reason:'configuracao'},503);
  const headers={authorization:'Bearer '+role,apikey:role,'Content-Type':'application/json',Prefer:'return=minimal'};
  const append=async(key,payload)=>(await net(base+'/rest/v1/'+TABLE,{method:'POST',headers,body:JSON.stringify({entry_key:key,payload}),redirect:'error',signal:AbortSignal.timeout(5000)})).status;
  const body=JSON.stringify(buildShortLinkRequest(CANDIDATE).request);
  try{
   // Read-only proof of a compatible manual review. Never transfer account or price to Shopee.
   const reviews=await net(base+'/rest/v1/poupa_shopee_catalog_teste_v54_reviews?select=product_url,tamanho,quantidade,moeda,preco_centavos&product_url=eq.'+encodeURIComponent(CANDIDATE.product_url)+'&limit=20',{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!reviews.ok)return result({ok:false,reason:'conferencia_indisponivel'},503);
   const rows=await smallJSON(reviews,20000);
   if(!Array.isArray(rows)||!rows.some(r=>r.product_url===CANDIDATE.product_url&&r.tamanho===CANDIDATE.tamanho&&r.quantidade===CANDIDATE.quantidade&&r.moeda==='BRL'&&Number.isInteger(r.preco_centavos)&&r.preco_centavos>0))return result({ok:false,reason:'conferencia_ausente'},409);
   // Per-product PK closes each of the two authorized requests even after timeout.
   if(now()>=expiresAt)return result({ok:false,reason:'not_authorized'},403);
   const lock=await append('claim_'+args.produto,{shop_id:CANDIDATE.shop_id,item_id:CANDIDATE.item_id});

   if(lock!==201)return result({ok:false,reason:lock===409?'ja_reservado':'trava_indisponivel'},lock===409?409:503);
   let outcome;
   try{
    const ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
    const r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(15000)});
    outcome=r.ok?inspectShortLinkResponse(CANDIDATE,await smallJSON(r,65536)):{ok:false,reason:'http_shopee',http:r.status};
   }catch(e){outcome={ok:false,reason:e?.name==='TimeoutError'?'timeout':'falha_shopee'};}
   const entry={...outcome,consultas:1,publicou:false,consultado_em:new Date(now()).toISOString()};
   if(await append('result_'+args.produto,entry)!==201)return result({ok:false,reason:'resultado_nao_gravado',consultas:1},503);
   return result(entry,outcome.ok?200:502);
  }catch{return result({ok:false,reason:'falha_trava_ou_registro'},503);}
 };
}

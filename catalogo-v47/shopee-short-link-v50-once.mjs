import {buildShortLinkRequest,inspectShortLinkResponse} from './shopee-short-link-v50.mjs';
import {BASE,PROVIDER,digest,smallJSON} from './shopee-feed-edge.mjs';

// Produto verificado manualmente no anúncio da Panvel. Não é uma importação de catálogo.
export const CANDIDATE=Object.freeze({
 shop_id:'1609010660',item_id:'22194647056',
 product_url:'https://shopee.com.br/product/1609010660/22194647056',
 estado:'aguardando_validacao',publicavel:false
});
export const TABLE='poupa_shopee_short_link_teste_v50_journal';
const result=(body,status=200)=>Response.json({ambiente:'teste',versao:'5.0',publicou:false,...body},{status,headers:{'Cache-Control':'no-store'}});
export function createOnceHandler({env,tokenHash,expiresAt,net=fetch,now=Date.now}={}){
 return async req=>{
  if(req.method!=='POST')return result({ok:false,reason:'method'},405);
  const token=req.headers.get('x-poupa-once')??'';
  if(!/^[a-f0-9]{64}$/.test(token)||!(/^[a-f0-9]{64}$/.test(tokenHash))||!Number.isFinite(expiresAt)||now()>=expiresAt||await digest(token)!==tokenHash)return result({ok:false,reason:'not_authorized'},403);
  let args;try{args=await smallJSON(req,128);}catch{return result({ok:false,reason:'invalid_request'},400);}
  if(args?.acao!=='gerar' || Object.keys(args).length!==1)return result({ok:false,reason:'invalid_request'},400);
  const base=env.get('SUPABASE_URL'),role=env.get('SUPABASE_SERVICE_ROLE_KEY'),appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
  if(base!==BASE||!role||!appId||!/^\d+$/.test(appId)||!secret)return result({ok:false,reason:'configuracao'},503);
  const headers={authorization:'Bearer '+role,apikey:role,'Content-Type':'application/json',Prefer:'return=minimal'};
  const append=async(key,payload)=>(await net(base+'/rest/v1/'+TABLE,{method:'POST',headers,body:JSON.stringify({entry_key:key,payload}),redirect:'error',signal:AbortSignal.timeout(5000)})).status;
  const body=JSON.stringify(buildShortLinkRequest(CANDIDATE).request);
  const ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
  try{
   // PK global: mesmo em chamadas simultâneas/reinício, uma única reserva.
   const lock=await append('claim',{shop_id:CANDIDATE.shop_id,item_id:CANDIDATE.item_id});
   if(lock!==201)return result({ok:false,reason:lock===409?'ja_reservado':'trava_indisponivel'},lock===409?409:503);
   let outcome;
   try{
    const r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(15000)});
    outcome=r.ok?inspectShortLinkResponse(CANDIDATE,await smallJSON(r,65536)):{ok:false,reason:'http_shopee',http:r.status};
   }catch(e){outcome={ok:false,reason:e?.name==='TimeoutError'?'timeout':'falha_shopee'};}
   const entry={...outcome,consultas:1,publicou:false,consultado_em:new Date(now()).toISOString()};
   if(await append('result',entry)!==201)return result({ok:false,reason:'resultado_nao_gravado',consultas:1},503);
   return result(entry,outcome.ok?200:502);
  }catch{return result({ok:false,reason:'falha_trava_ou_registro'},503);}
 };
}

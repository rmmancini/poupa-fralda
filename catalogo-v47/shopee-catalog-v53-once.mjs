// Executor exclusivo de homologação, capacidade temporária e claim global.
import {BASE,PROVIDER,digest,smallJSON} from './shopee-feed-edge.mjs';
import {PLAN52 as PLAN,runFullBatch,validateFullPage} from './shopee-catalog-v52.mjs';
import {inspectCandidate} from './shopee-catalog-v50.mjs';
export const TABLE='poupa_shopee_catalog_teste_v53_journal';
const respond=(body,status=200)=>Response.json({ambiente:'teste',versao:'5.3',publicou:false,...body},{status,headers:{'Cache-Control':'no-store'}});
export function observePage(payload,request){
 const checked=validateFullPage(payload,request);
 if(!checked.ok)return {ok:false,reason:checked.reason,codes:checked.codes};
 const changes=Object.create(null);let titleCandidates=0,validWithTypeUnknown=0;
 for(const row of checked.rows){
  const t=row.updateType===null?'null':/^[A-Z][A-Z0-9_]{0,30}$/.test(row.updateType)?row.updateType:'outro';
  changes[t]=(changes[t]??0)+1;
  if(inspectCandidate(row).ok){titleCandidates++;if(row.updateType!==null)validWithTypeUnknown++;}
 }
 return {ok:true,linhas:checked.rows.length,tipos:changes,candidatosCamposOk:titleCandidates,tipoNaoConfirmado:validWithTypeUnknown};
}
export function createOnceHandler({env,tokenHash,expiresAt,net=fetch,now=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms)),background}={}){
 return async req=>{
  if(req.method!=='POST')return respond({ok:false,reason:'method'},405);
  const token=req.headers.get('x-poupa-once')??'';
  if(!/^[a-f0-9]{64}$/.test(token)||!(/^[a-f0-9]{64}$/.test(tokenHash))||!Number.isFinite(expiresAt)||now()>=expiresAt||await digest(token)!==tokenHash)return respond({ok:false,reason:'not_authorized'},403);
  let args;try{args=await smallJSON(req,128);}catch{return respond({ok:false,reason:'invalid_request'},400);}
  if(args?.acao!=='importar' || Object.keys(args).length!==1)return respond({ok:false,reason:'invalid_request'},400);
  const base=env.get('SUPABASE_URL'),role=env.get('SUPABASE_SERVICE_ROLE_KEY'),appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
  if(base!==BASE||!role||!/^\d+$/.test(appId??'')||!secret||typeof background!=='function')return respond({ok:false,reason:'configuracao'},503);
  const headers={authorization:'Bearer '+role,apikey:role,'Content-Type':'application/json',Prefer:'return=minimal'};
  const append=async(entry_key,payload)=>(await net(base+'/rest/v1/'+TABLE,{method:'POST',headers,body:JSON.stringify({entry_key,payload}),redirect:'error',signal:AbortSignal.timeout(5000)})).status;
  try{
   const lock=await append('claim',{plano:PLAN,modo:'unico'});
   if(lock!==201)return respond({ok:false,reason:lock===409?'ja_reservado':'trava_indisponivel'},lock===409?409:503);
   const started=now(),observacoes=[];let providerError=null,dispatched=0;
   const provider=async query=>{
    if(dispatched>=PLAN.calls)throw Error('limite');
    if(now()-started>110000){providerError={reason:'tempo_local'};throw Error('tempo_local');}
    const body=JSON.stringify(query),ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
    let r;dispatched++;
    try{r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(8000)});}
    catch(e){providerError={reason:e?.name==='TimeoutError'?'timeout':'falha_transporte'};throw e;}
    if(!r.ok){providerError={reason:'http_shopee',http:r.status};throw Error('http');}
    let payload;try{payload=await smallJSON(r,4000000);}catch(e){providerError={reason:'resposta_acima_limite_ou_json'};throw e;}
    if(query.variables)observacoes.push(observePage(payload,query));
    return payload;
   };
   const record=async(k,v)=>{
    const value=k==='result'?{...v,dispatched,observacoes,providerError}:v;
    if(await append(k,value)!==201)throw Error('diario');
   };
   background(runFullBatch({approved:true,claim:async()=>true,provider,pause,record}).catch(()=>{}));
   return respond({ok:true,estado:'em_andamento',maxChamadas:PLAN.calls},202);
  }catch{return respond({ok:false,reason:'falha_trava_ou_registro'},503);}
 };
}

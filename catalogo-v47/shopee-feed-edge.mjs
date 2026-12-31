import {buildFeedListProbe,buildFeedDetailProbe,summarizeFeedList,summarizeFeedDetail} from './shopee-feed-probe.mjs';
const ORIGIN='https://rmmancini.github.io';
const BASE='https://opiwcoxnsttvdbsjcqnz.supabase.co';
const PROVIDER='https://open-api.affiliate.shopee.com.br/graphql';
const CORS={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Vary':'Origin','Cache-Control':'no-store'};
const response=(obj,status=200)=>Response.json(obj,{status,headers:CORS});
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
const smallJSON=async (res,max=1000000)=>{
 const reader=res.body?.getReader();if(!reader)throw Error('no_body');
 const textDecoder=new TextDecoder('utf-8',{fatal:true});let size=0,output='';
 try{
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('size_guard');}output+=textDecoder.decode(value,{stream:true});}
  output+=textDecoder.decode();return JSON.parse(output);
 }finally{reader.releaseLock();}
};
const detectShape=raw=>{
 if(typeof raw!=='string'||!raw.trim())return {format:'vazio',signals:[]};
 const t=raw.trim();
 try{
  const v=JSON.parse(t);
  if(Array.isArray(v))return {format:'json_array',signals:[]};
  if(v&&typeof v==='object'){
   // Sinais apenas: não confirmam a semântica, preço, disponibilidade ou permissão de exibição.
   const keys=new Set(Object.keys(v).map(k=>k.toLowerCase().replace(/[_-]/g,'')));
   const groups={nome:['productname','itemname','name','title'],preco:['price','pricemin','pricemax','saleprice'],foto:['imageurl','image','imageurls','imagepath','imagelink'],link:['offerlink','productlink','affiliatelink','url'],identificador:['itemid','productid','shopid']};
   return {format:'json_objeto',signals:Object.keys(groups).filter(k=>groups[k].some(x=>keys.has(x)))};
  }
  return {format:'json_escalar',signals:[]};
 }catch{}
 return {format:/[\t|;,]/.test(t)?'texto_possivelmente_delimitado':'texto',signals:[]};
};
function chooseFeed(payload){
 const feeds=payload.data.listItemFeeds.feeds.filter(f=>String(f.totalCount)!=='0');
 if(!feeds.length)return null;
 const match=feeds.find(f=>/\b(fraldas?|diapers?|nappies)\b/i.test(f.datafeedName.normalize('NFD').replace(/[\u0300-\u036f]/g,'')+' '+f.description.normalize('NFD').replace(/[\u0300-\u036f]/g,'')));
 return {id:(match??feeds[0]).datafeedId,selection:match?'metadados_fraldas':'primeiro_nao_vazio'};
}
export function createHandler({env,net=fetch,now=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms)),log=console.log}={}){
 // Uma execução por isolate; sem estado distribuído ou garantia global. Sem repetição automática.
 let attempted=false;
 const emit=(stage,extra={})=>log(JSON.stringify({event:'shopee-feed-v45',stage,...extra}));
 return async function handle(req){
  if(req.headers.get('origin')!==ORIGIN)return response({sucesso:false,erro:'origem'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
  if(req.method!=='POST')return response({sucesso:false,erro:'metodo'},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return response({sucesso:false,erro:'sessao'},401);
  let arg;try{arg=await smallJSON(req,128);}catch{return response({sucesso:false,erro:'requisicao'},400);}
  if(!arg||typeof arg!=='object'||Array.isArray(arg)||Object.keys(arg).length!==1||arg.diagnostico!=='feed')return response({sucesso:false,erro:'requisicao'},400);
  const base=env.get('SUPABASE_URL'),key=env.get('SUPABASE_ANON_KEY'),appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
  if(base!==BASE||!key||!appId||!/^\d+$/.test(appId)||!secret)return response({sucesso:false,erro:'configuracao'},503);
  const headers={authorization:auth,apikey:key,'Content-Type':'application/json'};
  let calls=0,stage='autenticacao',listSummary=null,selection=null;
  const finish=(extra,status=200)=>{const result={ambiente:'teste',versao:'4.5-diagnostico',consultas:calls,salvou:false,publicou:false,...extra};emit(stage,{consultas:calls,sucesso:result.sucesso,erro:result.erro??null,codigos:result.codigos??[],lista:result.lista??null,amostra:result.amostra??null,selecao:result.selecao??null,http:result.http??null});return response(result,status);};
  const provider=async query=>{
   const body=JSON.stringify(query),ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
   calls++;const r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(12000)});
   if(!r.ok)return {http:r.status};
   return {payload:await smallJSON(r)};
  };
  try{
   const u=await net(base+'/auth/v1/user',{headers,redirect:'error',signal:AbortSignal.timeout(7000)});
   if(!u.ok||!(await smallJSON(u,200000)).id)return response({sucesso:false,erro:'sessao'},401);
   stage='administrador';const admin=await net(base+'/rest/v1/rpc/crm_is_admin',{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(7000)});
   if(!admin.ok||await smallJSON(admin,1000)!==true)return response({sucesso:false,erro:'administrador'},403);
   if(attempted)return response({sucesso:false,erro:'limite_diagnostico'},429);
   attempted=true;stage='lista';
   const list=await provider(buildFeedListProbe());
   if(list.http)return finish({sucesso:false,erro:'http_shopee',http:list.http},502);
   listSummary=summarizeFeedList(list.payload);
   if(!listSummary.ok)return finish({sucesso:false,erro:listSummary.reason,codigos:listSummary.codes??[]},502);
   const feed=chooseFeed(list.payload);
   if(!feed)return finish({sucesso:true,lista:listSummary,amostra:null,resultado:'sem_feed_nao_vazio'});
   selection=feed.selection;
   const detail=buildFeedDetailProbe(list.payload,feed.id);
   if(!detail.ok)return finish({sucesso:false,erro:detail.reason,lista:listSummary},502);
   // Aguardar intervalo conservador antes da única consulta de detalhe.
   stage='detalhe';await pause(15000);
   const sample=await provider(detail.request);
   if(sample.http)return finish({sucesso:false,erro:'http_shopee',http:sample.http,lista:listSummary,selecao:selection},502);
   const summary=summarizeFeedDetail(sample.payload);
   if(!summary.ok)return finish({sucesso:false,erro:summary.reason,codigos:summary.codes??[],lista:listSummary,selecao:selection},502);
   const shape=detectShape(sample.payload.data.getItemFeedData.rows[0]?.columns);
   return finish({sucesso:true,lista:listSummary,selecao:selection,amostra:{...summary,...shape},resultado:'contrato_observado'});
  }catch(e){
   // Nenhum texto bruto de exceção, credencial, cookie ou resposta do provedor.
   return finish({sucesso:false,erro:e?.name==='TimeoutError'?'timeout':'falha',lista:listSummary,selecao:selection},502);
  }
 };
}

// Compartilhados com o diagnóstico V4.6; comportamento V4.5 preservado.
export {ORIGIN,BASE,PROVIDER,CORS,response,digest,smallJSON,detectShape};

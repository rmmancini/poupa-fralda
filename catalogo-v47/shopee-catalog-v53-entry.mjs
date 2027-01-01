import {ORIGIN,BASE,CORS,response,smallJSON} from './shopee-feed-edge.mjs';
import {PLAN52,readSnapshots,adminCandidate} from './shopee-catalog-v52.mjs';
// V5.3: leitura da base anterior e do diário isolado; nunca chama a Shopee.
export function reviewJournal(rows,now=Date.now()){
 if(!Array.isArray(rows)||rows.length>7||rows.some(x=>!x||!['claim','stage-1','stage-2','stage-3','stage-4','stage-5','result'].includes(x.entry_key))||new Set(rows.map(x=>x.entry_key)).size!==rows.length)throw Error('diario');
 const claim=rows.find(x=>x.entry_key==='claim'),result=rows.find(x=>x.entry_key==='result'),p=result?.payload;
 const reserved=rows.filter(x=>/^stage-[1-5]$/.test(x.entry_key)).length;
 const state=result?(p?.ok===true?'concluido':'interrompido'):claim?(now-Date.parse(claim.created_at)>145000?'interrompido':'em_andamento'):'nao_iniciado';
 const safeInt=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max?v:0;
 const validResult=state==='concluido'&&p.publicationAllowed===false&&p.calls===reserved&&p.dispatched===reserved&&reserved<=5&&Number.isInteger(p.scanned)&&p.scanned>=0&&p.scanned<=2000;
 const summary={estado:validResult?'concluido':state==='concluido'?'interrompido':state,reservadas:reserved,despachadas:result&&Number.isInteger(p?.dispatched)&&p.dispatched>=0&&p.dispatched<=reserved?p.dispatched:null,linhas:validResult?p.scanned:0,novosCandidatos:validResult?safeInt(p.totalCandidates,2000):0,fullFeeds:safeInt(p?.fullFeeds,1000),codigos:Array.isArray(p?.codes)?p.codes.filter(x=>typeof x==='string'&&/^\d{1,8}$/.test(x)).slice(0,3):[]};
 return {summary,snapshot:validResult?{source_observed_at:result.created_at,payload:p}:null};
}
export function createHandler({env,net=fetch}={}){
 return async req=>{
  if(req.headers.get('origin')!==ORIGIN)return response({sucesso:false,erro:'origem'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
  if(req.method!=='POST')return response({sucesso:false,erro:'metodo'},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return response({sucesso:false,erro:'sessao'},401);
  let arg;try{arg=await smallJSON(req,128);}catch{return response({sucesso:false,erro:'requisicao'},400);}
  if(!arg||Object.keys(arg).length!==1||arg.acao!=='status')return response({sucesso:false,erro:'requisicao'},400);
  const base=env.get('SUPABASE_URL'),key=env.get('SUPABASE_ANON_KEY'),service=env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(base!==BASE||!key||!service)return response({sucesso:false,erro:'configuracao'},503);
  const headers={authorization:auth,apikey:key,'Content-Type':'application/json'},priv={authorization:'Bearer '+service,apikey:service,'Content-Type':'application/json'};
  const safe=(url,opts={})=>net(url,{...opts,redirect:'error',signal:AbortSignal.timeout(8000)});
  try{
   const u=await safe(base+'/auth/v1/user',{headers});if(!u.ok||!(await smallJSON(u,200000)).id)return response({sucesso:false,erro:'sessao'},401);
   const a=await safe(base+'/rest/v1/rpc/crm_is_admin',{method:'POST',headers,body:'{}'});if(!a.ok||await smallJSON(a,1000)!==true)return response({sucesso:false,erro:'administrador'},403);
   const r=await safe(base+'/rest/v1/poupa_shopee_catalog_teste_v52_snapshots?select=source_observed_at,payload&order=source_observed_at.asc&limit=8',{headers:priv});
   if(!r.ok)return response({sucesso:false,erro:'catalogo'},503);
   const saved=await smallJSON(r,2000000);
   if(!Array.isArray(saved))return response({sucesso:false,erro:'catalogo'},503);
   let review={summary:{estado:'indisponivel',reservadas:0,despachadas:null,linhas:0,novosCandidatos:0,fullFeeds:0,codigos:[]},snapshot:null};
   try{const j=await safe(base+'/rest/v1/poupa_shopee_catalog_teste_v53_journal?select=entry_key,payload,created_at&order=created_at.asc&limit=8',{headers:priv});if(j.ok)review=reviewJournal(await smallJSON(j,800000));}catch{}
   const snapshot=readSnapshots(review.snapshot?[...saved,review.snapshot]:saved);
   if(!snapshot.ok||(!snapshot.candidates.length&&snapshot.ignored))return response({sucesso:false,erro:'catalogo'},503);
   return response({sucesso:true,ambiente:'teste',versao:'5.3',publicou:false,importacaoLiberada:false,chamadasNovas:0,lote:review.summary,plano:PLAN52,consultado_em:snapshot.last,ignorados:snapshot.ignored,total:snapshot.candidates.length,candidatos:snapshot.candidates.map(adminCandidate)});
  }catch{return response({sucesso:false,erro:'falha'},502);}
 };
}
if(typeof Deno!=='undefined')Deno.serve(createHandler({env:Deno.env}));

import {ORIGIN,BASE,CORS,response,smallJSON} from './shopee-feed-edge.mjs';
import {PLAN52,readSnapshots,adminCandidate} from './shopee-catalog-v52.mjs';
// Endpoint exclusivamente de leitura; nenhuma capacidade de chamar Shopee.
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
   const snapshot=readSnapshots(await smallJSON(r,2000000));
   if(!snapshot.ok||(!snapshot.candidates.length&&snapshot.ignored))return response({sucesso:false,erro:'catalogo'},503);
   return response({sucesso:true,ambiente:'teste',versao:'5.2',publicou:false,importacaoLiberada:false,chamadasNovas:0,plano:PLAN52,consultado_em:snapshot.last,ignorados:snapshot.ignored,total:snapshot.candidates.length,candidatos:snapshot.candidates.map(adminCandidate)});
  }catch{return response({sucesso:false,erro:'falha'},502);}
 };
}
if(typeof Deno!=='undefined')Deno.serve(createHandler({env:Deno.env}));

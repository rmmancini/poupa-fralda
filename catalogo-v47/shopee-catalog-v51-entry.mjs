import {ORIGIN,BASE,PROVIDER,CORS,response,digest,smallJSON} from './shopee-feed-edge.mjs';
import {PLAN,runBatch} from './shopee-catalog-v51.mjs';
// Não habilitar antes de nova autorização específica do Rafael.
const APPROVED=false;
export function createHandler({env,net=fetch,background,approved=APPROVED,pause=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now}={}){
 return async req=>{
  if(req.headers.get('origin')!==ORIGIN)return response({sucesso:false,erro:'origem'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
  if(req.method!=='POST')return response({sucesso:false,erro:'metodo'},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return response({sucesso:false,erro:'sessao'},401);
  let arg;try{arg=await smallJSON(req,128);}catch{return response({sucesso:false,erro:'requisicao'},400);}
  if(!arg||Object.keys(arg).length!==1||!['status','iniciar'].includes(arg.acao))return response({sucesso:false,erro:'requisicao'},400);
  const base=env.get('SUPABASE_URL'),key=env.get('SUPABASE_ANON_KEY'),service=env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(base!==BASE||!key||!service)return response({sucesso:false,erro:'configuracao'},503);
  const headers={authorization:auth,apikey:key,'Content-Type':'application/json'},priv={authorization:'Bearer '+service,apikey:service,'Content-Type':'application/json'};
  const journal=base+'/rest/v1/poupa_shopee_catalog_teste_v51_journal';
  const safe=(url,opts={})=>net(url,{...opts,redirect:'error',signal:AbortSignal.timeout(8000)});
  const shell={ambiente:'teste',versao:'5.1',liberado:approved===true,plano:PLAN,publicou:false};
  try{
   const u=await safe(base+'/auth/v1/user',{headers});if(!u.ok||!(await smallJSON(u,200000)).id)return response({sucesso:false,erro:'sessao'},401);
   const a=await safe(base+'/rest/v1/rpc/crm_is_admin',{method:'POST',headers,body:'{}'});if(!a.ok||await smallJSON(a,1000)!==true)return response({sucesso:false,erro:'administrador'},403);
   if(arg.acao==='status'){
    const r=await safe(journal+'?select=entry_key,payload,created_at&order=created_at.asc',{headers:priv});
    if(!r.ok)return response({...shell,sucesso:false,erro:'diario'},503);
    const rows=await smallJSON(r,800000);if(!Array.isArray(rows)||rows.length>7)return response({...shell,sucesso:false,erro:'diario'},503);
    const result=rows.find(x=>x.entry_key==='result'),claim=rows.find(x=>x.entry_key==='claim');
    const reserved=rows.filter(x=>/^stage-[1-5]$/.test(x.entry_key)).length;
    // Retornar somente candidatos não publicáveis; nunca URLs de compra.
    const data=result?.payload, candidates=data?.ok===true&&Array.isArray(data.candidates)?data.candidates.map(({nome,marca,tamanho,quantidade})=>({nome,marca,tamanho,quantidade})):[]; 
    return response({...shell,sucesso:true,chamadasReservadas:reserved,estado:result?(data.ok?'concluido':'interrompido'):claim?(now()-Date.parse(claim.created_at)>140000?'interrompido':'em_andamento'):approved?'pronto':'aguardando_autorizacao',linhas:data?.scanned??0,totalCandidatos:data?.totalCandidates??0,candidatos:candidates});
   }
   if(approved!==true)return response({...shell,sucesso:false,erro:'aguardando_autorizacao'},409);
   const appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();if(!/^\d+$/.test(appId??'')||!secret||typeof background!=='function')return response({...shell,sucesso:false,erro:'configuracao'},503);
   const append=async(entry_key,payload)=>{const r=await safe(journal,{method:'POST',headers:{...priv,Prefer:'return=minimal'},body:JSON.stringify({entry_key,payload})});return r.status;};
   // A resposta 201 é a única autorização operacional de início. Lock global persistente.
   if(await append('claim',{plano:PLAN})!==201)return response({...shell,sucesso:false,erro:'ja_reservado_ou_diario'},409);
   const started=now();
   const provider=async query=>{
    if(now()-started>110000)throw Error('tempo_local');
    const body=JSON.stringify(query),ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
    const r=await safe(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body});
    if(!r.ok)throw Error('http');
    return smallJSON(r,4000000);
   };
   background(runBatch({approved:true,claim:async()=>true,provider,pause,record:async(k,v)=>{if(await append(k,v)!==201)throw Error('diario');}}).catch(()=>{}));
   return response({...shell,sucesso:true,estado:'em_andamento'},202);
  }catch{return response({...shell,sucesso:false,erro:'falha'},502);}
 };
}
if(typeof Deno!=='undefined')Deno.serve(createHandler({env:Deno.env,background:p=>EdgeRuntime.waitUntil(p)}));

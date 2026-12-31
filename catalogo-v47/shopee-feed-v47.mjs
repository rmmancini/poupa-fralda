import {ORIGIN,BASE,PROVIDER,CORS,response,digest,smallJSON} from './shopee-feed-edge.mjs';
import {buildFeedListProbe,buildFeedDetailProbe,summarizeFeedList} from './shopee-feed-probe.mjs';
import {chooseFeeds,inspectSample} from './shopee-feed-v46.mjs';

const MAX_CALLS=5, WAIT=15000;
const V47=Object.freeze({version:'47',maxPage:20,offset:0,approvedLimit:20});
const V48=Object.freeze({version:'48',maxPage:100,offset:20,approvedLimit:100});
// Documentação brasileira (captura enviada em 31/12/2026): máximo oficial 500 itens/página.
// Guarda local de homologação: 20 por catálogo (até 80 linhas, cinco chamadas).
export const APPROVED_PAGE_LIMIT=20;
const knownBrands=['Pampers','Huggies','Babysec','MamyPoko','Turma da Mônica','Pom Pom','Personal','Cremer'];
const aliases=new Set(['productname','itemname','name','title','price','pricemin','pricemax','saleprice','imageurl','image','imageurls','imagepath','imagelink','imgurl','offerlink','productlink','affiliatelink','url','itemurl','trackinglink','deeplink','itemid','productid','shopid','category','categoryname','productcategory','productcategoryname','itemcategory','itemcategoryname']);
const formats=['vazio','json_array','json_objeto','json_escalar','texto_possivelmente_delimitado','texto'];
const count=x=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0?String(x):typeof x==='string'&&/^(0|[1-9]\d{0,18})$/.test(x)&&BigInt(x)<=9223372036854775807n?x:null;
const providerCodes=p=>Array.isArray(p?.errors)?[...new Set(p.errors.slice(0,3).map(e=>String(e?.extensions?.code??e?.code??'')).filter(x=>/^\d{1,8}$/.test(x)))]:[];
function summarizePage(payload,limit,offset=0){
 if(!Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(offset)||offset<0||offset>20)return {ok:false,erro:'paginacao_invalida'};
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return {ok:false,erro:'resposta_invalida'};
 if('errors' in payload&&(!Array.isArray(payload.errors)||payload.errors.length))return {ok:false,erro:'provider_graphql',codigos:providerCodes(payload)};
 const data=payload.data?.getItemFeedData,p=data?.pageInfo,rows=data?.rows,total=count(p?.totalCount);
 if(!Array.isArray(rows)||!p||total===null||BigInt(total)<BigInt(offset)||count(p.offset)!==String(offset)||count(p.limit)!==String(limit)||typeof p.hasMore!=='boolean'||rows.length>limit)return {ok:false,erro:'paginacao_invalida'};
 const remaining=BigInt(total)-BigInt(offset);
 if(rows.length!==Number(remaining<BigInt(limit)?remaining:BigInt(limit))||p.hasMore!==(remaining>BigInt(rows.length)))return {ok:false,erro:'paginacao_invalida'};
 const found=new Set(),keys=new Set(),shapeCounts={},out={linhas:rows.length,fraldasNome:0,fraldasCategoria:0,comPreco:0,comFoto:0,comLink:0,comLinkOferta:0,comPrecoVenda:0,comVendaAbaixoPreco:0};
 for(const row of rows){
  if(!row||typeof row!=='object'||!Object.hasOwn(row,'columns')||!Object.hasOwn(row,'updateType')||(row.columns!==null&&typeof row.columns!=='string')||(row.updateType!==null&&typeof row.updateType!=='string'))return {ok:false,erro:'linha_invalida'};
  const a=inspectSample(row.columns);shapeCounts[a.format]=(shapeCounts[a.format]??0)+1;
  if(a.format==='json_objeto')for(const key of Object.keys(JSON.parse(row.columns))){const k=key.toLowerCase().replace(/[_-]/g,'');if(aliases.has(k))keys.add(k);}
  if(a.fraldaNoNome)out.fraldasNome++;
  if(a.fraldaNaCategoria)out.fraldasCategoria++;
  if(a.precoNumerico)out.comPreco++;
  if(a.precoVendaNumerico)out.comPrecoVenda++;
  if(a.vendaAbaixoPreco)out.comVendaAbaixoPreco++;
  if(a.fotoHttps)out.comFoto++;
  if(a.linkHttps)out.comLink++;
  if(a.linkOfertaHttps)out.comLinkOferta++;
  for(const b of a.marcas)if(knownBrands.includes(b))found.add(b);
 }
 return {ok:true,...out,formatos:Object.fromEntries(formats.filter(x=>shapeCounts[x]).map(x=>[x,shapeCounts[x]])),campos:[...keys].sort(),marcas:[...found]};
}
export {summarizePage};
const detailQuery='query FeedBatchProbe($id: String!, $offset: Int, $limit: Int) { getItemFeedData(datafeedId: $id, offset: $offset, limit: $limit) { rows { columns updateType } pageInfo { offset limit totalCount hasMore } } }';
const safePage=(payload,id,limit,offset)=>{const d=buildFeedDetailProbe(payload,id);if(!d.ok)return d;return {ok:true,request:{query:detailQuery,variables:{id,limit,offset}}};};
export const APPROVED_V48_PAGE_LIMIT=100;
export function createV47Handler(options={}){return createFeedHandler(V47,options);}
export function createV48Handler(options={}){return createFeedHandler(V48,options);}
function createFeedHandler(config,{env,net=fetch,now=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms)),background,approvedLimit=config.approvedLimit,log=console.log}={}){
 const {version,offset,maxPage}=config,TABLE='poupa_shopee_feed_teste_v'+version+'_journal';
 const enabled=Number.isInteger(approvedLimit)&&approvedLimit>=1&&approvedLimit<=maxPage;
 const shell={ambiente:'teste',versao:'4.'+version.slice(1)+'-diagnostico',limitePorCatalogo:enabled?approvedLimit:0,offset,liberado:enabled,publicou:false};
 let attempted=false;
 return async req=>{
  if(req.headers.get('origin')!==ORIGIN)return response({sucesso:false,erro:'origem'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
  if(req.method!=='POST')return response({sucesso:false,erro:'metodo'},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return response({sucesso:false,erro:'sessao'},401);
  let arg;try{arg=await smallJSON(req,128);}catch{return response({sucesso:false,erro:'requisicao'},400);}
  if(!arg||Array.isArray(arg)||Object.keys(arg).length!==1||!['status-v'+version,'iniciar-v'+version].includes(arg.diagnostico))return response({sucesso:false,erro:'requisicao'},400);
  const base=env.get('SUPABASE_URL'),key=env.get('SUPABASE_ANON_KEY'),appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
  if(base!==BASE||!key)return response({sucesso:false,erro:'configuracao'},503);
  const headers={authorization:auth,apikey:key,'Content-Type':'application/json'};
  const journalURL=base+'/rest/v1/'+TABLE;
  const append=async(entry_key,payload)=>{
   const r=await net(journalURL,{method:'POST',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify({entry_key,payload}),redirect:'error',signal:AbortSignal.timeout(4000)});
   return r.status;
  };
  const emit=(stage,info={})=>log(JSON.stringify({event:'shopee-feed-v'+version,stage,...info}));
  try{
   const u=await net(base+'/auth/v1/user',{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!u.ok||!(await smallJSON(u,200000)).id)return response({sucesso:false,erro:'sessao'},401);
   const admin=await net(base+'/rest/v1/rpc/crm_is_admin',{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!admin.ok||await smallJSON(admin,1000)!==true)return response({sucesso:false,erro:'administrador'},403);
   if(arg.diagnostico==='status-v'+version){
    const r=await net(journalURL+'?select=entry_key,payload,created_at&order=created_at.asc',{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
    if(!r.ok)return response({...shell,sucesso:false,erro:'diario_indisponivel'},503);
    const rows=await smallJSON(r,100000);if(!Array.isArray(rows)||rows.length>7)return response({...shell,sucesso:false,erro:'diario_invalido'},503);
    const claim=rows.find(x=>x.entry_key==='claim'),result=rows.find(x=>x.entry_key==='result');
    const latest=rows.filter(x=>/^stage-[1-5]$/.test(x.entry_key)).sort((a,b)=>b.entry_key.localeCompare(a.entry_key))[0];
    const age=claim?now()-Date.parse(claim.created_at):0;
    // Nenhum ID ou dado de produto é persistido pelo executor. O diário é restrito ao administrador.
    return response({...shell,sucesso:true,estado:result?(result.payload.sucesso===true?'concluido':'interrompido'):claim?(Number.isFinite(age)&&age>=165000?'interrompido':'em_andamento'):enabled?'pronto':'aguardando_limite',resultado:result?.payload??latest?.payload??null,reservado:!!claim});
   }
   if(!enabled)return response({...shell,sucesso:false,estado:'aguardando_limite',erro:'limite_nao_confirmado'},409);
   if(!appId||!/^\d+$/.test(appId)||!secret||typeof background!=='function')return response({...shell,sucesso:false,erro:'configuracao'},503);
   if(attempted)return response({...shell,sucesso:false,erro:'ja_reservado'},409);
   attempted=true;
   const lock=await append('claim',{limite:approvedLimit,...(offset?{offset}:{})});
   if(lock===409)return response({...shell,sucesso:false,erro:'ja_reservado'},409);
   if(lock!==201)return response({...shell,sucesso:false,erro:'trava_indisponivel'},503);
   const started=now();
   async function run(){
    let calls=0,lista=null,amostras=[];
    const snapshot=extra=>({consultas:calls,lista,amostras:[...amostras],publicou:false,...extra});
    const save=async(extra={})=>{if(await append('stage-'+calls,snapshot(extra))!==201)throw Error('diario_indisponivel');};
    const finish=async(extra)=>{const out=snapshot(extra);emit('resultado',out);try{if(await append('result',out)!==201)emit('resultado_nao_gravado',{consultas:calls});}catch{emit('resultado_nao_gravado',{consultas:calls});}};
    const provider=async query=>{
     if(calls>=MAX_CALLS||now()-started>110000)throw Error('limite_local');
     const body=JSON.stringify(query),ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
     calls++;
     const r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(8000)});
     if(!r.ok)return {http:r.status};return {payload:await smallJSON(r,offset?2000000:1000000)};
    };
    try{
     const l=await provider(buildFeedListProbe());if(l.http)return await finish({sucesso:false,erro:'http_shopee',http:l.http});
     const checked=summarizeFeedList(l.payload);if(!checked.ok)return await finish({sucesso:false,erro:checked.reason,codigos:checked.codes??[]});
     lista=checked;await save();
     const feeds=chooseFeeds(l.payload,offset);
     for(const f of feeds){
      await pause(WAIT);
      const d=safePage(l.payload,f.id,approvedLimit,offset);if(!d.ok)return await finish({sucesso:false,erro:d.reason});
      const sample=await provider(d.request);
      if(sample.http)return await finish({sucesso:false,erro:'http_shopee',http:sample.http});
      const page=summarizePage(sample.payload,approvedLimit,offset);if(!page.ok)return await finish({sucesso:false,erro:page.erro,codigos:page.codigos??[]});
      amostras.push({ordem:f.ordem,registros:f.registros,metadadosFralda:f.metadadosFralda,offset,...page});await save();
     }
     return await finish({sucesso:true,resultado:feeds.length<lista.nonemptyFeeds?'amostragem_parcial':'amostragem_concluida'});
    }catch(e){return await finish({sucesso:false,erro:e?.name==='TimeoutError'?'timeout':'falha_ou_limite_local'});}
   }
   background(run());
   return response({...shell,sucesso:true,estado:'em_andamento',reservado:true},202);
  }catch{return response({...shell,sucesso:false,erro:'falha'},502);}
 };
}

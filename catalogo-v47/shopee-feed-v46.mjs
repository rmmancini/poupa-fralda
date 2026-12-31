import {ORIGIN,BASE,PROVIDER,CORS,response,digest,smallJSON,detectShape} from './shopee-feed-edge.mjs';
import {buildFeedListProbe,buildFeedDetailProbe,summarizeFeedList,summarizeFeedDetail} from './shopee-feed-probe.mjs';

export const RUN_KEY='v46-2026-12-31';
const LOCK_TABLE='poupa_shopee_feed_teste_v46_once';
const MAX_CALLS=5, WAIT=15000;
const normalized=s=>typeof s==='string'?s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase():'';
const diaper=s=>/\b(fraldas?|diapers?|nappies)\b/.test(normalized(s));
const brands=[['Pampers',/\bpampers\b/],['Huggies',/\bhuggies\b/],['Babysec',/\bbaby\s*sec\b/],['MamyPoko',/\bmamy\s*poko\b/],['Turma da Mônica',/\bturma da monica\b/],['Pom Pom',/\bpom\s*pom\b/],['Personal',/\bpersonal\b/],['Cremer',/\bcremer\b/]];
const safeHttps=x=>typeof x==='string'&&x.length<=2048&&(()=>{try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}})();
const numericPrice=x=>(typeof x==='number'||typeof x==='string'&&/^\d+(?:\.\d{1,4})?$/.test(x))&&Number.isFinite(Number(x))&&Number(x)>0;
export function inspectSample(raw){
 const shape=detectShape(raw), result={...shape,fraldaNoNome:false,fraldaNaCategoria:false,marcas:[],precoNumerico:false,fotoHttps:false,linkHttps:false,linkOfertaHttps:false,precoVendaNumerico:false,vendaAbaixoPreco:false};
 if(shape.format!=='json_objeto')return result;
 const values=new Map(Object.entries(JSON.parse(raw)).map(([k,v])=>[normalized(k).replace(/[_-]/g,''),v]));
 const fields=keys=>keys.map(k=>values.get(k));
 const names=fields(['productname','itemname','name','title']).filter(x=>typeof x==='string');
 const categories=fields(['category','categoryname','productcategory','productcategoryname','itemcategory','itemcategoryname']).filter(x=>typeof x==='string');
 result.fraldaNoNome=names.some(diaper);
 result.fraldaNaCategoria=categories.some(diaper);
 // Marcas apenas se nome/categoria indicar fraldas; não confirma fralda infantil.
 if(result.fraldaNoNome||result.fraldaNaCategoria)result.marcas=brands.filter(([,re])=>names.some(x=>re.test(normalized(x)))).map(([name])=>name);
 result.precoNumerico=fields(['price','pricemin','pricemax','saleprice']).some(numericPrice);
 result.precoVendaNumerico=numericPrice(values.get('saleprice'));
 result.vendaAbaixoPreco=result.precoVendaNumerico&&numericPrice(values.get('price'))&&Number(values.get('saleprice'))<Number(values.get('price'));
 result.fotoHttps=fields(['imageurl','image','imageurls','imagepath','imagelink']).some(x=>Array.isArray(x)?x.some(safeHttps):safeHttps(x));
 result.linkHttps=fields(['offerlink','productlink','affiliatelink','url']).some(safeHttps);
 result.linkOfertaHttps=fields(['offerlink','affiliatelink']).some(safeHttps);
 return result;
}
export function chooseFeeds(payload,offset=0){
 return payload.data.listItemFeeds.feeds.map((f,i)=>({id:f.datafeedId,ordem:i+1,registros:String(f.totalCount),metadadosFralda:diaper(f.datafeedName+' '+f.description)}))
 .filter(f=>BigInt(f.registros)>BigInt(offset)).sort((a,b)=>Number(b.metadadosFralda)-Number(a.metadadosFralda)||a.ordem-b.ordem).slice(0,MAX_CALLS-1);
}
export function createV46Handler({env,net=fetch,now=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms)),log=console.log}={}){
 let attempted=false;
 return async req=>{
  if(req.headers.get('origin')!==ORIGIN)return response({sucesso:false,erro:'origem'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
  if(req.method!=='POST')return response({sucesso:false,erro:'metodo'},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return response({sucesso:false,erro:'sessao'},401);
  let arg;try{arg=await smallJSON(req,128);}catch{return response({sucesso:false,erro:'requisicao'},400);}
  if(!arg||typeof arg!=='object'||Array.isArray(arg)||Object.keys(arg).length!==1||arg.diagnostico!=='catalogos-v46')return response({sucesso:false,erro:'requisicao'},400);
  const base=env.get('SUPABASE_URL'),key=env.get('SUPABASE_ANON_KEY'),appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
  if(base!==BASE||!key||!appId||!/^\d+$/.test(appId)||!secret)return response({sucesso:false,erro:'configuracao'},503);
  const headers={authorization:auth,apikey:key,'Content-Type':'application/json'};
  let calls=0,stage='autenticacao',lista=null,amostras=[],ordemInterrompida=null,claimed=false;
  const finish=(extra,status=200)=>{
   const result={ambiente:'teste',versao:'4.6-diagnostico',consultas:calls,travaConsumida:claimed,salvou:false,publicou:false,lista,amostras,ordemInterrompida,...extra};
   log(JSON.stringify({event:'shopee-feed-v46',stage,...result}));return response(result,status);
  };
  const provider=async query=>{
   if(calls>=MAX_CALLS)throw Error('local_budget');
   const body=JSON.stringify(query),ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
   calls++;
   const r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(10000)});
   if(!r.ok)return {http:r.status};return {payload:await smallJSON(r)};
  };
  try{
   const u=await net(base+'/auth/v1/user',{headers,redirect:'error',signal:AbortSignal.timeout(7000)});
   if(!u.ok||!(await smallJSON(u,200000)).id)return response({sucesso:false,erro:'sessao'},401);
   stage='administrador';const admin=await net(base+'/rest/v1/rpc/crm_is_admin',{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(7000)});
   if(!admin.ok||await smallJSON(admin,1000)!==true)return response({sucesso:false,erro:'administrador'},403);
   if(attempted)return finish({sucesso:false,erro:'limite_diagnostico'},429);
   attempted=true;stage='trava';
   // PK única e RLS de INSERT; nenhuma repetição global, mesmo com falha parcial ou outro isolate.
   const lock=await net(base+'/rest/v1/'+LOCK_TABLE,{method:'POST',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify({run_key:RUN_KEY}),redirect:'error',signal:AbortSignal.timeout(7000)});
   if(lock.status===409)return finish({sucesso:false,erro:'limite_diagnostico'},429);
   if(lock.status!==201)return finish({sucesso:false,erro:'trava_indisponivel'},503);
   claimed=true;stage='lista';
   const list=await provider(buildFeedListProbe());
   if(list.http)return finish({sucesso:false,erro:'http_shopee',http:list.http},502);
   const checked=summarizeFeedList(list.payload);
   if(!checked.ok)return finish({sucesso:false,erro:checked.reason,codigos:checked.codes??[]},502);
   lista=checked;const selected=chooseFeeds(list.payload);
   for(const f of selected){
    stage='detalhe';ordemInterrompida=f.ordem;
    const d=buildFeedDetailProbe(list.payload,f.id);
    if(!d.ok)return finish({sucesso:false,erro:d.reason},502);
    await pause(WAIT);
    const sample=await provider(d.request);
    if(sample.http)return finish({sucesso:false,erro:'http_shopee',http:sample.http},502);
    const summary=summarizeFeedDetail(sample.payload);
    if(!summary.ok)return finish({sucesso:false,erro:summary.reason,codigos:summary.codes??[]},502);
    const shape=inspectSample(sample.payload.data.getItemFeedData.rows[0]?.columns);
    amostras.push({ordem:f.ordem,registros:f.registros,metadadosFralda:f.metadadosFralda,linhas:summary.rowCount,...shape});
    ordemInterrompida=null;
   }
   stage='concluido';
   return finish({sucesso:true,resultado:!selected.length?'sem_catalogos':selected.length<lista.nonemptyFeeds?'amostragem_parcial':'amostragem_concluida'});
  }catch(e){return finish({sucesso:false,erro:e?.name==='TimeoutError'?'timeout':'falha'},502);}
 };
}

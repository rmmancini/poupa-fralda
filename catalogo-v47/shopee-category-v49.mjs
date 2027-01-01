import {ORIGIN,BASE,PROVIDER,CORS,response,digest,smallJSON} from './shopee-feed-edge.mjs';
import {classify,photoURL} from './shopee-category-classificar.mjs';

export const CATEGORY=101003, LIMIT=20, COOLDOWN=15000;
const TABLE='poupa_shopee_category_teste_v49_journal';
const shell={ambiente:'teste',versao:'4.9',categoria:CATEGORY,limite:LIMIT,publicou:false};
const reply=(o,status=200)=>response({...shell,...o},status);
const codes=p=>Array.isArray(p?.errors)?[...new Set(p.errors.slice(0,3).map(e=>String(e?.extensions?.code??e?.code??'')).filter(x=>/^\d{1,8}$/.test(x)))]:[];
export function buildQuery(page){
 if(page!==1&&page!==2)throw Error('pagina_invalida');
 return {query:`{ productOfferV2(productCatId:${CATEGORY},page:${page},limit:${LIMIT}) { nodes { productName priceMin priceMax offerLink imageUrl } pageInfo { page limit hasNextPage } } }`};
}
export function classifyPage(payload,page){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return {sucesso:false,erro:'formato_invalido'};
 if('errors' in payload&&(!Array.isArray(payload.errors)||payload.errors.length))return {sucesso:false,erro:'provider_graphql',codigos:codes(payload)};
 const data=payload.data?.productOfferV2,info=data?.pageInfo,nodes=data?.nodes;
 if(!Array.isArray(nodes)||nodes.length>LIMIT||info?.page!==page||info.limit!==LIMIT||typeof info.hasNextPage!=='boolean'||(nodes.length===0&&info.hasNextPage))return {sucesso:false,erro:'paginacao_invalida'};
 const ofertas=[],descartes={},seen=new Set();
 for(const node of nodes){
  const c=classify(node);
  if(!c.oferta){const reason=c.motivo??'produto_nao_confirmado';descartes[reason]=(descartes[reason]??0)+1;continue;}
  const o=c.oferta;
  if(o.link_afiliado.length>1500){descartes.link_nao_validado=(descartes.link_nao_validado??0)+1;continue;}
  const k=JSON.stringify([o.link_afiliado,o.marca,o.tamanho,o.quantidade,o.preco_centavos]);
  if(seen.has(k)){descartes.duplicada=(descartes.duplicada??0)+1;continue;}
  seen.add(k);ofertas.push({...o,imagem_url:photoURL(node.imageUrl)});
 }
 return {sucesso:true,consultadas:nodes.length,aceitas:ofertas.length,com_foto:ofertas.filter(o=>o.imagem_url).length,marcas:[...new Set(ofertas.map(o=>o.marca))],descartes,tem_proxima:info.hasNextPage,ofertas};
}
export function journalState(rows,now){
 if(!Array.isArray(rows)||rows.length>4)return null;
 const keys=['claim-1','result-1','claim-2','result-2'];
 if(rows.some(r=>!keys.includes(r?.entry_key)||!Number.isFinite(Date.parse(r.created_at)))||new Set(rows.map(r=>r.entry_key)).size!==rows.length)return null;
 const by=new Map(rows.map(r=>[r.entry_key,r])),c1=by.get('claim-1'),c2=by.get('claim-2'),r1=by.get('result-1'),r2=by.get('result-2');
 if((r1&&!c1)||(c2&&(!r1||r1.payload?.sucesso!==true||r1.payload?.tem_proxima!==true))||(r2&&!c2))return null;
 const results=[r1,r2].filter(Boolean).map(r=>r.payload);
 const pending=(c2&&!r2)?c2:(c1&&!r1)?c1:null;
 const base={reservadas:Number(!!c1)+Number(!!c2),resultados:results,proxima:0,aguarde_ms:0};
 if(pending)return {...base,estado:now-Date.parse(pending.created_at)<60000?'em_andamento':'interrompido'};
 if(r2)return {...base,estado:r2.payload?.sucesso===true?'concluido':'interrompido'};
 if(r1){
  if(r1.payload?.sucesso!==true)return {...base,estado:'interrompido'};
  if(r1.payload.tem_proxima!==true)return {...base,estado:'concluido'};
  const remaining=Math.max(0,COOLDOWN-(now-Date.parse(r1.created_at)));
  return {...base,estado:remaining?'aguardando':'pronto',proxima:remaining?0:2,aguarde_ms:remaining};
 }
 return {...base,estado:'pronto',proxima:1};
}
export function createCategoryHandler({env,net=fetch,now=Date.now,log=console.log}={}){
 return async req=>{
  if(req.headers.get('origin')!==ORIGIN)return reply({sucesso:false,erro:'origem'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
  if(req.method!=='POST')return reply({sucesso:false,erro:'metodo'},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return reply({sucesso:false,erro:'sessao'},401);
  let args;try{args=await smallJSON(req,128);}catch{return reply({sucesso:false,erro:'requisicao'},400);}
  const status=args?.acao==='status'&&Object.keys(args).length===1;
  const query=args?.acao==='consultar'&&Object.keys(args).length===2&&(args.pagina===1||args.pagina===2);
  if(!status&&!query)return reply({sucesso:false,erro:'requisicao'},400);
  const base=env.get('SUPABASE_URL'),key=env.get('SUPABASE_ANON_KEY');
  if(base!==BASE||!key)return reply({sucesso:false,erro:'configuracao'},503);
  const headers={authorization:auth,apikey:key,'Content-Type':'application/json'};
  const uri=base+'/rest/v1/'+TABLE;
  const append=async(entry_key,payload)=> (await net(uri,{method:'POST',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify({entry_key,payload}),redirect:'error',signal:AbortSignal.timeout(4000)})).status;
  try{
   const u=await net(base+'/auth/v1/user',{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!u.ok||!(await smallJSON(u,200000)).id)return reply({sucesso:false,erro:'sessao'},401);
   const a=await net(base+'/rest/v1/rpc/crm_is_admin',{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!a.ok||await smallJSON(a,1000)!==true)return reply({sucesso:false,erro:'administrador'},403);
   const j=await net(uri+'?select=entry_key,payload,created_at&order=created_at.asc',{headers,redirect:'error',signal:AbortSignal.timeout(4000)});
   if(!j.ok)return reply({sucesso:false,erro:'diario_indisponivel'},503);
   const state=journalState(await smallJSON(j,20000),now());
   if(!state)return reply({sucesso:false,erro:'diario_invalido'},503);
   if(status)return reply({sucesso:true,...state});
   if(state.proxima!==args.pagina)return reply({sucesso:false,erro:'pagina_nao_liberada',...state},409);
   const appId=env.get('SHOPEE_APP_ID')?.trim(),secret=env.get('SHOPEE_APP_SECRET')?.trim();
   if(!appId||!/^\d+$/.test(appId)||!secret)return reply({sucesso:false,erro:'configuracao'},503);
   const page=args.pagina,body=JSON.stringify(buildQuery(page)),ts=String(Math.floor(now()/1000)),signature=await digest(appId+ts+body+secret);
   const lock=await append('claim-'+page,{pagina:page,categoria:CATEGORY});
   if(lock!==201)return reply({sucesso:false,erro:lock===409?'ja_reservado':'trava_indisponivel'},lock===409?409:503);
   let result;
   try{
    const r=await net(PROVIDER,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'SHA256 Credential='+appId+', Timestamp='+ts+', Signature='+signature},body,redirect:'error',signal:AbortSignal.timeout(12000)});
    result=r.ok?classifyPage(await smallJSON(r,500000),page):{sucesso:false,erro:'http_shopee',http:r.status};
   }catch(e){result={sucesso:false,erro:e?.name==='TimeoutError'?'timeout':'falha_shopee'};}
   const {ofertas,...summary}=result;
   const final={...summary,pagina:page,categoria:CATEGORY,consultas:1,consultado_em:new Date(now()).toISOString()};
   log(JSON.stringify({event:'shopee-category-v49',...final}));
   if(await append('result-'+page,final)!==201)return reply({sucesso:false,erro:'resultado_nao_gravado'},503);
   // O diário retém apenas estatísticas; ofertas validadas são devolvidas à sessão, não persistidas no servidor.
   return reply({...final,...(result.sucesso?{ofertas}:{}),cache:false},result.sucesso?200:502);
  }catch{return reply({sucesso:false,erro:'falha'},502);}
 };
}


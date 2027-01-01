import {ORIGIN,BASE,CORS,response,smallJSON} from './shopee-feed-edge.mjs';
import {SEEDS,PILOT} from './shopee-product-v57-seeds.mjs';
import {photoURL,classify} from './shopee-category-classificar.mjs';
const TABLE='poupa_shopee_product_teste_v57_journal';
const price=x=>Number.isInteger(x)&&x>0&&x<=999999999;
const validLink=v=>typeof v==='string'&&/^https:\/\/(?:s\.shopee\.com\.br|shope\.ee)\/[A-Za-z0-9_-]{1,128}\/?$/.test(v)?v:null;
export function readPilot(rows){
 if(!Array.isArray(rows)||rows.length>16||new Set(rows.map(r=>r?.entry_key)).size!==rows.length||rows.some(r=>!r||! /^(claim|result)_p[1-8]$/.test(r.entry_key)))throw Error('diario');
 const candidates=SEEDS.map(c=>{
  const claim=rows.find(r=>r.entry_key==='claim_'+c.key)?.payload,r=rows.find(r=>r.entry_key==='result_'+c.key)?.payload;
  if(r&&!claim)throw Error('diario');
  const state={key:c.key,lote:c.lote,marca:c.marca,tamanho:c.tamanho,quantidade:c.quantidade,nome:c.nome,product_url:c.product_url,estado:claim?'reservado':'pendente',publicavel:false,resultado:null};
  if(!claim)return state;
  if(claim.shop_id!==c.shop_id||claim.item_id!==c.item_id||claim.method!=='productOfferV2')throw Error('diario');
  if(!r)return state;
  if(r.produto!==c.key||r.marca!==c.marca||r.consultas!==1||r.publicou!==false||!Number.isFinite(Date.parse(r.consultado_em)))throw Error('diario');
  if(r.ok!==true)return {...state,estado:'falha_api',codigos:Array.isArray(r.codes)?r.codes.filter(x=>typeof x==='string'&&/^\d{1,8}$/.test(x)).slice(0,5):[]};
  if(r.estado!=='produto_retornado')return {...state,estado:'sem_correspondencia'};
  if(r.publicavel!==false||r.product_url!==c.product_url||r.shop_id!==c.shop_id||r.item_id!==c.item_id||r.correspondencias!==1||r.retornados!==1||r.moeda_confirmada!==false)return {...state,estado:'revisao_necessaria'};
  // Reinterpret only case of RN immediately preceding an explicit unit count.
  // Original immutable result is unchanged; other variant mismatches stay blocked.
  const name=typeof r.nome==='string'?r.nome:'';
  const normalized=c.tamanho==='RN'?name.replace(/\b(?:Rn|rn|rN)(?=\s+\d{1,4}\s+[Uu]nidades?\b)/g,'RN'):name;
  const parsed=classify({productName:normalized,priceMin:'1',priceMax:'1',offerLink:'https://s.shopee.com.br/fixture'}).oferta;
  const compatible=(r.variante_compativel===true||normalized!==name)&&parsed?.marca===c.marca&&parsed.tamanho===c.tamanho&&parsed.quantidade===c.quantidade;
  if(!compatible||!price(r.preco_min_centavos)||r.preco_min_centavos!==r.preco_max_centavos)return {...state,estado:'revisao_necessaria'};
  return {...state,nome:r.nome,estado:'retornado',resultado:{preco_centavos:r.preco_min_centavos,moeda_confirmada:false,imagem_url:photoURL(r.imagem_url),link_afiliado:validLink(r.link_afiliado),consultado_em:r.consultado_em,publicavel:false}};
 });
 const reservadas=rows.filter(r=>r.entry_key.startsWith('claim_')).length,concluidas=rows.filter(r=>r.entry_key.startsWith('result_')).length;
 return {total:candidates.length,reservadas,concluidas,retornados:candidates.filter(c=>c.estado==='retornado').length,candidatos:candidates};
}
export function createHandler({env,net=fetch}={}){
 return async req=>{
  if(req.headers.get('origin')!==ORIGIN)return response({sucesso:false,erro:'origem'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
  if(req.method!=='POST')return response({sucesso:false,erro:'metodo'},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return response({sucesso:false,erro:'sessao'},401);
  let arg;try{arg=await smallJSON(req,128);}catch{return response({sucesso:false,erro:'requisicao'},400);}
  if(arg?.acao!=='status'||Object.keys(arg).length!==1)return response({sucesso:false,erro:'requisicao'},400);
  const base=env.get('SUPABASE_URL'),key=env.get('SUPABASE_ANON_KEY'),service=env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(base!==BASE||!key||!service)return response({sucesso:false,erro:'configuracao'},503);
  const headers={authorization:auth,apikey:key,'Content-Type':'application/json'},priv={authorization:'Bearer '+service,apikey:service};
  const safe=(url,opts={})=>net(url,{...opts,redirect:'error',signal:AbortSignal.timeout(8000)});
  try{
   const u=await safe(base+'/auth/v1/user',{headers});if(!u.ok||! /^[a-f0-9-]{36}$/i.test((await smallJSON(u,200000)).id??''))return response({sucesso:false,erro:'sessao'},401);
   const a=await safe(base+'/rest/v1/rpc/crm_is_admin',{method:'POST',headers,body:'{}'});if(!a.ok||await smallJSON(a,1000)!==true)return response({sucesso:false,erro:'administrador'},403);
   const res=await safe(base+'/rest/v1/'+TABLE+'?select=entry_key,payload,created_at&limit=17',{headers:priv});
   if(!res.ok)return response({sucesso:false,erro:'diario'},503);
   const batch=readPilot(await smallJSON(res,200000));
   return response({sucesso:true,ambiente:'teste',versao:'5.7',publicou:false,chamadasNovas:0,...batch});
  }catch{return response({sucesso:false,erro:'falha'},502);}
 };
}
if(typeof Deno!=='undefined')Deno.serve(createHandler({env:Deno.env}));

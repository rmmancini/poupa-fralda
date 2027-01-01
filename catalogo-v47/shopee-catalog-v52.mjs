// V5.2: planejamento FULL, catálogo persistente privado e revisão de candidatos.
// Este módulo não acessa rede, credenciais ou banco.
import {summarizeFeedList,buildFeedListProbe} from './shopee-feed-probe.mjs';
import {inspectCandidate} from './shopee-catalog-v50.mjs';
import {prepareBatch} from './shopee-catalog-v51.mjs';
import {buildShortLinkRequest} from './shopee-short-link-v50.mjs';
export const PLAN52=Object.freeze({calls:5,limit:500,offsetGeral:620,interval:15000,maxCandidates:300});
const fail=(reason,codes=[])=>({ok:false,reason,codes,publicationAllowed:false});
const count=x=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0?BigInt(x):typeof x==='string'&&/^(0|[1-9]\d{0,18})$/.test(x)&&BigInt(x)<=9223372036854775807n?BigInt(x):null;
const norm=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function planFullFeeds(payload){
 const summary=summarizeFeedList(payload);if(!summary.ok)return fail(summary.reason,summary.codes);
 const all=payload.data.listItemFeeds.feeds;
 const eligible=all.filter(f=>f.feedMode==='FULL'&&count(f.totalCount)>0n).map(f=>{
  const meta=norm(f.datafeedName+' '+f.description);
  const targeted=/\b(fraldas?|diapers?|nappies|pampers|huggies|babysec|mamypoko|pom pom|personal baby|cremer)\b/.test(meta)&&!/(adult|geriatr|pet|lencos)/.test(meta);
  // Generalistas grandes avançam após a amostra V5.1; snapshots podem mudar.
  return {id:f.datafeedId,total:count(f.totalCount),targeted,offset:targeted||count(f.totalCount)<=BigInt(PLAN52.offsetGeral)?0:PLAN52.offsetGeral};
 }).sort((a,b)=>Number(b.targeted)-Number(a.targeted));
 const requests=[];
 // Uma página de cada FULL priorizado; páginas seguintes apenas se houver espaço.
 for(let round=0;round<4&&requests.length<4;round++)for(const f of eligible){
  const offset=f.offset+round*PLAN52.limit;
  if(BigInt(offset)>=f.total||requests.length>=4)continue;
  requests.push({query:'query FeedBatch($id: String!, $offset: Int, $limit: Int) { getItemFeedData(datafeedId: $id, offset: $offset, limit: $limit) { rows { columns updateType } pageInfo { offset limit totalCount hasMore } } }',variables:{id:f.id,offset,limit:PLAN52.limit}});
 }
 return {ok:true,fullFeeds:eligible.length,totalFeeds:all.length,targetedFeeds:eligible.filter(f=>f.targeted).length,requests,publicationAllowed:false};
}
export function validateFullPage(payload,request){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return fail('resposta_invalida');
 if('errors' in payload&&(!Array.isArray(payload.errors)||payload.errors.length))return fail('provider_graphql',Array.isArray(payload.errors)?[...new Set(payload.errors.slice(0,3).map(e=>String(e?.extensions?.code??e?.code??'')).filter(x=>/^\d{1,8}$/.test(x)))]:[]);
 const offset=request?.variables?.offset,limit=request?.variables?.limit;
 if(!Number.isSafeInteger(offset)||offset<0||limit!==PLAN52.limit)return fail('paginacao_invalida');
 const d=payload.data?.getItemFeedData,p=d?.pageInfo,total=count(p?.totalCount);
 if(!Array.isArray(d?.rows)||total===null||total<BigInt(offset)||count(p.offset)!==BigInt(offset)||count(p.limit)!==BigInt(limit)||typeof p.hasMore!=='boolean')return fail('paginacao_invalida');
 const remaining=total-BigInt(offset);
 if(d.rows.length!==Number(remaining<BigInt(limit)?remaining:BigInt(limit))||p.hasMore!==(remaining>BigInt(d.rows.length)))return fail('paginacao_invalida');
 // Um feed anunciado como FULL mas contendo deltas não é importado.
 for(const row of d.rows)if(!row||!Object.hasOwn(row,'columns')||row.updateType!==null||(row.columns!==null&&(typeof row.columns!=='string'||row.columns.length>24000)))return fail('full_inconsistente');
 return {ok:true,rows:d.rows};
}
export async function runFullBatch({approved=false,claim,provider,pause,record}={}){
 if(approved!==true)return fail('aguardando_autorizacao');
 if(await claim()!==true)return fail('ja_reservado');
 let calls=0,plan,pages=[];
 const send=async request=>{if(calls>=PLAN52.calls)throw Error('limite');calls++;await record('stage-'+calls,{calls,reserved:true});return provider(request);};
 const finish=async result=>{const out={...result,calls,publicationAllowed:false};await record('result',out);return out;};
 try{
  plan=planFullFeeds(await send(buildFeedListProbe()));if(!plan.ok)return finish(plan);
  if(!plan.requests.length)return finish(fail('sem_full_elegivel'));
  for(const req of plan.requests){await pause(PLAN52.interval);const result=validateFullPage(await send(req),req);if(!result.ok)return finish(result);pages.push(result.rows);}
  const prepared=prepareBatch(pages);return finish({...prepared,fullFeeds:plan.fullFeeds,targetedFeeds:plan.targetedFeeds});
 }catch{return finish(fail('interrompido_sem_repeticao'));}
}
const ident=x=>typeof x==='string'&&/^[1-9]\d{0,19}$/.test(x);
const intPrice=x=>Number.isSafeInteger(x)&&x>0&&x<=999999999;
export function validateStored(c){
 if(!c||c.publicavel!==false||c.estado!=='aguardando_validacao'||!ident(c.shop_id)||!ident(c.item_id)||c.product_url!=='https://shopee.com.br/product/'+c.shop_id+'/'+c.item_id||!intPrice(c.preco_catalogo_centavos)||!intPrice(c.preco_venda_centavos)||![null,'BRL'].includes(c.moeda_declarada))return null;
 const parsed=inspectCandidate({columns:JSON.stringify({title:c.nome,itemId:c.item_id,price:(c.preco_catalogo_centavos/100).toFixed(2),salePrice:(c.preco_venda_centavos/100).toFixed(2),imageLink:c.imagem_url,productLink:c.product_url,...(c.moeda_declarada?{currency:'BRL'}:{})}),updateType:null});
 if(!parsed.ok||parsed.candidate.marca!==c.marca||parsed.candidate.tamanho!==c.tamanho||parsed.candidate.quantidade!==c.quantidade)return null;
 return {...parsed.candidate,moeda_declarada:c.moeda_declarada};
}
export function readSnapshots(rows){
 if(!Array.isArray(rows)||rows.length>8)return fail('snapshot_invalido');
 const accepted=new Map();let ignored=0,last=null;
 const sorted=[...rows].sort((a,b)=>(Date.parse(a?.source_observed_at)||0)-(Date.parse(b?.source_observed_at)||0));
 for(const r of sorted){
  const p=r?.payload,when=r?.source_observed_at;
  if(!Number.isFinite(Date.parse(when))||p?.ok!==true||p.publicationAllowed!==false||!Array.isArray(p.candidates)||p.candidates.length>PLAN52.maxCandidates||!Number.isSafeInteger(p.totalCandidates)||p.totalCandidates<p.candidates.length||p.totalCandidates>2000||p.totalCandidates-p.candidates.length!==(p.truncated??0)){ignored++;continue;}
  const candidates=p.candidates.map(validateStored),ids=new Set(candidates.filter(Boolean).map(c=>c.shop_id+':'+c.item_id));
  if(candidates.some(c=>!c)||ids.size!==candidates.length){ignored++;continue;}
  // Amostras parciais não autorizam excluir um candidato anterior.
  if(new Set([...accepted.keys(),...ids]).size>PLAN52.maxCandidates){ignored++;continue;}
  for(const c of candidates)accepted.set(c.shop_id+':'+c.item_id,{...c,consultado_em:when});
  if(candidates.length)last=when;
 }
 return {ok:true,ignored,last,candidates:[...accepted.values()].sort((a,b)=>a.marca.localeCompare(b.marca)||a.nome.localeCompare(b.nome)),publicationAllowed:false};
}
export function adminCandidate(c){
 return {nome:c.nome,marca:c.marca,tamanho:c.tamanho,quantidade:c.quantidade,consultado_em:c.consultado_em,imagem_url:c.imagem_url,product_url:c.product_url,valor_feed:(c.preco_venda_centavos/100).toFixed(2),moeda_declarada:c.moeda_declarada,preco_validado:false,link_validado:false,publicavel:false};
}
// Apenas prepara a mutation conhecida, nunca a executa. Depende de nova autorização.
export function planShortLink(c,approved=false){return approved===true&&validateStored(c)?buildShortLinkRequest(c):fail('aguardando_autorizacao_ou_candidato_invalido');}

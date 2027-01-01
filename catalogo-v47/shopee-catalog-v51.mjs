// V5.1: importação em lote, somente candidatos não publicáveis.
import {inspectCandidate} from './shopee-catalog-v50.mjs';
import {buildFeedListProbe,buildFeedDetailProbe,summarizeFeedList} from './shopee-feed-probe.mjs';
import {chooseFeeds} from './shopee-feed-v46.mjs';
export const PLAN=Object.freeze({calls:5,limit:500,offset:120,interval:15000,maxCandidates:150});
const fail=(reason,codes=[])=>({ok:false,reason,codes,publicationAllowed:false});
const count=x=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0?BigInt(x):typeof x==='string'&&/^(0|[1-9]\d{0,18})$/.test(x)&&BigInt(x)<=9223372036854775807n?BigInt(x):null;
export function feedPlan(payload){
 const summary=summarizeFeedList(payload);if(!summary.ok)return fail(summary.reason,summary.codes);
 const selected=chooseFeeds(payload,PLAN.offset);
 return {ok:true,feedCount:summary.feedCount,requests:selected.map(f=>{
  if(!buildFeedDetailProbe(payload,f.id).ok)throw Error('feed');
  return {query:'query FeedBatch($id: String!, $offset: Int, $limit: Int) { getItemFeedData(datafeedId: $id, offset: $offset, limit: $limit) { rows { columns updateType } pageInfo { offset limit totalCount hasMore } } }',variables:{id:f.id,offset:PLAN.offset,limit:PLAN.limit}};
 })};
}
export function validatePage(payload){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return fail('resposta_invalida');
 if('errors' in payload&&(!Array.isArray(payload.errors)||payload.errors.length))return fail('provider_graphql',Array.isArray(payload.errors)?[...new Set(payload.errors.slice(0,3).map(e=>String(e?.extensions?.code??e?.code??'')).filter(x=>/^\d{1,8}$/.test(x)))]:[]);
 const d=payload.data?.getItemFeedData,p=d?.pageInfo,total=count(p?.totalCount),offset=BigInt(PLAN.offset),limit=BigInt(PLAN.limit);
 if(!Array.isArray(d?.rows)||total===null||total<offset||count(p.offset)!==offset||count(p.limit)!==limit||typeof p.hasMore!=='boolean')return fail('paginacao_invalida');
 const remaining=total-offset;
 if(d.rows.length!==Number(remaining<limit?remaining:limit)||p.hasMore!==(remaining>BigInt(d.rows.length)))return fail('paginacao_invalida');
 for(const r of d.rows)if(!r||!Object.hasOwn(r,'columns')||!Object.hasOwn(r,'updateType')||(r.columns!==null&&(typeof r.columns!=='string'||r.columns.length>24000))||(r.updateType!==null&&typeof r.updateType!=='string'))return fail('linha_invalida');
 return {ok:true,rows:d.rows};
}
export function prepareBatch(pages){
 if(!Array.isArray(pages)||pages.length>4||pages.some(p=>!Array.isArray(p)||p.length>PLAN.limit))return fail('limite_local');
 const found=new Map(),conflicts=new Set(),discarded={};let scanned=0;
 const reject=k=>discarded[k]=(discarded[k]??0)+1;
 for(const rows of pages)for(const row of rows){
  scanned++;
  // Sem contrato confirmado de updateType, registros não nulos não são candidatos.
  if(row?.updateType!==null){reject('tipo_atualizacao_nao_confirmado');continue;}
  const x=inspectCandidate(row);if(!x.ok){reject(x.reason);continue;}
  const obj=JSON.parse(row.columns);
  const currency=Object.entries(obj).find(([k])=>k.toLowerCase().replace(/[_-]/g,'')==='currency')?.[1];
  const c={...x.candidate,moeda_declarada:currency==='BRL'?'BRL':null,valor_unitario_provisorio:currency==='BRL'?x.candidate.preco_venda_centavos/100/x.candidate.quantidade:null},key=c.shop_id+':'+c.item_id,prev=found.get(key);
  if(conflicts.has(key)){reject('conflito_anuncio');continue;}
  if(prev){
   if(JSON.stringify(prev)===JSON.stringify(c)){reject('duplicada');continue;}
   found.delete(key);conflicts.add(key);reject('conflito_anuncio');reject('conflito_anuncio');continue;
  }
  found.set(key,c);
 }
 const all=[...found.values()].sort((a,b)=>a.marca.localeCompare(b.marca)||a.shop_id.localeCompare(b.shop_id)||a.item_id.localeCompare(b.item_id));
 return {ok:true,scanned,discarded,totalCandidates:all.length,truncated:Math.max(0,all.length-PLAN.maxCandidates),candidates:all.slice(0,PLAN.maxCandidates),publicationAllowed:false};
}
// Dependências injetadas: nenhuma chamada se não houver nova autorização,
// reserva global antes de qualquer rede, sem retries, falha fecha todo o lote.
export async function runBatch({approved=false,claim,provider,pause,record}){
 if(approved!==true)return fail('aguardando_autorizacao');
 if(await claim()!==true)return fail('ja_reservado');
 let calls=0,pages=[];
 const send=async request=>{
  if(calls>=PLAN.calls)throw Error('limite_local');
  calls++;await record('stage-'+calls,{calls,reserved:true});return provider(request);
 };
 const finish=async result=>{const out={...result,calls,publicationAllowed:false};await record('result',out);return out;};
 try{
  const plan=feedPlan(await send(buildFeedListProbe()));if(!plan.ok)return await finish(plan);
  for(const request of plan.requests){await pause(PLAN.interval);const result=validatePage(await send(request));if(!result.ok)return await finish(result);pages.push(result.rows);}
  return await finish(prepareBatch(pages));
 }catch{return await finish(fail('interrompido_sem_repeticao'));}
}

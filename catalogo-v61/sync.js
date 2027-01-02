/* V6.1 — optimistic compare-and-swap; preserve latest reviewed price. */
function createV61Sync(model,adapter){
 const MAX_BYTES=1900000;
 function merge(base,delta){
  let rows=model.restore(base);
  for(const r of model.restore(delta)){
   const old=rows.find(x=>x.key===r.key);
   // Do not replace a central candidate with another stale import or overwrite a tie.
   if(old&&(r.status!=='conferido'||old.status==='conferido'&&Date.parse(old.observado_em)>=Date.parse(r.observado_em)))continue;
   rows=model.merge(rows,r);
  }
  if(new TextEncoder().encode(JSON.stringify(rows)).length>MAX_BYTES)throw Error('Catálogo de teste excede o limite de armazenamento.');
  return rows;
 }
 async function read(uid){
  const v=await adapter.read(uid);
  if(!v)return {revision:0,records:[],updated_at:null};
  if(!Number.isSafeInteger(v.revision)||v.revision<1)throw Error('Revisão do catálogo inválida.');
  return {revision:v.revision,records:model.restore(v.records),updated_at:v.updated_at};
 }
 async function save(uid,delta,active=()=>true){
  for(let attempt=0;attempt<3;attempt++){
   if(!active())throw Error('Sessão encerrada.');
   const current=await read(uid);
   if(!active())throw Error('Sessão encerrada.');
   const records=merge(current.records,delta);
   if(JSON.stringify(records)===JSON.stringify(current.records))return current;
   const result=await adapter.cas(uid,current.revision,records);
   if(!active())throw Error('Sessão encerrada.');
   if(result)return {revision:result.revision,records:model.restore(result.records),updated_at:result.updated_at};
  }
  throw Error('Catálogo atualizado em outro aparelho. Tente novamente; nenhuma versão foi sobrescrita.');
 }
 return {read,save,merge};
}
if(typeof module!=='undefined')module.exports=createV61Sync;

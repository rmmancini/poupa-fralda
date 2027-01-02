/* V6.1 browser integration — same account, test-only, central catalog. */
const v60Model=createV60Model();
const v61Feed=createV61Feed(v60Model);
let v60Rows=[],v60Uid=null,v60Selected=null,v61Busy=false;
const v61Table="poupa_catalogo_teste_v61";
const v61Sync=createV61Sync(v60Model,{
 async read(uid){
  const r=await sb.from(v61Table).select("revision,records,updated_at").eq("owner_id",uid).maybeSingle();
  if(r.error)throw Error("Servidor do catálogo indisponível.");return r.data;
 },
 async cas(uid,revision,records){
  const q=revision===0?sb.from(v61Table).insert({owner_id:uid,revision:1,records}):sb.from(v61Table).update({revision:revision+1,records}).eq("owner_id",uid).eq("revision",revision);
  const r=await q.select("revision,records,updated_at").maybeSingle();
  if(r.error){if(["23505","40001"].includes(r.error.code))return null;throw Error("Gravação não confirmada pelo servidor.");}
  return r.data;
 }
});
function v61SetBusy(value){
 v61Busy=value;
 ["v61-refresh","v60-saved","v60-file","v60-cancel"].forEach(id=>$(id).disabled=value);
 for(const e of $("v60-review").elements)e.disabled=value;
}
function v61Apply(result){
 v60Rows=result.records;
 $("v61-sync").textContent=result.updated_at?"Sincronizado · revisão "+result.revision+" · "+new Date(result.updated_at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Catálogo ainda vazio no servidor.";
 v60Draw();
}
async function v61Save(delta,ep,uid){
 if(!v60Active()||!mesmaSessao(ep,uid))throw Error("Sessão encerrada.");
 const result=await v61Sync.save(uid,delta,()=>v60Active()&&mesmaSessao(ep,uid));
 if(!mesmaSessao(ep,uid)||!v60Active())throw Error("Sessão encerrada.");
 v61Apply(result);return result;
}

function v60Reset(){
 v60Rows=[];v60Uid=null;v60Selected=null;v61SetBusy(false);
 $("v61-sync").textContent="";$("v61-sources").textContent="";
 $("v60-panel").hidden=engAmbiente!=="teste"||!currentUserId;
 $("v60-admin").hidden=true;$("v60-open").hidden=false;$("v60-open").disabled=false;
 $("v60-msg").textContent="";$("v60-action-msg").textContent="";
 $("v60-offers").replaceChildren();$("v60-review-list").replaceChildren();$("v60-counts").textContent="";
 $("v60-file").value="";$("v60-saved").disabled=false;v60Clear();
}
function v60Clear(){
 v60Selected=null;$("v60-review").reset();$("v60-review-title").textContent="Cadastrar oferta direta";$("v60-reference").textContent="";
}
function v60Active(){return engAmbiente==="teste"&&!!v60Uid&&v60Uid===currentUserId&&!$("v60-admin").hidden;}
function v60Key(){return "poupa.catalogo.v60.teste."+v60Uid;}
function v60Options(id,values,first){const s=$(id),old=s.value;s.replaceChildren();if(first)s.append(new Option(first,""));values.forEach(v=>s.append(new Option(v,v)));if([...s.options].some(o=>o.value===old))s.value=old;}
function v60Draw(){
 if(!v60Active())return;
 const all=v60Model.ranked(v60Rows),validKeys=new Set(all.map(r=>r.key));
 v60Options("v60-brand",[...new Set(all.map(r=>r.marca))].sort(),"Todas");
 v60Options("v60-size",v60Model.sizes,"Todos");
 v60Options("v60-store",[...new Set(all.map(r=>r.loja))].sort(),"Todas");
 const visible=all.filter(r=>(!$("v60-brand").value||r.marca===$("v60-brand").value)&&(!$("v60-size").value||r.tamanho===$("v60-size").value)&&(!$("v60-store").value||r.loja===$("v60-store").value));
 const review=v60Rows.filter(r=>!validKeys.has(r.key));
 const sources=new Map();v60Rows.forEach(r=>sources.set(r.loja,(sources.get(r.loja)||0)+1));
 $("v61-sources").textContent=sources.size?"Registros por loja: "+[...sources].map(([k,v])=>k+" · "+v).join(" | "):"Nenhuma fonte com registros neste catálogo.";
 $("v60-counts").textContent=all.length+" ofertas conferidas · "+new Set(all.map(r=>r.loja)).size+" lojas · "+review.length+" em revisão ou desatualizadas.";
 const list=$("v60-offers");list.replaceChildren();
 if(!visible.length)list.append(el("p","meta","Nenhuma oferta conferida para estes filtros. Adicione ou revise candidatos abaixo."));
 const fmt=(n)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 visible.forEach(r=>{
   const card=el("article","card shopee-result-card"),p=r.precos[0];
   card.append(el("strong","",r.nome),el("p","meta",r.loja+" · "+r.marca+" · "+r.tamanho+" · "+r.quantidade+" un."),el("strong","shopee-v58-price",fmt(p.centavos/100/r.quantidade)+" por fralda"),el("p","",fmt(p.centavos/100)+" · "+r.precos.filter(x=>x.centavos===p.centavos).map(x=>x.metodo).join(" ou ")),el("p","meta","Menor preço entre meios conferidos · sem frete · conferido "+new Date(r.observado_em).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})));
   const a=el("a","shopee-offer-link","Ver oferta na loja");a.href=r.afiliado||r.link;a.target="_blank";a.rel=r.afiliado?"noopener noreferrer sponsored":"noopener noreferrer";card.append(a);
   if(r.afiliado)card.append(el("p","meta","Link de afiliado; podemos receber comissão."));
   const b=el("button","outline","Revisar preço");b.type="button";b.onclick=()=>v60Select(r);card.append(b);list.append(card);
 });
 const queue=$("v60-review-list");queue.replaceChildren();
 if(review.length)queue.append(el("h3","","Aguardando conferência ("+review.length+")"));
 review.forEach(r=>{
   const card=el("article","card shopee-result-card");card.append(el("strong","",r.nome),el("p","meta",r.loja+" · "+r.tamanho+" · "+r.quantidade+" un."),el("p","meta",r.status==="conferido"?"Preço desatualizado":r.referencia?"Referência não confirmada: "+r.referencia:"Ainda não conferido"));
   const a=el("a","shopee-offer-link","Conferir anúncio original");a.href=r.link;a.target="_blank";a.rel="noopener noreferrer";card.append(a);
   const b=el("button","outline","Conferir esta oferta");b.type="button";b.onclick=()=>v60Select(r);card.append(b);queue.append(card);
 });
}
function v60Select(r){
 if(!v60Active()||v61Busy)return;v60Clear();v60Selected=r;
 ["loja","nome","marca","tamanho","quantidade","link"].forEach(k=>$("v60-"+k).value=r[k]);
 $("v60-affiliate").value=r.afiliado||r.afiliadoSugerido||"";
 $("v60-reference").textContent=r.referencia?"Referência não confirmada: "+r.referencia:"Confira o preço atual na loja.";
 $("v60-review-title").textContent="Conferir oferta";$("v60-admin-tools").open=true;$("v60-review").scrollIntoView({block:"start"});
}
$("v60-open").onclick=async function(){
 if(engAmbiente!=="teste"||!currentUserId||!sb||this.disabled)return;
 const ep=sessionEpoch,uid=currentUserId;this.disabled=true;$("v60-msg").textContent="Verificando acesso...";
 try{
  const r=await sb.rpc("crm_is_admin");if(!mesmaSessao(ep,uid))return;
  if(r.error||r.data!==true){$("v60-msg").textContent="Acesso restrito à administração de homologação.";return;}
  v60Uid=uid;const active=()=>mesmaSessao(ep,uid)&&engAmbiente==="teste";
  let result=await v61Sync.read(uid);if(!active())return;
  let migrationWarning="";
  // Preserve the old V6.0 local copy; merge only valid records, never overwrite newer server prices.
  try{const stored=localStorage.getItem(v60Key());if(stored){const local=v60Model.restore(JSON.parse(stored));if(local.length)result=await v61Sync.save(uid,local,active);}}
  catch(e){migrationWarning=" Cópia antiga local preservada; migração não concluída.";}
  if(!active())return;
  $("v60-open").hidden=true;$("v60-admin").hidden=false;$("v60-msg").textContent="Catálogo central de homologação."+migrationWarning;
  v60Options("v60-tamanho",v60Model.sizes);v61Apply(result);
 }catch(e){if(mesmaSessao(ep,uid)){$("v60-msg").textContent="Não foi possível abrir o catálogo central. Nenhuma alteração local foi perdida.";v60Uid=null;}}
 finally{if(mesmaSessao(ep,uid))this.disabled=false;}
};
$("v61-refresh").onclick=async function(){
 if(!v60Active()||v61Busy)return;
 const ep=sessionEpoch,uid=currentUserId;v61SetBusy(true);
 try{const result=await v61Sync.read(uid);if(mesmaSessao(ep,uid)&&v60Active())v61Apply(result);}
 catch(e){if(mesmaSessao(ep,uid))$("v61-sync").textContent="Falha de atualização; dados exibidos são da última leitura.";}
 finally{if(mesmaSessao(ep,uid))v61SetBusy(false);}
};
$("v60-saved").onclick=async function(){
 if(!v60Active()||v61Busy)return;
 const ep=sessionEpoch,uid=currentUserId;v61SetBusy(true);$("v60-action-msg").textContent="Lendo resultados salvos...";
 try{
  const session=await sb.auth.getSession();if(!mesmaSessao(ep,uid)||!v60Active())return;
  const token=session.data?.session?.access_token;if(!token)throw Error("Sessão expirada.");
  const r=await fetch(SUPABASE_URL+"/functions/v1/shopee-catalog-teste-v57",{method:"POST",headers:{"Content-Type":"application/json","apikey":SUPABASE_ANON_KEY,"Authorization":"Bearer "+token},body:'{"acao":"status"}',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error("Leitura indisponível.");const d=await r.json();if(!mesmaSessao(ep,uid)||!v60Active())return;
  const candidates=v60Model.savedShopee(d);await v61Save(candidates,ep,uid);
  if(mesmaSessao(ep,uid))$("v60-action-msg").textContent=candidates.length+" candidatos recuperados do diário; nenhuma chamada nova à Shopee.";
 }catch(e){if(mesmaSessao(ep,uid)&&v60Active())$("v60-action-msg").textContent="Falha na leitura ou sincronização; nenhuma nova consulta solicitada.";}
 finally{if(mesmaSessao(ep,uid))v61SetBusy(false);}
};
$("v60-template").onclick=function(){if(!v60Active())return;const b=new Blob(["loja;nome;marca;tamanho;quantidade;link;fonte;referencia;afiliadoSugerido\r\n"],{type:"text/csv;charset=utf-8"});const u=URL.createObjectURL(b),a=el("a","");a.href=u;a.download="poupa-fralda-v61-modelo.csv";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
$("v60-file").onchange=async function(){
 if(!v60Active()||v61Busy)return;const f=this.files[0];if(!f)return;const ep=sessionEpoch,uid=currentUserId;v61SetBusy(true);
 try{if(f.size>1000000)throw Error("CSV excede 1 MB.");const content=await f.text();if(!mesmaSessao(ep,uid)||!v60Active())return;
 const result=v61Feed.importCsv(content);await v61Save(result.accepted,ep,uid);if(!mesmaSessao(ep,uid))return;
 $("v60-action-msg").textContent=result.format+": "+result.accepted.length+" linhas recebidas para revisão; "+result.errors.length+" rejeitadas."+result.errors.slice(0,3).map(e=>" Linha "+e.linha+": "+e.motivo).join("");
 }catch(e){if(mesmaSessao(ep,uid)&&v60Active())$("v60-action-msg").textContent=e.message;}
 finally{if(mesmaSessao(ep,uid)){this.value="";v61SetBusy(false);}}
};
$("v60-review").onsubmit=async function(e){
 e.preventDefault();if(!v60Active()||v61Busy)return;const ep=sessionEpoch,uid=currentUserId;v61SetBusy(true);
 try{const x={};["loja","nome","marca","tamanho","quantidade","link"].forEach(k=>x[k]=$("v60-"+k).value);
 if(v60Selected){x.fonte=v60Selected.fonte;x.referencia=v60Selected.referencia;x.afiliadoSugerido=v60Selected.afiliadoSugerido;}
 const precos=[];[["v60-pix","Pix"],["v60-card","Cartão"],["v60-other",$("v60-method").value]].forEach(([id,metodo])=>{if($(id).value.trim()){const centavos=v60Model.cents($(id).value);if(!centavos)throw Error("Preço inválido. Use reais e centavos.");precos.push({metodo,centavos});}});
 const record=v60Model.confirm({...x,precos,moeda:"BRL",observado_em:new Date().toISOString(),conferido:$("v60-check").checked,disponivel:$("v60-check").checked,afiliado:$("v60-affiliate").value,afiliadoValidado:$("v60-affiliate-ok").checked});
 if(v60Selected&&record.key!==v60Selected.key)throw Error("A identidade da variante mudou. Cadastre como nova oferta.");
 const saved=await v61Save([record],ep,uid);if(!mesmaSessao(ep,uid))return;v60Clear();$("v60-action-msg").textContent=saved.records.some(r=>r.key===record.key&&r.observado_em===record.observado_em)?"Oferta conferida e salva no servidor de homologação.":"O servidor manteve a conferência mais recente.";
 }catch(e){if(mesmaSessao(ep,uid))$("v60-action-msg").textContent=e.message;}
 finally{if(mesmaSessao(ep,uid))v61SetBusy(false);}
};
$("v60-cancel").onclick=v60Clear;
["v60-brand","v60-size","v60-store"].forEach(id=>$(id).onchange=v60Draw);
window.addEventListener("focus",v60Draw);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)v60Draw();});

setInterval(()=>{if(!document.hidden&&v60Active())v60Draw();},60000);

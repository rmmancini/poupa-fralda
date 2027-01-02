/* V6.0 — model isolated from production and provider calls. */
function createV60Model(){
 const MAX_AGE=24*60*60*1000, sizes=['RN','P','M','G','XG','XXG','XXXG'], methods=['Pix','Cartão','Boleto','Outro meio','Não especificado'];
 const clean=(x,max=200)=>String(x??'').trim().slice(0,max);
 function url(x){
   try{const u=new URL(String(x));const h=u.hostname.toLowerCase();if(u.protocol!=='https:'||u.username||u.password||u.port||!h.includes('.')||/^(?:\d+\.|\[)/.test(h)||/\.(?:local|localhost|internal|test|invalid)$/.test(h)||h==='localhost')return '';u.hash='';return u.href.length<=2000?u.href:'';}catch{return '';}
 }
 function cents(x){const s=String(x??'').trim().replace(',','.');if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(s))return null;const n=Math.round(Number(s)*100);return n>0?n:null;}
 function candidate(x){
   const loja=clean(x.loja,80),nome=clean(x.nome,300),marca=clean(x.marca,80),tamanho=clean(x.tamanho,8).toUpperCase(),quantidade=Number(x.quantidade),link=url(x.link);
   if(!loja||!nome||!marca||!sizes.includes(tamanho)||!Number.isInteger(quantidade)||quantidade<1||quantidade>10000||!link)throw Error('Informe loja, produto, marca, tamanho, quantidade e URL HTTPS válidos.');
   const key=JSON.stringify([loja.toLowerCase(),marca.toLowerCase(),tamanho,quantidade,link]);
   return {key,loja,nome,marca,tamanho,quantidade,link,fonte:clean(x.fonte,80)||'Cadastro direto',referencia:clean(x.referencia,80),afiliadoSugerido:url(x.afiliadoSugerido)};
 }
 function confirm(x,now=Date.now()){
   const c=candidate(x),observado=Date.parse(x.observado_em);
   if(x.conferido!==true||x.disponivel!==true||x.moeda!=='BRL'||!Number.isFinite(observado)||observado>now||now-observado>MAX_AGE)throw Error('Confirme variante, disponibilidade, moeda BRL e preço conferido nas últimas 24 horas.');
   const precos=(Array.isArray(x.precos)?x.precos:[]).map(p=>({metodo:p.metodo,centavos:p.centavos}));
   if(precos.some(p=>!methods.includes(p.metodo)||!Number.isSafeInteger(p.centavos)||p.centavos<=0||p.centavos>99999999))throw Error('Preço ou meio de pagamento inválido.');
   if(!precos.length||new Set(precos.map(p=>p.metodo)).size!==precos.length)throw Error('Informe um preço válido por meio de pagamento.');
   precos.sort((a,b)=>a.centavos-b.centavos);
   const afiliado=x.afiliadoValidado===true?url(x.afiliado):'';
   if(x.afiliadoValidado===true&&!afiliado)throw Error('URL de afiliado inválida.');
   return {...c,status:'conferido',observado_em:new Date(observado).toISOString(),precos,afiliado,moeda:'BRL',disponivel:true,conferido:true,afiliadoValidado:!!afiliado};
 }
 function merge(rows,record){
   const i=rows.findIndex(r=>r.key===record.key);if(i<0){if(rows.length>=1000)throw Error('Limite local de 1.000 registros.');return [...rows,record];}
   const prev=rows[i];if(prev.status==='conferido'&&(record.status!=='conferido'||Date.parse(record.observado_em)<Date.parse(prev.observado_em)))return rows;
   const next=rows.slice();next[i]=record;return next;
 }
 function ranked(rows,now=Date.now()){
   return rows.filter(r=>r.status==='conferido'&&Date.parse(r.observado_em)<=now&&now-Date.parse(r.observado_em)<=MAX_AGE).sort((a,b)=>a.precos[0].centavos*b.quantidade-b.precos[0].centavos*a.quantidade||a.loja.localeCompare(b.loja));
 }
 // CSV can contain quoted commas, escaped quotes and embedded line breaks.
 function csv(input){
   const t=String(input).replace(/^\uFEFF/,'');if(t.length>1000000)throw Error('CSV excede 1 MB.');
   const sep=t.split(/\r?\n/,1)[0].includes(';')?';':',', rows=[];let row=[],value='',quoted=false,closed=false;
   for(let i=0;i<t.length;i++){const ch=t[i];if(quoted){if(ch==='"'){if(t[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=ch;continue;}
    if(ch===sep){row.push(value);value='';closed=false;continue;}
    if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;row.push(value);if(row.some(v=>v.trim()))rows.push(row);row=[];value='';closed=false;continue;}
    if(closed)throw Error('CSV com aspas inválidas.');if(ch==='"'){if(value)throw Error('CSV com aspas inválidas.');quoted=true;}else value+=ch;
   }
   if(quoted)throw Error('CSV com aspas não fechadas.');row.push(value);if(row.some(v=>v.trim()))rows.push(row);
   const head=(rows.shift()||[]).map(s=>s.trim().toLowerCase()), required=['loja','nome','marca','tamanho','quantidade','link'];
   if(required.some(k=>!head.includes(k))||new Set(head).size!==head.length)throw Error('Use o modelo CSV do Poupa Fralda, com os cabeçalhos obrigatórios.');
   if(rows.length>1000)throw Error('Importe até 1.000 registros por arquivo.');
   const accepted=[],errors=[];
   rows.forEach((r,i)=>{try{if(r.length!==head.length)throw Error('Número de colunas diferente do cabeçalho.');const o=Object.fromEntries(head.map((h,j)=>[h,r[j]]));accepted.push(candidate({...o,afiliadoSugerido:o.afiliadosugerido}));}catch(e){errors.push({linha:i+2,motivo:e.message});}});
   return {accepted,errors};
 }
 function savedShopee(d){
   if(d?.sucesso!==true||d.ambiente!=='teste'||d.versao!=='5.7'||d.publicou!==false||d.chamadasNovas!==0||!Array.isArray(d.candidatos)||d.candidatos.length!==16)throw Error('Resposta de status incompatível.');
   return d.candidatos.filter(x=>x.estado==='retornado').map(x=>candidate({loja:'Shopee',nome:x.nome,marca:x.marca,tamanho:x.tamanho,quantidade:x.quantidade,link:x.product_url,fonte:'Shopee · registro V5.7',referencia:x.resultado?.preco_centavos?String(x.resultado.preco_centavos/100)+' (moeda não confirmada)':'',afiliadoSugerido:x.resultado?.link_afiliado}));
 }
 function restore(raw,now=Date.now()){
   if(!Array.isArray(raw)||raw.length>1000)throw Error('Catálogo local inválido.');
   let rows=[];for(const r of raw){let c=candidate(r);if(r.status==='conferido'){const at=Date.parse(r.observado_em);if(!Number.isFinite(at)||at>now)throw Error('Data inválida.');c=confirm(r,at);}rows=merge(rows,c);}return rows;
 }
 return {MAX_AGE,sizes,methods,url,cents,candidate,confirm,merge,ranked,csv,savedShopee,restore};
}
if(typeof module!=='undefined')module.exports=createV60Model;

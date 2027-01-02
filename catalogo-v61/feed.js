/* Read-only adapters for authorized files; no network or automatic publication. */
function createV61Feed(model){
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const brands=['Pampers','Huggies','MamyPoko','Turma da Mônica','Pom Pom','Babysec','Personal','Cremer'];
 function table(input){
  const t=String(input).replace(/^\uFEFF/,'');if(t.length>1000000)throw Error('CSV excede 1 MB.');
  const sep=t.split(/\r?\n/,1)[0].includes(';')?';':',',rows=[];let row=[],val='',q=false,closed=false;
  for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){val+='"';i++;}else{q=false;closed=true;}}else val+=c;continue;}
   if(c===sep){row.push(val);val='';closed=false;continue;}
   if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(val);if(row.some(v=>v.trim()))rows.push(row);row=[];val='';closed=false;continue;}
   if(closed)throw Error('CSV com aspas inválidas.');if(c==='"'){if(val)throw Error('CSV com aspas inválidas.');q=true;}else val+=c;
  }
  if(q)throw Error('CSV com aspas não fechadas.');row.push(val);if(row.some(v=>v.trim()))rows.push(row);
  const head=(rows.shift()||[]).map(s=>s.trim().toLowerCase());if(new Set(head).size!==head.length)throw Error('Cabeçalhos duplicados.');
  if(rows.length>1000)throw Error('Importe até 1.000 registros por arquivo.');return {head,rows};
 }
 function infer(name,brand){
  const n=norm(name);
  if(!/\bfraldas?\b/.test(n)||/\b(?:adult[oa]s?|geriatrica[s]?|incontinencia|len[cç]os|absorvente[s]?|reutilizave[li]s?|pano|kit|combo|pacotes|variados?)\b/.test(n)||/\b\d+\s*[x×]\s*\d+\b/.test(n))throw Error('Tipo ou kit não confirmado.');
  const brandMatches=brands.filter(b=>new RegExp('(?:^|[^a-z0-9])'+norm(b).replace(/ /g,'[ -]?')+'(?:$|[^a-z0-9])').test(n));
  const explicit=brands.find(b=>norm(b)===norm(brand));
  if(brandMatches.length!==1||explicit&&explicit!==brandMatches[0]||brand&&!explicit)throw Error('Marca ambígua.');
  const sizes=[...new Set([...n.matchAll(/(?:^|[^a-z0-9])(xxxg|xxg|xg|rn|p|m|g)(?=$|[^a-z0-9])/g)].map(x=>x[1].toUpperCase()))];
  const qty=[...new Set([...n.matchAll(/\b(\d{1,4})\s*(?:unidades?\b|un\b|fraldas?\b)/g)].map(x=>Number(x[1])))];
  if(sizes.length!==1||qty.length!==1||qty[0]<1)throw Error('Tamanho ou quantidade ambíguos.');
  return {marca:brandMatches[0],tamanho:sizes[0],quantidade:qty[0]};
 }
 function importCsv(input){
  const {head,rows}=table(input);
  if(head.includes('loja'))return {...model.csv(input),format:'Poupa Fralda'};
  const required=['product_name','merchant_name','merchant_deep_link'];
  if(required.some(k=>!head.includes(k)))throw Error('Formato não reconhecido. Use o modelo Poupa Fralda ou CSV Awin com nome, loja e link direto.');
  const accepted=[],errors=[];
  rows.forEach((r,i)=>{try{
   if(r.length!==head.length)throw Error('Número de colunas diferente do cabeçalho.');
   const o=Object.fromEntries(head.map((k,j)=>[k,r[j]])),v=infer(o.product_name,o.brand_name);
   const price=model.cents(o.search_price);
   accepted.push(model.candidate({loja:o.merchant_name,nome:o.product_name,...v,link:o.merchant_deep_link,fonte:'Awin · CSV autorizado',referencia:price?String(price/100)+' · '+(o.currency==='BRL'?'BRL do feed':'moeda não confirmada'):'',afiliadoSugerido:o.aw_deep_link}));
  }catch(e){errors.push({linha:i+2,motivo:e.message});}});
  return {accepted,errors,format:'Awin'};
 }
 return {importCsv,infer};
}
if(typeof module!=='undefined')module.exports=createV61Feed;

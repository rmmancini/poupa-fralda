// V5.0: preparação pura de candidatos do feed oficial observado na V4.8.
// Nenhuma operação de rede, persistência, preço público ou link afiliado.
import {classify,photoURL} from './shopee-category-classificar.mjs';
const MAX_ROWS=500, MAX_COLUMNS=24000;
const id=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0?String(v):typeof v==='string'&&/^[1-9]\d{0,19}$/.test(v)?v:null;
function cents(v){
 if(typeof v==='number'&&Number.isFinite(v)&&v>=0&&Math.abs(v*100-Math.round(v*100))<1e-6)v=String(v);
 if(typeof v!=='string'||!/^\d{1,7}(?:\.\d{1,2})?$/.test(v))return null;
 const n=Math.round(Number(v)*100);return Number.isSafeInteger(n)&&n>0?n:null;
}
const bad=reason=>({ok:false,reason});
function directProduct(raw,item){
 if(typeof raw!=='string'||raw.length>1500||/[\\\s\x00-\x1f]/.test(raw))return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||!['shopee.com.br','www.shopee.com.br'].includes(u.hostname)||u.username||u.password||u.port)return null;
  const m=u.pathname.match(/^\/product\/([1-9]\d{0,19})\/([1-9]\d{0,19})\/?$/)||u.pathname.match(/^\/[^/]+-i\.([1-9]\d{0,19})\.([1-9]\d{0,19})\/?$/);
  if(!m||m[2]!==item)return null;
  return {shop_id:m[1],product_url:'https://shopee.com.br/product/'+m[1]+'/'+m[2]};
 }catch{return null;}
}
export function inspectCandidate(row){
 if(!row||typeof row.columns!=='string'||row.columns.length>MAX_COLUMNS)return bad('linha_invalida');
 let obj;try{obj=JSON.parse(row.columns);}catch{return bad('json_invalido');}
 if(!obj||Array.isArray(obj)||typeof obj!=='object')return bad('json_invalido');
 // Somente nomes observados no diário V4.8; aliases duplicados são ambíguos.
 const known=new Set(['title','itemid','price','saleprice','imagelink','productlink','currency']);
 const fields=Object.create(null);
 for(const [k,v] of Object.entries(obj)){
  const key=k.toLowerCase().replace(/[_-]/g,'');
  if(!known.has(key))continue;
  if(Object.hasOwn(fields,key))return bad('campo_ambiguo');
  fields[key]=v;
 }
 if(typeof fields.title!=='string'||fields.title.length>300)return bad('titulo_invalido');
 // Reaproveita critérios existentes sem transportar um link geral como afiliado.
 // Preço e URL sintéticos fixos nesta etapa servem apenas para classificar o título.
 const parsed=classify({productName:fields.title,priceMin:'1.00',priceMax:'1.00',offerLink:'https://shopee.com.br/'});
 if(!parsed.oferta)return bad(parsed.motivo);
 const item=id(fields.itemid),product=item&&directProduct(fields.productlink,item);
 if(!product)return bad('identidade_ou_link_ambiguo');
 const price=cents(fields.price),sale=cents(fields.saleprice);
 if(!price||!sale||sale>price)return bad('preco_ambiguo');
 if(fields.currency!==undefined&&fields.currency!=='BRL')return bad('moeda_incompativel');
 const photo=photoURL(fields.imagelink);
 if(!photo)return bad('foto_url_invalida');
 const {nome,marca,tamanho,quantidade}=parsed.oferta;
 return {ok:true,candidate:{item_id:item,shop_id:product.shop_id,product_url:product.product_url,nome,marca,tamanho,quantidade,
  preco_catalogo_centavos:price,preco_venda_centavos:sale,imagem_url:photo,estado:'aguardando_validacao',publicavel:false}};
}
export function preparePage(rows){
 if(!Array.isArray(rows)||rows.length>MAX_ROWS)return {ok:false,reason:'limite_local',publicationAllowed:false};
 const found=new Map(),conflict=new Set(),discarded={};
 const reject=reason=>discarded[reason]=(discarded[reason]??0)+1;
 for(const row of rows){
  const x=inspectCandidate(row);if(!x.ok){reject(x.reason);continue;}
  const c=x.candidate,k=c.shop_id+':'+c.item_id;
  if(conflict.has(k)){reject('conflito_anuncio');continue;}
  const prev=found.get(k);
  if(prev){
   if(JSON.stringify(prev)===JSON.stringify(c)){reject('duplicada');continue;}
   found.delete(k);conflict.add(k);reject('conflito_anuncio');reject('conflito_anuncio');continue;
  }
  found.set(k,c);
 }
 return {ok:true,scanned:rows.length,candidates:[...found.values()].sort((a,b)=>a.shop_id.localeCompare(b.shop_id)||a.item_id.localeCompare(b.item_id)),discarded,publicationAllowed:false};
}

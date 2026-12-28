// V4.1–V4.2: etapa de leitura e normalização, sem gravação no banco.
// Somente ofertas cuja origem, parceria e preço são verificáveis.
// API: https://help.awin.com/apidocs/search-products
export const PARTNERS = Object.freeze(["17665","123266","47165","123268","64086","132050"]);
const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const sizes = /\b(?:tamanho\s+|tam\.?\s+)?(rn|xxg|xg|g|m|p)\b/g;
export function classify(title) {
  const t=norm(title);
  if (!/\bfraldas?\b/.test(t) || /\b(?:adult[oa]s?|geriatr\w*|incontin\w*|pet|cachorro|gato|ecologic\w*|reutiliz\w*|creme|pomada|len[cç]os?|trocador|porta[ -]fraldas?|kit|combo|sortid\w*)\b/.test(t)) return null;
  const found=[...t.matchAll(sizes)].map(m=>m[1].toUpperCase());
  const distinct=[...new Set(found)];
  if(distinct.length!==1) return null;
  const qty=[...t.matchAll(/\b(\d{1,3})\s*(?:unidades?|un\.?|fraldas?)\b/g)].map(m=>Number(m[1]));
  if(qty.length!==1||qty[0]<1||qty[0]>500||/\b\d+\s*[x×]\s*\d+\b/.test(t))return null;
  return {tamanho:distinct[0],quantidade:qty[0]};
}
export function normalizeProduct(item, advertiserId, publisherId, joinedIds) {
  advertiserId=String(advertiserId);publisherId=String(publisherId);
  if(!PARTNERS.includes(advertiserId)||!joinedIds.has(advertiserId)||!/^\d+$/.test(publisherId))return null;
  const p=item?.product;
  // A API consolida produtos de várias lojas. Não atribuir preço a uma loja se a resposta for ambígua.
  if(!p||item.locale!=="pt_BR"||!Array.isArray(item.advertiserIds)||item.advertiserIds.length!==1||String(item.advertiserIds[0])!==advertiserId||item.joinUrl||p.availability!=="IN_STOCK"||p.condition!=="NEW")return null;
  if(typeof p.id!=="string"||!p.id.trim()||p.id.length>200||typeof p.title!=="string"||p.title.length>300||typeof p.brand!=="string"||!p.brand.trim()||p.brand.length>150)return null;
  const c=classify(p.title);if(!c)return null;
  if(typeof p.price!=="string"||!/^\d{1,7}\.\d{2} BRL$/.test(p.price))return null;
  const cents=Number(p.price.slice(0,-4).replace(".",""));if(!Number.isSafeInteger(cents)||cents<1)return null;
  let u;try{u=new URL(item.trackingLink)}catch{return null}
  if(u.protocol!=="https:"||!["www.awin1.com","awin1.com"].includes(u.hostname)||u.username||u.password||u.port||u.pathname!=="/pclick.php"||u.searchParams.getAll("a").length!==1||u.searchParams.getAll("m").length!==1||u.searchParams.get("a")!==publisherId||u.searchParams.get("m")!==advertiserId||u.searchParams.getAll("p").length!==1||!/^\d+$/.test(u.searchParams.get("p")??""))return null;
  return {parceiro_id:advertiserId,produto_externo:p.id,nome:p.title,marca:p.brand,...c,preco:cents/100,moeda:"BRL",preco_unitario:cents/100/c.quantidade,link:u.href};
}
export async function previewAwin({publisherId,token,fetcher=fetch,maxPages=1}) {
  // Sem acesso a segredo fora do servidor; nenhuma consulta automática.
  publisherId=String(publisherId);
  if(!/^\d+$/.test(publisherId)||typeof token!=="string"||!token||!Number.isInteger(maxPages)||maxPages<1||maxPages>3)throw Error("Configuração inválida.");
  async function get(path,params) {
    const u=new URL("https://api.awin.com"+path);
    for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
    const r=await fetcher(u,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error("Awin HTTP "+r.status);
    return r.json();
  }
  const programs=await get("/publishers/"+publisherId+"/programmes",{relationship:"joined"});
  if(!Array.isArray(programs))throw Error("Resposta de programas inválida.");
  const joined=new Set(programs.map(p=>String(p.id)).filter(id=>PARTNERS.includes(id)));
  const result={joined:[...joined],offers:[],pages:0,discarded:0,partial:false};
  const seen=new Set();
  for(const id of joined){
    let cursor;
    const cursors=new Set();
    for(let page=0;page<maxPages;page++){
      const data=await get("/v1/publishers/"+publisherId+"/products",{text:"fralda",locale:"pt_BR",advertiserIds:id,limit:"25",...(cursor?{pageToken:cursor}:{})});
      if(!Array.isArray(data?.results)||data.results.length>25)throw Error("Resposta de produtos inválida.");
      result.pages++;
      for(const row of data.results){const offer=normalizeProduct(row,id,publisherId,joined); const key=offer?JSON.stringify([id,offer.produto_externo]):null;if(!offer||seen.has(key)){result.discarded++;continue;}seen.add(key);result.offers.push(offer);}
      cursor=data.nextPageToken;
      if(!cursor)break;
      if(typeof cursor!=="string"||cursor.length>2000||cursors.has(cursor))throw Error("Paginação inválida.");
      cursors.add(cursor);
      if(page===maxPages-1)result.partial=true;
    }
  }
  return result;
}

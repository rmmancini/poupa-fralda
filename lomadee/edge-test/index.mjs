const BASE = "https://api.lomadee.com.br/affiliate/";
const BRANDS = ["Drogasil", "Droga Raia", "Drogaria São Paulo", "Drogaria Pacheco"];
const DISCOVERY = ["Drogaria", "Farmácia", "Bebê", "Infantil"];
const json = (body,status=200) => new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
async function same(a,b) {
  if (!a || !b) return false;
  const enc=new TextEncoder();
  const [x,y]=await Promise.all([a,b].map(s=>crypto.subtle.digest("SHA-256",enc.encode(s))));
  const xx=new Uint8Array(x), yy=new Uint8Array(y);
  let diff=0; for(let i=0;i<xx.length;i++) diff |= xx[i]^yy[i];
  return diff===0;
}
export function makeHandler({env, fetcher=fetch}) {
  return async req => {
    if (req.method!=="POST") return json({ok:false,error:"method_not_allowed"},405);
    const testSecret=env("LOMADEE_TEST_SECRET");
    if (!testSecret || testSecret.length<32) return json({ok:false,error:"test_secret_not_configured"},503);
    if (!await same(req.headers.get("x-lomadee-test-secret"),testSecret)) return json({ok:false,error:"test_secret_required"},403);
    const key=env("LOMADEE_API_KEY");
    if (!key || !key.trim()) return json({ok:false,error:"lomadee_secret_missing"},503);
    let input;
    try {input=await req.json();} catch {return json({ok:false,error:"invalid_json"},400);}
    if(!input || typeof input!=="object" || Array.isArray(input) || Object.keys(input).some(k=>k!=="mode") || !["channels","brands","discover","catalog-check","partner-check","shopee-check"].includes(input.mode)) return json({ok:false,error:"invalid_mode"},400);
    async function read(path,params={},single=false) {
      const url=new URL(path,BASE); for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));
      let r;
      try { r=await fetcher(url.href,{method:"GET",headers:{"x-api-key":key,accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(6000)}); } catch {throw {kind:"network_error"};}
      if(!r.ok) throw {kind:"upstream_http",status:r.status};
      let b; try {b=await r.json();} catch {throw {kind:"invalid_response"};}
      if(single){if(!b?.data||typeof b.data!=="object"||Array.isArray(b.data)||b.success===false)throw {kind:"invalid_response"};return b.data;}
      if(!Array.isArray(b?.data)||b.success===false)throw {kind:"invalid_response"};
      return b.data;
    }
    try {
      const channels=await read("channels");
      const summary=channels.slice(0,20).map(c=>({id:typeof c.id==="string"?c.id:null,name:typeof c.name==="string"?c.name:null,active:c.active===true}));
      if(input.mode==="channels")return json({ok:true,mode:"channels",channels:summary});
      if(input.mode==="shopee-check"){
        const channelId="2437ebf8-fb92-4fd0-b682-fa228f970d47";
        if(!summary.some(c=>c.id===channelId&&c.active))return json({ok:false,error:"no_active_channel"},409);
        const brands=await read("brands",{search:"Shopee",page:1,limit:10});
        const candidates=brands.filter(b=>typeof b.id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id)&&typeof b.name==="string"&&/^shopee(?: brasil| br)?$/i.test(b.name.trim()));
        const result={ok:true,mode:"shopee-check",matches:candidates.map(b=>({id:b.id,name:b.name,active:b.network?.active===true})),catalogQueried:false,publicationAllowed:false};
        if(candidates.length!==1)return json({...result,reason:"exact_brand_not_unique"});
        const b=await read("brands/"+candidates[0].id,{},true);
        let host=null;try{const u=new URL(/^https:\/\//i.test(b.site)?b.site:"https://"+b.site);if(u.protocol==="https:"&&!u.username&&!u.password&&!u.port)host=u.hostname.replace(/^www\./,"");}catch{}
        const channel=Array.isArray(b.channels)?b.channels.find(c=>c.id===channelId):null;
        const hasLink=Array.isArray(channel?.shortUrls)&&channel.shortUrls.some(x=>{try{const u=new URL(x);return u.protocol==="https:"&&["lmdee.link","compre.vc","oferta.vc"].includes(u.hostname)&&!u.username&&!u.password&&!u.port;}catch{return false;}});
        // Titular demonstrou no painel que este canal foi aprovado e gerou link Shopee.
        // Essa evidência permite apenas uma amostra do catálogo oficial; nunca autoriza publicação.
        const restricted=!!channel && channel.message!=null && (typeof channel.message!=="string"||channel.message.trim().length>0);
        const access={brandIdMatches:b.id===candidates[0].id,brandActive:b.network?.active===true,siteHost:host,channelMatched:!!channel,restriction:restricted,restrictionFieldPresent:!!channel&&Object.hasOwn(channel,"message"),recognizedShortLink:hasLink};
        if(b.id!==candidates[0].id||b.id!=="124df9f6-2449-4bf5-ae80-dfc1fac6d46a"||b.network?.active!==true||!channel||restricted)return json({...result,access,reason:"brand_access_not_confirmed"});
        const rows=await read("products",{organizationIds:b.id,search:"fralda",isAvailable:true,page:1,limit:25});
        const products=rows.filter(p=>p.organizationId===b.id&&p.available===true&&typeof p.name==="string");
        return json({...result,access,catalogQueried:true,rawCount:rows.length,matchingOrganizationCount:products.length,samples:products.slice(0,5).map(p=>p.name.slice(0,180)),sampleOnly:true});
      }
      if(input.mode==="partner-check"){
        const results=[];
        for(const id of ["d855f505-7e26-4961-a182-c2139aeadd2c","1fcee90e-562e-455c-97a5-6bdd6d60b589"]){
          const b=await read("brands/"+id,{},true);
          if(b.id!==id)throw {kind:"invalid_response"};
          results.push({id,name:typeof b.name==="string"?b.name:null,site:typeof b.site==="string"?b.site:null,active:b.network?.active===true,isPublic:typeof b.network?.isPublic==="boolean"?b.network.isPublic:null,channels:Array.isArray(b.channels)?b.channels.filter(c=>summary.some(s=>s.id===c.id||s.id===c.availableChannel?.id)).map(c=>({id:c.id,availableChannelId:c.availableChannel?.id??null,hasRestriction:typeof c.message==="string"&&c.message.length>0,hasShortUrls:Array.isArray(c.shortUrls)&&c.shortUrls.length>0})):[]});
        }
        return json({ok:true,mode:"partner-check",channels:summary,results,approvalNotVerified:true,publicationAllowed:false});
      }
      if(input.mode==="catalog-check"){
        if(!summary.some(c=>c.active))return json({ok:false,error:"no_active_channel"},409);
        // Descoberta limitada ao catálogo permitido pela API. Sem salvar ou publicar produtos.
        const products=await read("products",{search:"fralda",isAvailable:true,page:1,limit:25});
        const groups=new Map();
        for(const p of products.slice(0,25)){
          if(p?.available!==true||typeof p.name!=="string"||typeof p.organizationId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.organizationId))continue;
          const n=p.name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
          if(!/\bfraldas?\b/.test(n)||/\b(adulto|adulta|geriatr\w*|pet|cachorro|cao|lencos?|reutilizavel|piscina|kit|combo|boneca|bonecas|baby alive|hasbro|refil|livro|livros|tchauzinho|adeus)\b/.test(n)||!/\b\d{1,3}\s*(?:unidades?|fraldas?|un\.?)(?=\s|$|[),.])/.test(n))continue;
          if(!groups.has(p.organizationId))groups.set(p.organizationId,{organizationId:p.organizationId,count:0,samples:[]});
          const g=groups.get(p.organizationId);g.count++;if(g.samples.length<2)g.samples.push(p.name.slice(0,180));
        }
        return json({ok:true,mode:"catalog-check",channels:summary,rawCount:products.length,candidates:[...groups.values()],sampleOnly:true,approvalNotVerified:true,publicationAllowed:false});
      }
      const results=[];
      for(const name of input.mode==="discover"?DISCOVERY:BRANDS){
        const rows=await read("brands",{search:name,page:1,limit:10});
        results.push({query:name,matches:rows.slice(0,10).map(b=>({id:typeof b.id==="string"?b.id:null,name:typeof b.name==="string"?b.name:null,active:b.network?.active===true,isPublic:typeof b.network?.isPublic==="boolean"?b.network.isPublic:null,channels:Array.isArray(b.channels)?b.channels.filter(c=>summary.some(s=>s.id===c.id||s.id===c.availableChannel?.id)).map(c=>({id:c.id,availableChannelId:c.availableChannel?.id??null,hasRestriction:typeof c.message==="string"&&c.message.length>0,hasShortUrls:Array.isArray(c.shortUrls)&&c.shortUrls.length>0})):[]}))});
      }
      return json({ok:true,mode:input.mode,channels:summary,results,approvalNotVerified:true});
    } catch(e) {return json({ok:false,error:["network_error","upstream_http","invalid_response"].includes(e?.kind)?e.kind:"unexpected_error",upstreamStatus:Number.isInteger(e?.status)?e.status:null},502);}
  };
}
if(typeof Deno!=="undefined")Deno.serve(makeHandler({env:n=>Deno.env.get(n)}));

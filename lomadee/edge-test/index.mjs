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
    if(!input || typeof input!=="object" || Array.isArray(input) || Object.keys(input).some(k=>k!=="mode") || !["channels","brands","discover"].includes(input.mode)) return json({ok:false,error:"invalid_mode"},400);
    async function read(path,params={}) {
      const url=new URL(path,BASE); for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));
      let r;
      try { r=await fetcher(url.href,{method:"GET",headers:{"x-api-key":key,accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(6000)}); } catch {throw {kind:"network_error"};}
      if(!r.ok) throw {kind:"upstream_http",status:r.status};
      let b; try {b=await r.json();} catch {throw {kind:"invalid_response"};}
      if(!Array.isArray(b?.data)||b.success===false)throw {kind:"invalid_response"};
      return b.data;
    }
    try {
      const channels=await read("channels");
      const summary=channels.slice(0,20).map(c=>({id:typeof c.id==="string"?c.id:null,name:typeof c.name==="string"?c.name:null,active:c.active===true}));
      if(input.mode==="channels")return json({ok:true,mode:"channels",channels:summary});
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

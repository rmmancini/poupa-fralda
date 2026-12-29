// Read-only Meta probe. No route can publish or upload media.
function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {status, headers: {"content-type":"application/json","cache-control":"no-store"}});
}
async function equals(a: string,b: string) {
  const enc = new TextEncoder();
  const da = new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(a)));
  const db = new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(b)));
  let diff=0; for(let i=0;i<da.length;i++) diff |= da[i]^db[i];
  return diff===0;
}
Deno.serve(async (req: Request) => {
  if(req.method!=="POST") return reply(405,{ok:false,reason:"method"});
  const secret=Deno.env.get("MARKETING_FRALDA_IG_PROBE_KEY") || "";
  const supplied=req.headers.get("x-marketing-key") || "";
  if(secret.length<32 || !supplied || !(await equals(secret,supplied))) return reply(401,{ok:false,reason:"unauthorized"});
  const token=Deno.env.get("MARKETING_FRALDA_IG_ACCESS_TOKEN");
  const version=Deno.env.get("MARKETING_FRALDA_IG_API_VERSION");
  const expected=(Deno.env.get("MARKETING_FRALDA_IG_USERNAME")||"").replace(/^@/,"").toLowerCase();
  if(!token || !version || !/^v\d+\.\d+$/.test(version) || !/^[a-z0-9._]+$/.test(expected)) return reply(503,{ok:false,reason:"configuration_missing"});
  try {
    const url=new URL("https://graph.instagram.com/"+version+"/me");
    url.searchParams.set("fields","user_id,username");
    const res=await fetch(url,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(12000)});
    if(!res.ok) return reply(502,{ok:false,reason:"meta_rejected",meta_status:res.status});
    const data=await res.json();
    if(typeof data.username!=="string" || data.username.toLowerCase()!==expected || !data.user_id) return reply(409,{ok:false,reason:"account_mismatch"});
    return reply(200,{ok:true,username:data.username,user_id:String(data.user_id),read_only:true,publishing_enabled:false});
  } catch { return reply(502,{ok:false,reason:"connection_failed"}); }
});
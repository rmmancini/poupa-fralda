import { classify } from "./classificar.mjs";
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const digest=async(value)=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
Deno.serve(async(req)=>{
 if(req.method!=="POST")return json({erro:"Método não permitido"},405);
 const expected=Deno.env.get("SHOPEE_TEST_SECRET"),supplied=req.headers.get("x-shopee-test-secret");
 if(!expected||expected.length<32||!supplied)return json({erro:"Acesso de teste necessário"},403);
 const a=await digest(expected),b=await digest(supplied);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];if(diff)return json({erro:"Acesso de teste necessário"},403);
 const appId=Deno.env.get("SHOPEE_APP_ID")?.trim(),secret=Deno.env.get("SHOPEE_APP_SECRET")?.trim();
 if(!appId||!/^\d+$/.test(appId)||!secret)return json({sucesso:false,erro:"Credenciais Shopee ausentes ou inválidas"},500);
 const body=JSON.stringify({query:'{ productOfferV2(keyword:"fralda",page:1,limit:20) { nodes { productName priceMin priceMax offerLink } } }'});
 const ts=String(Math.floor(Date.now()/1000));
 const signature=Array.from(await digest(appId+ts+body+secret),v=>v.toString(16).padStart(2,"0")).join("");
 try{
  const response=await fetch("https://open-api.affiliate.shopee.com.br/graphql",{method:"POST",headers:{"Content-Type":"application/json","Authorization":`SHA256 Credential=${appId}, Timestamp=${ts}, Signature=${signature}`},body,redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!response.ok)return json({sucesso:false,status:response.status,erro:"HTTP Shopee"},502);
  const result=await response.json();
  if(Array.isArray(result.errors)&&result.errors.length)return json({sucesso:false,status:response.status,erro:"GraphQL Shopee",codigos:result.errors.slice(0,3).map(e=>e.extensions?.code??e.code).filter(c=>typeof c==="number"||(typeof c==="string"&&/^\d{1,8}$/.test(c)))},502);
  const nodes=result.data?.productOfferV2?.nodes;if(!Array.isArray(nodes))return json({sucesso:false,erro:"Formato inesperado"},502);
  const ofertas=[],excluidas={};for(const node of nodes.slice(0,20)){const r=classify(node);if(r.oferta){ofertas.push(r.oferta);}else{excluidas[r.motivo]=(excluidas[r.motivo]??0)+1;}}
  return json({sucesso:true,consultadas:Math.min(nodes.length,20),aceitas:ofertas.length,excluidas,ofertas,consultado_em:new Date().toISOString(),ambiente:"teste",persistencia:false});
 }catch{return json({sucesso:false,erro:"Falha de comunicação"},502);}
});

import assert from "node:assert/strict";
import {test} from "node:test";
import {preview} from "./preview.mjs";
const channelId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", id="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const config={apiKey:"synthetic-key",channelId,approvedOrganizations:[id]};
const brand={id,site:"https://farmacia.example",network:{active:true},channels:[{id:channelId,message:null,shortUrls:["https://lmdee.link/mock"]}]};
const valid={organizationId:id,id:"p",available:true,url:"https://farmacia.example/fralda",options:[{id:"o",name:"Fralda infantil tamanho M 50 unidades",available:true,pricing:[{price:3990,metadata:[]}],stocks:[{value:1,metadata:[]}]}]};
const mock=(brands=brand, products=[valid], error=0, channels=[{id:channelId,active:true}])=>{
 const calls=[]; const fetcher=async(url,opts)=>{
  const u=new URL(url); calls.push(u); assert.equal(u.origin,"https://api.lomadee.com.br"); assert.equal(opts.method,"GET"); assert.equal(opts.redirect,"error");
  if(u.pathname.endsWith("/channels")) return Response.json({data:channels});
  if(u.pathname.includes("/brands/")) return Response.json({data:brands});
  if(error) return new Response("",{status:error});
  assert.equal(u.searchParams.get("organizationIds"),id); assert.equal(u.searchParams.get("search"),"fralda");
  return Response.json({data:products});
 }; return {calls,fetcher};
};
test("preview privado, cents, dedup", async()=>{const m=mock(brand,[valid,valid]); const r=await preview({...config,fetcher:m.fetcher}); assert.equal(r.candidates.length,1); assert.equal(r.candidates[0].centsPerUnit,79.8); assert.equal(r.candidates[0].eligibleForPublication,false); assert.equal(r.complete,false);});
test("marca bloqueada não consulta catálogo", async()=>{const m=mock({...brand,channels:[{...brand.channels[0],message:"pending"}]}); const r=await preview({...config,fetcher:m.fetcher}); assert.equal(r.candidates.length,0); assert.equal(m.calls.length,2);});
test("sem aprovação explícita não consulta produtos", async()=>{const m=mock(); const r=await preview({...config,approvedOrganizations:[],fetcher:m.fetcher}); assert.equal(m.calls.length,1); assert.equal(r.candidates.length,0);});
test("canal inativo interrompe", async()=>{const m=mock(brand,[],0,[]); await assert.rejects(preview({...config,fetcher:m.fetcher}),/Canal/); assert.equal(m.calls.length,1);});
test("erros não mostram resposta ou chave", async()=>{for(const code of [401,403,429,503]){const m=mock(brand,[],code); await assert.rejects(preview({...config,fetcher:m.fetcher}),new RegExp("HTTP "+code));}});
test("rejeita preço/estoque regional ambíguo, variantes, adultos, kit, host estranho", async()=>{const opt=valid.options[0]; const m=mock(brand,[{...valid,url:"https://bad.example/p"},{...valid,options:[opt,opt]},...["Fralda adulto tamanho M 50 unidades","Kit fralda tamanho M 50 unidades","Fralda tamanho M 50 unidades 20 unidades","Fralda M 50 unidades"].map(name=>({...valid,options:[{...opt,name}]})),{...valid,options:[{...opt,pricing:[{price:123,metadata:[{region:"x"}]}]}]},{...valid,options:[{...opt,stocks:[{value:0,metadata:[]}]}]}]); const r=await preview({...config,fetcher:m.fetcher}); assert.equal(r.candidates.length,0);});
test("sem chave não faz chamadas", async()=>{const m=mock();await assert.rejects(preview({...config,apiKey:"",fetcher:m.fetcher}),/Configuração/);assert.equal(m.calls.length,0);});

test("aceita formato de embalagem com tamanho após quantidade; rejeita brinquedos e livros",async()=>{const opt=valid.options[0];const m=mock(brand,[{...valid,options:[{...opt,name:"Fralda marca teste 70 Un XG"}]},{...valid,id:"toy",options:[{...opt,name:"Baby Alive Refil de Fralda tamanho M 50 unidades"}]},{...valid,id:"book",options:[{...opt,name:"Tchauzinho, Fralda tamanho M 50 unidades"}]}]);const r=await preview({...config,fetcher:m.fetcher});assert.equal(r.candidates.length,1);assert.equal(r.candidates[0].size,"XG");assert.equal(r.candidates[0].units,70);});

export function classify(p){
 const nome=String(p?.productName??"").trim();
 const s=nome.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 if(!/\bfraldas?\b/.test(s)||/\b(lembrancinhas?|cha|bolos?|porta|sacos?|organizadores?|lencos?|reutilizaveis|pano|adultos?|geriatricas?|pet|bonecas?|fantasias?|moldes?)\b/.test(s))return {motivo:"produto_nao_confirmado"};
 const brands=[["babysec","Babysec"],["pampers","Pampers"],["huggies","Huggies"],["mamypoko","MamyPoko"],["turma da monica","Turma da Mônica"],["pom pom","Pom Pom"],["personal","Personal"],["cremer","Cremer"]];
 const matches=brands.filter(([k])=>new RegExp("\\b"+k+"\\b").test(s));
 if(matches.length!==1)return {motivo:"marca_ambigua"};
 const sizes=[...new Set([...s.matchAll(/\b(?:tamanho|tam\.?)\s*[:\-]?\s*(rn|xxg|xgg|xg|gg|g|m|p)\b/g)].map(m=>m[1].toUpperCase()))];
 if(sizes.length!==1||/\b(?:rn|xxg|xgg|xg|gg|g|m|p)\s*[/+]\s*(?:rn|xxg|xgg|xg|gg|g|m|p)\b/.test(s))return {motivo:"tamanho_ambiguo"};
 const totals=[...new Set([...s.matchAll(/\btotal\s*(?:de\s*)?[:\-]?\s*(\d{1,4})\s*(?:fraldas?|unidades?|un\b)/g)].map(m=>Number(m[1])))];
 const kit=s.match(/\bkit\s*(?:com\s*)?(\d{1,3})\b/);
 const each=s.match(/\b(\d{1,4})\s*unidades?\s*cada\b/);
 const units=[...new Set([...s.matchAll(/\b(\d{1,4})\s*(?:unidades?|fraldas?|un\b)/g)].map(m=>Number(m[1])))];
 let quantity=null;
 if(totals.length===1){quantity=totals[0];if(kit&&each&&Number(kit[1])*Number(each[1])!==quantity)return {motivo:"quantidade_conflitante"};}
 else if(totals.length===0&&kit&&each)quantity=Number(kit[1])*Number(each[1]);
 else if(totals.length===0&&units.length===1&&!/\bkit\b|\bcada\b/.test(s))quantity=units[0];
 if(!quantity||quantity>2000)return {motivo:"quantidade_ambigua"};
 if(/\b(?:escolha|variacoes?|sortid[ao]s?)\b/.test(s))return {motivo:"variacao_ambigua"};
 const price=v=>typeof v==="string"&&/^\d+(?:\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):typeof v==="number"&&Number.isFinite(v)&&Math.abs(v*100-Math.round(v*100))<1e-6?Math.round(v*100):null;
 const min=price(p.priceMin),max=price(p.priceMax);
 if(!min||min!==max||!Number.isSafeInteger(min))return {motivo:"preco_ambiguo"};
 if(typeof p.offerLink!=="string"||/[\\\s\u0000-\u001f]/.test(p.offerLink)||!/^https:\/\/(?:(?:[a-z0-9-]+\.)*shopee\.com\.br|shope\.ee)(?:[/?#]|$)/i.test(p.offerLink))return {motivo:"link_nao_validado"};
 return {oferta:{nome:nome.slice(0,300),marca:matches[0][1],tamanho:sizes[0],quantidade:quantity,preco_centavos:min,preco_unitario_brl:Number((min/100/quantity).toFixed(4)),moeda:"BRL",link_afiliado:p.offerLink}};
}

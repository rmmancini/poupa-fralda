// Publicly indexed listings, not API results, prices or offers. Selected 2027-01-01.
const RAW=[
  {
    "marca": "Pampers",
    "tamanho": "P",
    "quantidade": 72,
    "nome": "Fralda Pampers Confort Sec Super Tamanho P 72 Unidades",
    "source_url": "https://shopee.com.br/Fralda-Pampers-Confort-Sec-Super-Tamanho-P-72-Unidades-i.353664457.11676291385"
  },
  {
    "marca": "MamyPoko",
    "tamanho": "XG",
    "quantidade": 56,
    "nome": "Fralda-Calca MamyPoko XG 56 Unidades",
    "source_url": "https://shopee.com.br/Fralda-Calca-MamyPoko-XG-56-Unidades-i.1050887704.22497543307"
  },
  {
    "marca": "Babysec",
    "tamanho": "XXG",
    "quantidade": 28,
    "nome": "Fralda Ultrasec Babysec Galinha Pintadinha XXG 28 unidades",
    "source_url": "https://shopee.com.br/FRALDA-ULTRASEC-XXG-BABYSEC-28UN-i.943292360.43904724152"
  },
  {
    "marca": "Pom Pom",
    "tamanho": "M",
    "quantidade": 26,
    "nome": "Fralda Descartável Pom Pom Clássica Jumbo Tamanho M - 26 Unidades",
    "source_url": "https://shopee.com.br/Fralda-Descart%C3%A1vel-Pom-Pom-Cl%C3%A1ssica-Jumbo-Tamanho-M-26-Unidades-i.1191207843.58252433805"
  },
  {
    "marca": "Turma da Mônica",
    "tamanho": "RN",
    "quantidade": 36,
    "nome": "Fralda Turma Da Monica Rn 36 Unidades Até 4,5 Kilos",
    "source_url": "https://shopee.com.br/Fralda-Turma-Da-Monica-Rn--36-Unidades-At%C3%A9-4-5-Kilos-i.959875779.58269043074"
  },
  {
    "marca": "Cremer",
    "tamanho": "XG",
    "quantidade": 52,
    "nome": "Fralda Descartável Infantil Bebê Cremer Magic Care Tamanho XG com 52 Unidades",
    "source_url": "https://shopee.com.br/Fralda-Descart%C3%A1vel-Infantil-Beb%C3%AA-Cremer-Magic-Care-Tamanho-XG-com-52-Unidades-i.707901668.16076887170"
  },
  {
    "marca": "Personal",
    "tamanho": "G",
    "quantidade": 42,
    "nome": "Personal Fralda Baby Premium Pants, G, 42 Unidades",
    "source_url": "https://shopee.com.br/Personal-Fralda-Baby-Premium-Pants--G--42-Unidades-i.1254876002.58211096464"
  },
  {
    "marca": "Huggies",
    "tamanho": "M",
    "quantidade": 92,
    "nome": "Fralda Huggies Tripla Proteção Hiper - Tamanho M - Com 92 Unidades",
    "source_url": "https://shopee.com.br/Fralda-Huggies-Tripla-Prote%C3%A7%C3%A3o-Hiper---Tamanho-M---Com-92-Unidades-i.1425011876.23393576122"
  },
  {
    "marca": "Pampers",
    "tamanho": "G",
    "quantidade": 98,
    "nome": "Fralda Pampers Confort Sec Tamanho G 98 unidades",
    "source_url": "https://shopee.com.br/Fralda-Pampers-Confort-Sec-Tamanho-G-98-unidades-i.353664457.24093498659"
  },
  {
    "marca": "MamyPoko",
    "tamanho": "P",
    "quantidade": 46,
    "nome": "Fralda-Calça MamyPoko Dia & Noite Tamanho P – 46 Unidades",
    "source_url": "https://shopee.com.br/Fralda-Cal%C3%A7a-MamyPoko-Dia--Noite-Tamanho-P-%E2%80%93-46-Unidades-i.1020155968.23799789198"
  },
  {
    "marca": "Babysec",
    "tamanho": "XG",
    "quantidade": 56,
    "nome": "Fralda Infantil Babysec Premium Hiper XG com 56 Unidades",
    "source_url": "https://shopee.com.br/Fralda-Infantil-Babysec-Premium-Hiper-XG-com-56-Unidades-i.893869193.22193673576"
  },
  {
    "marca": "Pom Pom",
    "tamanho": "G",
    "quantidade": 24,
    "nome": "Fralda Pom Pom Derma Protek Jumbo Tamanho G - 24 Unidades",
    "source_url": "https://shopee.com.br/Fralda-Pom-Pom-Derma-Protek-Jumbo-1-Pacote-Tamanho-G-24-unidades-i.984302129.22295578623"
  },
  {
    "marca": "Turma da Mônica",
    "tamanho": "M",
    "quantidade": 26,
    "nome": "Fralda Turma da Monica Shortinho Jumbo M 26 Unidades",
    "source_url": "https://shopee.com.br/Fralda-Turma-da-Monica-Shortinho-Jumbo-M-26-Unidades-i.977913525.47468511915"
  },
  {
    "marca": "Cremer",
    "tamanho": "M",
    "quantidade": 34,
    "nome": "Fralda Cremer Pequerrucho | Tamanho M | 34 unidades | 5 a 10kg | Extra Absorção Conforto Bebê",
    "source_url": "https://shopee.com.br/Fralda-Piquitucho-Pequerrucho-Cremer-M-34-unids-5%E2%80%9110-kg-i.834816381.22498648486"
  },
  {
    "marca": "Personal",
    "tamanho": "XXG",
    "quantidade": 44,
    "nome": "Personal Fralda Baby Premium Protection XXG, 44 Unidades",
    "source_url": "https://shopee.com.br/Personal-Fralda-Baby-Premium-Protection-XXG-44-Unidades-i.1254876002.58215477149"
  },
  {
    "marca": "Huggies",
    "tamanho": "P",
    "quantidade": 48,
    "nome": "Fralda Huggies Máxima Proteção Tamanho P C/48 Unidades (Original)",
    "source_url": "https://shopee.com.br/Fralda-Huggies-M%C3%A1xima-Prote%C3%A7%C3%A3o-Tamanho-P-C-48-Unidades-%28Original%29-i.412444105.58206937707"
  }
];
export function productIds(raw){
 if(typeof raw!=='string'||/[\\\\\s\u0000-\u001f]/.test(raw))return null;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.hostname!=='shopee.com.br'||u.username||u.password||u.port||u.search||u.hash)return null;
 const m=u.pathname.match(/^\/product\/([1-9]\d{0,15})\/([1-9]\d{0,15})\/?$/)||u.pathname.match(/^\/[^/]+-i\.([1-9]\d{0,15})\.([1-9]\d{0,15})\/?$/);return m?{shop_id:m[1],item_id:m[2],product_url:'https://shopee.com.br/product/'+m[1]+'/'+m[2]}:null;}catch{return null;}
}
const rows=RAW.map((c,index)=>{const ids=productIds(c.source_url);if(!ids)throw Error('seed inválida');return Object.freeze({...c,...ids,key:'p'+(index+1),lote:index<8?1:2,estado:'aguardando_validacao',publicavel:false});});
if(new Set(rows.map(c=>c.product_url)).size!==rows.length)throw Error('duplicado');
export const SEEDS=Object.freeze(rows);
export const PILOT=Object.freeze(SEEDS.slice(0,8));

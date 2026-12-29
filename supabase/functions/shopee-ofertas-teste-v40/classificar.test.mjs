import assert from "node:assert/strict";
import { classify } from "./classificar.mjs";
const fixtures=[
  [
    {
      "productName": "Kit 2 Fraldas Babysec Ultrasec Tamanho G 32 Unidades Cada | Total 64 Fraldas Descartáveis Infantil",
      "priceMin": "77.8",
      "priceMax": "77.8",
      "offerLink": "https://s.shopee.com.br/teste-fixture"
    },
    64
  ],
  [
    {
      "productName": "Kit 4 Fraldas Babysec Ultrasec Tamanho XXG 28 Unidades Cada | Total 112 Fraldas Descartáveis Infantil",
      "priceMin": "154.9",
      "priceMax": "154.9",
      "offerLink": "https://s.shopee.com.br/teste-fixture"
    },
    112
  ],
  [
    {
      "productName": "Lembrancinha para saída de maternidade, chá de bebê, chá fraldas, chá revelação e outros.",
      "priceMin": "45",
      "priceMax": "45",
      "offerLink": "https://s.shopee.com.br/teste-fixture"
    },
    null
  ],
  [
    {
      "productName": "Fraldas Pampers Tamanho M 40 unidades",
      "priceMin": "40",
      "priceMax": "50",
      "offerLink": "https://s.shopee.com.br/teste-fixture"
    },
    null
  ],
  [
    {
      "productName": "Fraldas Huggies Tamanho G 40 unidades",
      "priceMin": "40",
      "priceMax": "40",
      "offerLink": "https://example.com"
    },
    null
  ],
  [
    {
      "productName": "Kit 2 Fraldas Babysec Tamanho G 32 Unidades Cada | Total 60 Fraldas",
      "priceMin": "77.8",
      "priceMax": "77.8",
      "offerLink": "https://s.shopee.com.br/teste-fixture"
    },
    null
  ],
  [
    {
      "productName": "Fraldas Huggies Tamanho M/G 40 unidades",
      "priceMin": "40",
      "priceMax": "40",
      "offerLink": "https://s.shopee.com.br/teste-fixture"
    },
    null
  ],
  [
    {
      "productName": "Fralda Pampers Tamanho M 40 unidades",
      "priceMin": "40",
      "priceMax": "40",
      "offerLink": "https://s.shopee.com.br/teste-fixture"
    },
    40
  ]
];
for(const [input,expected] of fixtures)assert.equal(classify(input).oferta?.quantidade??null,expected);
assert.equal(classify(fixtures[0][0]).oferta.preco_unitario_brl,1.2156);
assert.equal(classify(fixtures[1][0]).oferta.preco_unitario_brl,1.383);
console.log("10 verificações de classificação passaram");

# V5.9 — diagnóstico do preço mínimo e desconto (homologação)

Em 01/01/2027, foram realizadas somente duas consultas autorizadas à API oficial
Shopee, por `shopId` e `itemId`, usando `productOfferV2` com os campos
`priceMin`, `priceMax` e `priceDiscountRate`. Nenhuma publicação de oferta.

| Produto | Horário BRT | shopId | itemId | priceMin | priceMax | priceDiscountRate |
| --- | --- | --- | --- | --- | --- | --- |
| MamyPoko XG 56 | 19:42:40 | 1050887704 | 22497543307 | 201,75 | 201,75 | 0 |
| Huggies M 92 | 19:43:07 | 1425011876 | 23393576122 | 94,98 | 94,98 | 5 |

As duas respostas foram HTTP 200, com o produto correspondente, sem erro GraphQL.
O diário isolado registra duas reservas e dois resultados. A função de execução
única foi encerrada após as chamadas (HTTP 410) e a credencial efêmera descartada.
O aviso do advisor de RLS sem políticas é intencional: o diário é fechado
aos clientes anon/authenticated, com acesso de serviço limitado a SELECT/INSERT.

## Limitações e decisão

A documentação fornecida por Rafael identifica priceDiscountRate como percentual
de desconto mostrado na página, não como desconto exclusivo do Pix; priceMin e
priceMax são preços mínimo e máximo do produto em moeda local. Não há indicação
de que algum desses campos represente necessariamente o valor final no Pix.
Uma página anteriormente indexada para MamyPoko mostrava 191,67 no Pix e 201,75
em outros meios, mas essa informação não é contemporânea às chamadas. A consulta
direta ao anúncio no navegador exigiu login. Logo, não há comparação simultânea
validada nem evidência para subtrair o percentual novamente do preço mínimo.

Não modificar o preço exibido na V5.8 sem evidência. O preço por fralda deverá usar
a menor condição de pagamento confirmada para a mesma variante e quantidade,
com data e condição explícitas; a validação manual existente permanece. Se não
confirmado, usar o menor preço informado pela API com ressalva de descontos
adicionais, sem inventar desconto. Solicitar esclarecimento à Shopee sobre campos
ou endpoints autorizados de preço final Pix e semântica dos três campos testados.
Não realizar novas chamadas sem autorização. Produção V3.9, CRM, e recursos
preexistentes não foram alterados.

## Testes

171 testes locais concluídos com sucesso, incluindo quatro novos testes da
execução única. Código de diagnóstico e diário são exclusivos da homologação.

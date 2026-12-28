# V4.7 — preparação do catálogo de afiliados
28/12/2026 — módulo privado, independente da interface e do banco. Não é uma integração real da Shopee nem uma autorização para publicar.
 
## Status e bloqueios
- Shopee direta: titular solicitou Open API em 28/12/2026 (protocolo recebido, em andamento). AppID e senha ainda indisponíveis. Portal: https://affiliate.shopee.com.br/open_api. Quando liberada, consultar a documentação oficial autenticada, validar permissões do comparador, condições de preço/estoque, limites, links e identificadores; criar adaptador real somente então. Credenciais exclusivamente server-side; não registrar em GitHub. Nenhum endpoint, assinatura ou campo da Shopee foi presumido.
- Lomadee: canal ativo e acesso de leitura testado pelo titular. Consulta Shopee por fralda não retornou resultados; Drogasmil/Rosário restritas. Awin: aprovações e feeds precisam ser verificados pela frente existente.
- Amazon: avaliar conta e Creators API após aceitação final e vendas qualificadas; revisar licença de conteúdo antes de permitir histórico. Documentação: https://associados.amazon.com.br/creatorsapi/docs/en-us/onboarding/register-for-creators-api e https://associados.amazon.com.br/help/operating/policies.
- Mercado Livre e Magalu: investigar condições oficiais de uso por comparadores e acesso ao catálogo. Não foi confirmada API autorizada de afiliados. Nenhum cadastro ou aceite efetuado nesta etapa.
 
## Contrato interno
O módulo preview.mjs recebe somente registros já estruturados por um futuro adaptador verificado. A lista permissions precisa provir de configuração privada confiável, nunca do cliente ou da oferta. O módulo não verifica a autenticidade dessas permissões nem da origem dos dados; os booleanos são condições necessárias, não evidência independente. Não há adaptador externo, endpoint, gravação, links, chamadas, agendamento ou publicação.
 
Cada registro precisa indicar rede, vendedor/produto/variante, categoria infantil, disponibilidade, condição de preço sem cupom ou requisito, BRL em centavos inteiros, tamanho e unidades explícitos no título e nos campos estruturados, observação UTC e prazo de validade quando disponível. Permissões exigem referência de evidência, data de verificação e vencimento. Janela padrão conservadora de seis horas, configurável até 24h (limites reais do parceiro podem ser menores). O resultado rejeita itens ambíguos e agrupamentos conflitantes, ordena preço unitário sem arredondamento prematuro e mantém publicationAllowed:false incondicionalmente. Não agrupa produtos entre lojas e não cria histórico; filtros conservadores podem descartar itens válidos.
 
## Teste local
node --check catalogo-v47/preview.mjs
node --test catalogo-v47/preview.test.mjs
13 testes unitários com fixtures sintéticas somente em memória passaram em Node 24. Nenhuma oferta registrada. Não houve mudança de main, interface, funções Supabase, tabelas, preços, cobrança ou deploy de Pages.
 
## Liberação futura
1. Confirmar acesso e autorização do fornecedor, incluindo armazenamento/histórico e exibição de preço/imagens em comparador.
2. Implementar adaptador conforme especificação oficial, proteger credenciais, limitar consultas e validar respostas reais em ambiente privado.
3. Conferir precisão, tamanho, quantidade, preço final, estoque, data de atualização e destino comissionado específico. Não clicar em links de afiliado para teste.
4. Somente após validação e autorização específica, propor persistência isolada e integração da interface. Nenhuma oferta sintética pode chegar ao catálogo.

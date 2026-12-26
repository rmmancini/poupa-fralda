# Stripe — integração sandbox

Produto de teste criado por Rafael, identificado por `prod_VsfQvOaxjAu5Yq`. Preço deve ser copiado da tela Stripe (ID `price_...`), em BRL 9,90 por mês. Não copiar chaves para GitHub, HTML ou conversas.

## Configuração segura
- Supabase Edge Function Secrets: `POUPA_STRIPE_TEST_SECRET_KEY` (somente sk_test_ ou rk_test_) e `STRIPE_PRICE_ID` (prioritário, como configurado no painel em 26/12); `POUPA_STRIPE_TEST_PRICE_ID` permanece como fallback se o primeiro não estiver definido. Nenhum valor é exposto.
- A função `poupa-stripe-checkout-teste-v39` exige JWT válido e verifica a sessão em Supabase Auth. O POST autenticado `{"action":"check"}` confere o preço, produto, moeda, periodicidade e sandbox por leitura da API Stripe. Não cria sessão nem registra cobrança.
- POST `{"action":"checkout"}` ainda bloqueado por CHECKOUT_READY=false, mesmo quando as chaves forem configuradas. Não alterar isso até webhook validado, configuração de retorno publicada e autorização expressa para testes de pagamento.
- O código de criação de checkout usa reserva persistente por usuário, idempotência, price fixo, URL de retorno fixa, metadata do vínculo e verificação do hostname e livemode. Tentativas vencidas não são recriadas automaticamente. Liberação de Premium nunca acontece nessa função.
- Testes mock passaram: falta de chave, chave live, autenticação, checkout bloqueado, preço esperado, valor incorreto, reutilização da sessão e rejeição de sessão live. Nenhum pagamento ou chamada Stripe real foi feito.

## Pendente
Webhook autenticado por assinatura Stripe; reconciliação de cobranças e direitos com eventos duplicados, renovações, cancelamentos, expiração, reembolsos e disputas. Interface de checkout e atualização de status; portal de cliente e todos os testes de ponta a ponta. Não promover a versão oficial.

## Atualização de 26/12 — verificação de configuração
- Checkout e webhook usam o mesmo Price ID vindo dos secrets; a API de sandbox deve confirmar o produto, R$ 9,90, BRL, recorrência mensal, livemode=false. A presença e o formato da chave de teste e do signing secret foram validados no runtime. O Price ID resolvido ainda tem formato inválido, então não houve leitura validada do preço nem sessão de checkout.
- Interface de assinaturas adiciona verificação autenticada de preço, com botão de checkout bloqueado até a confirmação do webhook. O retorno do Stripe não libera acesso. Testes Node do alias, fallback, modo live negado, preço errado e checkout bloqueado passaram, assim como os testes anteriores do webhook.
- Corrigir `STRIPE_PRICE_ID` no Dashboard (copiar somente o ID do Price de teste), validar leitura autenticada, confirmar entrega assinada do Stripe e publicar a página isolada antes de liberar checkout de teste. Não modificar a branch main nem habilitar pagamentos reais.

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

## Nova validação de 26/12
- API Stripe confirmou preço de teste R$ 9,90 BRL/mês, produto, preço ativo e recorrente. Webhook registrado e habilitado, com todos os eventos necessários. Autoteste do HMAC aceitou assinatura válida e rejeitou inválida.
- Checkout hospedado sandbox criado e pago com cartão de teste e e-mail fictício, sem vínculo com conta de produção. A API confirmou sessão completa, pagamento pago e assinatura ativa; assinatura fictícia cancelada. Os eventos checkout.session.completed, invoice.paid, customer.subscription.updated, customer.subscription.deleted chegaram ao banco e foram marcados ignored por falta de vínculo, corretamente. Não houve concessão indevida de Premium.
- Testes SQL de concessão, expiração, cancelamento/reembolso, idempotência, isolamento de duas contas e negação de escrita por cliente passaram com rollback. Nenhum direito ou intenção permanente criado.
- Checkout autenticado exige chave exclusivamente de teste, preço validado, flag POUPA_STRIPE_TEST_ENABLE_CHECKOUT=true e página isolada publicada com marcador esperado. A página de teste usa armazenamento auth próprio; só lê o status da assinatura e inicia checkout, não acessa compras ou funções de produção.
- A branch de testes prepara publicação da nova rota /assinaturas-v39/ mantendo arquivos oficiais copiados byte a byte de main. Nenhuma alteração em main; uma publicação posterior sem essa rota poderá removê-la. Não habilitar cobrança real. Passo restante: validar o checkout e a concessão do Premium em uma conta autenticada de teste após ativar flag e publicar rota.

## Gestão da renovação — sandbox
- Checkout autenticado agora permite cancel_renewal e resume_renewal. O usuário não fornece IDs: o servidor resolve a intenção, sessão e assinatura da conta autenticada, verifica vínculo, preço, moeda, modo teste e status na Stripe antes de atualizar apenas cancel_at_period_end. Sem prorrateio e sem alteração direta do direito Premium.
- Cancelar a próxima renovação mantém acesso pelo período já pago. Reativação antes do fim do período restaura a próxima renovação. Webhook assinado é o único responsável pelo direito efetivo. A interface usa confirmação explícita e consulta status no banco.
- Testes Node passaram para cancelamento, repetição, reativação, ausência de autenticação, IDs injetados, conta errada, modo live, preço divergente, cancelamento personalizado e assinatura inexistente. A prova ponta a ponta com a conta autenticada fica pendente do clique do assinante; não foi alterada sua assinatura durante a implementação.


## Regressão do ciclo mensal — 26/12
- Contratação, cancelamento e reativação foram confirmados ponta a ponta pelo assinante e pelo status persistido. A assinatura de teste permanece ativa, com valor de R$ 9,90 e vigência até 26/01/2027.
- A suíte Node do webhook passou com HMAC e respostas fictícias da Stripe/Supabase: renovação com nova fatura e cobrança verificadas, extensão da vigência, falha preservando somente o período pago, expiração, recuperação após pagamento, evento antigo fora de ordem, duplicidade e valor de renovação incorreto. O relógio avançou somente no processo de teste; não houve nova transação na Stripe.
- Teste somente leitura no banco confirmou a RPC de status para a conta ativa e para um identificador fictício sem assinatura, bem como o isolamento RLS. A conta atual e as tabelas oficiais não foram modificadas.
- Pendente: ciclo mensal real no sandbox Stripe usando uma conta de teste separada e um relógio de teste, com observação dos webhooks autênticos. Não avançar relógio ou modificar a assinatura atual, nem usar chaves de produção. A data do relógio Stripe não altera a data real do servidor; a verificação de vigência futura precisa levar isso em conta. Uma simulação não vinculada ao checkout deve ser ignorada pelo webhook e não constitui prova de concessão do Premium.


## Validação da Stripe com relógio de teste — 26/12/2026
- Sem login remoto ou alteração da autenticação Stripe: um diagnóstico temporário isolado usou somente o secret de sandbox existente e verificou o produto, price, BRL 990, mês e livemode=false antes de qualquer operação. A autorização era limitada a essa simulação e tinha expiração. Nenhum ID de conta autenticada do Poupa Fralda foi usado. Nenhuma credencial Stripe ou Supabase foi retornada.
- Cliente fictício criado no relógio Stripe com assinatura ativa e primeiro pagamento de 990 centavos; relógio avançado para o ciclo seguinte, que gerou fatura de renovação de 990 centavos paga automaticamente. Após trocar somente o método fictício para cartão de teste que falha depois de anexado, o ciclo seguinte gerou fatura aberta de 990 centavos, 0 pagos, 1 tentativa e assinatura past_due.
- Webhooks autênticos identificados na própria Stripe e confirmados individualmente no Supabase: 2 invoice.paid, 4 customer.subscription.updated, 1 invoice.payment_failed, 1 customer.subscription.deleted. Todos os oito registrados como ignored, corretamente, pois o cliente não tem vínculo com conta/checkout do Poupa Fralda. Essa simulação prova faturamento do sandbox, entrega e isolamento dos webhooks, não a concessão/revogação ponta a ponta de uma conta real de teste num relógio acelerado. Essa lógica permanece coberta pelos testes Node e SQL e o checkout inicial/cancelamento/reativação foram confirmados anteriormente pelo assinante.
- Assinatura fictícia cancelada e confirmada na API. Função temporária poupa-stripe-clock-teste-v39 substituída por resposta 410 sem acesso ao Stripe e com JWT exigido; chamada anônima rejeitada (401). Sem mudança nas funções de checkout/webhook, sem modificação da branch main, sem nova assinatura vinculada; consulta final confirmou uma única conta de teste Premium ativa, BRL 990, vigente até 26/01/2027.
- Próximo passo: aplicar a verificação de direitos em cada funcionalidade Premium na interface e no backend do ambiente isolado, sem alterar a versão oficial.


## Primeiras funcionalidades com autorização Premium — 26/12
- A rota isolada /assinaturas-v39/ recebe a aba Ofertas e Meu plano, três ofertas fictícias gratuitas com preço unitário/total e divulgação Premium para o usuário gratuito. Para usuários Premium, histórico de seis consultas, média anterior, alta/baixa percentual e calculadora de economia por quantidade.
- RPC public.poupa_premium_teste_v39_insights(text,integer) é SECURITY INVOKER, somente leitura, exige auth.uid() e plano Premium vigente no servidor a cada chamada; anon/PUBLIC sem EXECUTE. Sem valor de assinatura decidido pelo cliente; dados exclusivos retornados pelo servidor, sem acesso ao catálogo ou histórico oficiais.
- Teste SQL somente leitura confirmou retorno e cálculos para a conta Premium, negação a usuário não assinante e sem UID, restrição anon e validação de entrada. Teste Node da UI confirmou divulgação para gratuito, exibição Premium, negação do servidor, troca de conta e vencimento. A UI apaga resultados ao sair, trocar sessão, vencer o acesso ou atualizar status. Histórico/valores são fictícios; alertas, estoque, histórico real, notificações e sincronização não foram migrados.
- A configuração de publicação valida a interface e roda o teste Node antes de enviar. O deploy copia os arquivos oficiais byte a byte. O teste final com interface autenticada no celular ainda depende da validação pelo usuário; não usar a prévia /planos-v39/ como controle de direitos.


## Alertas e estoque — ambiente de testes
- Nova aba Organizar e atalho para alerta em cada oferta. O alerta salva preço-alvo por fralda, compara-o aos preços fictícios e indica se o objetivo foi atingido. Não envia push/email nem monitora preços em segundo plano.
- Estoque por tamanho RN–XXG, saldo informado, consumo diário e margem de reposição. A projeção utiliza o dia local (America/Sao_Paulo), desconta o consumo médio por dias desde a última atualização, calcula saldo/dias restantes e data estimada de término. É estimativa, não medição automática.
- Duas novas tabelas exclusivas de teste referenciam o usuário autenticado; RLS exige titularidade e assinatura vigente para select, insert, update e delete, inclusive acesso direto pela API. RPC SECURITY INVOKER também exige a assinatura vigente a cada chamada. Dados são persistidos no banco de teste (não localStorage); permanecem armazenados quando o acesso é perdido, porém não consultáveis sem Premium.
- SQL com rollback validou CRUD, cálculo, verificação do preço-alvo, negação anônima/gratuita, propriedade e isolamento entre contas e entradas inválidas. Contagem após rollback: 0 alertas, 0 registros de estoque; a conta Premium existente permaneceu ativa. Nenhum alerta de segurança relacionado às novas tabelas/RPC no advisor. Testes Node da interface anterior e nova passaram, incluindo mudança de sessão e expiração. A conferência visual autenticada no celular fica com Rafael.
- Sem tocar nas tabelas e funções oficiais, sem pagamentos reais, sem serviços pagos. Publicação isolada via workflow que copia os arquivos oficiais byte a byte e executa ambos os testes.


## Painel de economia e central de avisos — ambiente de testes
- Aba Painel: economia estimada no mês e acumulada, valor gasto, histórico de seis meses e registro/exclusão de compras simuladas. Preços de três ofertas e referências anteriores são fictícios; não há lançamentos financeiros nem integração com histórico oficial.
- Central reúne metas de preço atingidas e estoque abaixo da margem a partir dos dados de teste já armazenados; avisos lidos persistem por conta. Atualização ao abrir/recarregar o painel, sem monitoramento em segundo plano nem push.
- Novas tabelas isoladas de compras e avisos lidos com RLS por titularidade e Premium vigente; RPC SECURITY INVOKER com autorização no servidor e registros idempotentes. Migração corretiva resolve alias da consulta mensal. SQL com rollback e três testes Node passaram; após rollback, nenhuma compra ou leitura foi gravada e os alertas, estoque e assinatura existentes foram preservados. Advisor não retornou apontamento referente aos novos objetos.
- Apenas sandbox: conferência visual autenticada pelo usuário pendente. Nenhuma cobrança real, nenhum serviço pago, sem alteração das interfaces oficiais.


## Push Premium e sincronização em primeiro plano — ambiente de testes
- Manifest e service worker com escopo exclusivo /assinaturas-v39/, inscrição por aparelho somente após permissão voluntária. iPhone requer abertura pela Tela de Início. Notificação genérica de teste, sem dados de compras, preços ou usuário na tela bloqueada.
- Edge Function poupa-push-premium-teste-v39 verifica JWT, identidade, Premium vigente e endpoint de provedor permitido; usa chave VAPID de teste existente somente no servidor. Inscrições e taxa em tabelas separadas, acesso exclusivo service_role; RLS sem políticas para clientes é intencional e verificado por privilégios SQL. Não há acesso a endpoints/chaves por anon/authenticated. Limite cinco tentativas por conta/dia, um teste e um disparo automático por aparelho/dia, deduplicação de condições ativas; entrega falha não é repetida automaticamente no mesmo dia. Disparo consulta avisos não lidos da RPC autenticada, sem texto arbitrário do cliente.
- Atualização do painel em primeiro plano a cada ~60 segundos, ao voltar à página ou sob demanda; campos de formulário são preservados na atualização automática. Auto push verifica condições apenas com painel aberto e consentimento no aparelho. Não foi instalado pg_cron/pg_net (ausentes no projeto compartilhado), não existe agendamento em segundo plano.
- Testes Node de UI e backend com push simulado passaram, usando mocks sem enviar a aparelhos reais; chamada HTTP anônima real recebeu 401; tabelas de dispositivos e taxa vazias, uma assinatura ativa preservada. Entrega real e sincronização entre dois aparelhos logados dependem da validação de Rafael. Nenhuma alteração nas funções oficiais nem serviço pago.


## Avisos com aplicativo fechado — sandbox
- Consentimento separado por aparelho, nulo por padrão, incluindo inscrições existentes. A interface permite ativar e desativar; os avisos de primeiro plano continuam independentes.
- RPC service-role-only seleciona condições de teste não lidas e não enviadas com Premium vigente, consentimento, orçamento diário e chaves estáveis iguais às da central. Máximo oito candidatos por execução; reserva atômica por aparelho e limite de cinco tentativas por conta/dia compartilhados com primeiro plano. Notificação genérica, sem informações privadas. Sem extensão cron/pg_net, sem acesso a dados oficiais.
- Edge Function separada autentica JWT OIDC GitHub (assinatura, emissor, audiência, IDs fixos do repositório e proprietário, branch, workflow, visibilidade e tipo de evento). Execuções push/manuais somente simulam; schedule envia. Workflow usa runner padrão de repositório público, sem segredo persistente e sem logar tokens. Periodicidade proposta horária, sujeita a atraso pelo GitHub. OIDC real e entrega após opt-in precisam ser confirmados.
- SQL com rollback validou consentimento, leitura, duplicação, limite e expiração; acesso anon/authenticated à RPC negado. Teste Node simula assinatura e origem do token, modo dry-run, execução sem candidatos e rejeição de endpoint. HTTP anônimo real retornou 401. Testes de consentimento UI e regressões passaram.

- Validação real do GitHub: primeiro dry-run retornou 500 por falta de SELECT do service_role em três tabelas de teste. A migração corretiva concede somente SELECT a esse papel, sem abrir acesso a usuários. Reexecução do workflow concluída com sucesso; consulta service_role retornou zero candidatos sem opt-in, interface publicada conferida. Entrega agendada no iPhone segue pendente até opt-in e novo evento.

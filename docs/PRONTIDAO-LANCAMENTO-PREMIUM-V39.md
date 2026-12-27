# Auditoria de prontidão — Poupa Fralda Premium V3.9
Data: 26/12/2026 (Brasília). **Status: sandbox validado parcialmente; lançamento real bloqueado.**
Nenhuma cobrança live, nenhum novo serviço pago, sem alterar os arquivos oficiais ou dados de produção.

## Planos propostos na prévia existente
| Funcionalidade | Gratuito | Premium R$ 9,90/mês | Evidência / pendência |
|---|---|---|---|
| Catálogo, comparação, filtros e preço unitário | Sim | Sim | Prévia de catálogo real; sandbox usa três ofertas fictícias. Integração isolada com catálogo real pendente. |
| Guia de tamanho, links e WhatsApp | Sim | Sim | Presentes na prévia completa; regressão de interface final pendente. |
| Histórico de compras e favoritos | Sim | Sim | Prévia completa; preservar histórico real e validar persistência/isolamento na candidata integrada. |
| Atualização de preços | Sim | Sim | Limites e fonte/custo de atualização ainda não definidos para lançamento. |
| Histórico de preços, gráfico e alta/baixa | Não | Sim | RPC e UI sandbox aprovados com preços fictícios; histórico real pendente. |
| Alertas de preço-alvo | Não | Sim | Persistência e condição fictícia validadas; fonte real e atualização pendentes. |
| Estoque e reposição | Não | Sim | Estimativa de estoque por tamanho validada; perfis e migração integrada pendentes. |
| Painel/calculadora de economia | Não | Sim | Cálculo e registros simulados aprovados; conciliar com histórico real sem duplicar compras. |
| Recomendações de economia | Não | Sim | Prévia completa; ligar ao controle Premium e validar recomendações com dados reais. |
| Central de avisos e sincronização | Não | Sim | Persistência, polling, push em primeiro plano e fundo (disparo único real) validados; sincronização entre dois dispositivos e cron real pendentes. |
| Ocultar anúncios internos Premium | Não | Sim | Prévia e sandbox possuem divulgação; validar na interface integrada. |

## Evidência da revisão
- 9 suítes Node executadas sobre arquivos da branch: todas PASS. Incluem configuração/price/test mode, cancelamento/reativação, webhook HMAC, renovação, falha, expiração, recuperação, evento antigo, duplicação, reembolso, disputa e conta errada; UI/RPC de insights, estoque, alertas e dashboard; push, consentimento e OIDC simulado.
- 4 Edge Functions em funcionamento idênticas ao código da branch, sem literal de chave privada encontrado (não equivale a auditoria completa de segredos). Checkout/push exigem JWT; webhook e worker OIDC exigem verificação própria.
- Consulta read-only: 9 tabelas isoladas com RLS, nenhuma permissão anon; entitlement sem insert/update/delete pelo cliente; eventos, intents, push/rate exclusivos do servidor; RPCs privilegiadas sem execute de anon/authenticated e SECURITY INVOKER. 1 assinatura ativa de R$ 9,90 BRL, zero divergências, 17 eventos contabilizados, 1 aparelho consentido. Advisor informa ausência de políticas nas tabelas server-only, deliberada, sem permissões de cliente.
- Chamadas HTTP reais anônimas de status, insights, manage, dashboard, candidatos, checkout, push e background retornaram 401; webhook sem assinatura retornou 400. Não foram feitas cobranças ou operações de escrita.
- Arquivos publicados index.html, admin.html e manifest.webmanifest correspondem ao main; sandbox publicado corresponde à branch (desconsiderando somente quebra de linha final). A prévia /planos-v39/ usa planPreviewPremium local e dados reais; não é segurança de assinatura. O sandbox /assinaturas-v39/ usa autorização no servidor e dados simulados. **Não copiar a prévia para produção como está.**
- Stripe: compra de teste, cancelamento, reativação e push com app fechado confirmados por Rafael. Relógio de teste Stripe validou renovação e falha com cliente sem vínculo; não provou renovação ponta a ponta de conta autenticada. As regras de renovação/reembolso/disputa foram testadas por mocks/SQL, não por transações reais.
- Agendamento GitHub horário: conexão OIDC dry-run e disparo único validado com 1 envio/0 falhas. Até esta revisão não observado cron real no head consultado. A entrega sob demanda não prova a pontualidade do agendamento.

## Portões de lançamento, em ordem
1. **Candidata integrada isolada:** levar catálogo real somente leitura e recursos gratuitos da prévia para uma nova rota/branch, mantendo usuários, compras e dados Premium de teste separados; substituir completamente o toggle local pelo status/RPC do servidor. Sem misturar dados reais da conta com compras simuladas.
2. Definir fonte gratuita legítima de catálogo e limites de atualização; testar ofertas, filtros e links reais. Nunca disparar volume que gere custos. 
3. Conectar histórico de preços e economia a snapshots reais e histórico de compras, preservar dados existentes, definir como perfis e recomendações funcionam. Fazer teste em dois dispositivos e revisão funcional acessível no celular.
4. Testar conta gratuita, Premium ativo, cancelamento, expiração, renovação vinculada, reembolso/disputa, isolamento e regressão do app oficial; observar ao menos uma execução cron real. Conferir consentimento e revogação por aparelho.
5. Preparar plano de rollback, revisar privacidade, termos de assinatura/cancelamento, procedimentos de suporte e exclusão de conta. Validar limites dos planos gratuitos; sem contratação automática.
6. Somente após aprovação explícita de Rafael: decisão sobre ambiente real, preço/produto/webhook live e publicação oficial. **Não habilitar cobranças reais nesta etapa.**


## Integração fase 1 — 27/12/2026
- Rota /assinaturas-v39/ mantém login e autorização Premium do servidor; agora mostra catálogo de dados reais já coletados, com filtros de tamanho/tipo/marca/loja e ordenação por unidade/pacote/data. Os cards de laboratório ficaram em seção explicitamente simulada, sem ligar os preços reais a alertas, compras ou economia fictícios.
- Edge Function separada poupa-catalogo-teste-v39, JWT e getUser obrigatórios, somente SELECT no cache de pesquisas previamente validado, sem requisição a lojas, sem novas coletas, sem ler dados de contas ou alterar tabelas oficiais. Retorna até 500 itens de coletas de até 48 horas, valida tamanho, tipo, números, links HTTPS, deduplicação e timestamps. Client valida novamente, marca validade, não inventa dados e não guarda cache entre contas.
- No momento da revisão, banco tinha 1 coleta elegível em cache, 7 itens M descartável, todos vencidos; nenhum preço atual garantido. A role do servidor confirmou leitura. Teste HTTP anônimo retornou 401; dois novos testes mock de catálogo, filtros, ordenação básica, expiração e isolamento passaram, junto com as regressões da interface Premium. Login autenticado e renderização no celular aguardam validação do assinante.
- Pendente: guia de tamanho e favoritos/histórico isolados, conectar histórico/alertas/economia aos dados reais, definir estratégia de atualização gratuita e observar agendamento real. Sem cobrança live nem mudança na versão oficial.


## Integração fase 2 — 27/12/2026
- Favoritos do catálogo real salvam uma referência identificada por SHA-256 (URL, tamanho, tipo, unidades), com preço e data coletados; remover é possível no card ou na aba Histórico. Não implica preço atual. Histórico gratuito oferece registro manual de data, produto, loja, tamanho, unidades e valor efetivamente pago, com valor por unidade, listagem dos 200 registros mais recentes e exclusão confirmada. Atalho de oferta preenche somente produto/loja/tamanho/unidades; não utiliza preço antigo como valor pago. Nenhuma compra é acionada.
- Duas tabelas exclusivas de teste, poupa_favoritos_gratis_teste_v39 e poupa_compras_gratis_teste_v39, RLS por usuário autenticado e sem exigência Premium. Sem SELECT/INSERT/DELETE de anon; sem UPDATE pelo cliente; idempotência no retry por UUID. Não importam ou leem a tabela oficial compras, não alimentam a economia simulada, e não alteram assinatura. Formulário e leitura de dados são limpos ao trocar conta/sair. Favoritos são snapshots e ainda não sincronizam automaticamente enquanto página fechada.
- Guia de tamanho reutiliza referências Pampers/Huggies existentes na prévia, sem guardar ou enviar o peso; seleção aplica filtro do catálogo, faixas são orientativas e variam por linha. Sem dados infantis persistidos.
- SQL em transação com rollback validou conta gratuita, duplicidade, data futura, leitura/escrita/exclusão cruzada, exclusão titular. Após rollback 0 favoritos, 0 compras; uma assinatura Premium ativa. Advisor sem alerta das duas tabelas. REST anônimo retornou 401 em ambas. Novo teste Node valida favoritos, compra idempotente, guia, data, logout; demais testes anteriores aprovados. Conferência autenticada no aparelho pendente.
- Próxima etapa: vincular histórico de preços/alertas/economia ao catálogo real, com baseline verificável, sem usar preços vencidos como novos sinais e sem modificar versão oficial.

# Assinaturas — ambiente de teste

Branch `assinaturas-v39-teste` não publicada. O ambiente aprovado `planos-v39-preview` permanece inalterado. Não promover a branch para produção: ainda não há processamento de pagamentos nem autorização dos recursos Premium de nuvem e dos limites por plano.

## Implementado
- Supabase: tabela isolada `poupa_premium_teste_v39_entitlements`; RLS e GRANT permitem ao usuário autenticado ler somente a própria linha, sem escrever. O serviço autorizado poderá atualizar a tabela após validar o provedor. Sem assinaturas registradas.
- RPC invoker `poupa_premium_teste_v39_status`: deriva plano de estado e intervalo pago. Preço de referência R$ 9,90 BRL/mês. Sem assinatura, pendência inicial, revogação ou período vencido: gratuito. Cancelamento de renovação, ou falha de renovação, preserva somente período efetivamente pago. Reembolso/contestação bloqueia. Não existe "Premium" por retorno do checkout.
- Teste SQL transacional validou os estados, expiração, isolamento entre 2 contas, negação de escrita e RPC anônima. Todos os registros temporários revertidos.
- Frontend de preparação consulta o RPC ao entrar/reabrir a página/atualizar status; falha de consulta bloqueia o acesso; simulação removida. Checkout desativado. Sincronização de produção desabilitada. A verificação na interface é apenas apresentação, não autorização de recursos remotos.
- O teste do JavaScript em mock verificou gratuito/Premium, anúncio, vencimento, pendência, erro de rede, troca de conta e botão desativado. Sem teste funcional no iPhone.

## Próximas etapas (após seleção do provedor)
1. Configurar conta do titular e ambiente sandbox; criar produto/preço recorrente fixo 990 BRL. Nenhuma chave secreta no GitHub, HTML ou chat.
2. Checkout hospedado iniciado por Edge Function autenticada, vinculado ao UUID do usuário e a registro interno de intenção de compra. Evitar múltiplas assinaturas simultâneas. Redirecionamento não concede acesso.
3. Webhook verifica assinatura criptográfica e modo sandbox, recupera dados oficiais do provedor, confere valor/moeda/recorrência/identidade, trata eventos idempotentes, concorrência e ordem de entrega. Atualiza entitlement somente após pagamento confirmado, preservando período pago em cancelamento da renovação. Reconciliar falhas, disputas e reembolsos.
4. Implementar portal autenticado de gestão e cancelamento. Testar renovação, recusa, cancelamento, duplicação, assinatura inválida, disputas, expiração e alternância de conta.
5. Aplicar autorização por plano também no backend, em tabelas/funções que servem recursos exclusivos e em limites de busca. Definir os limites e orçamento antes de oferecer buscas adicionais. Preservar dados no downgrade.
6. Validação sandbox ponta a ponta; só ativar cobrança real após autorização, configuração das tarifas, política de cancelamento/reembolso, termos, suporte e teste de publicação separado.

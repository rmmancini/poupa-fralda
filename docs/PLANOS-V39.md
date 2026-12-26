# Poupa Fralda — planos V3.9 (prévia)

**Status:** esta branch é exclusiva da prévia `/planos-v39/`. Não migrar o seletor de simulação para a raiz oficial. Não existe cobrança ou assinatura real nesta versão.

## Planos propostos
- Gratuito: catálogo de ofertas reais, filtros, comparação por unidade/pacote, guia por peso, links de compra, WhatsApp, histórico de compras, favoritos, autenticação, privacidade e atalho PWA.
- Premium: R$ 9,90/mês. Recursos gratuitos mais histórico/gráficos/variação de preços, alertas locais, estoque, perfis, reposição, painel/calculadora/recomendações de economia, central de avisos e sincronização. Sem anúncio interno.
- Consultas externas gratuitas e Premium têm limites a definir após cálculo de custo. Não prometer uso ilimitado; conservar os controles globais já existentes.
- Push automatizado ainda não está disponível; não apresentar como funcionalidade liberada.
- Histórico de preço e alertas são locais nesta candidata. Não apagar dados no downgrade.

## Antes de cobrar
1. Rafael deve escolher e configurar um provedor de assinatura recorrente. Usar checkout hospedado do provedor (não coletar números de cartões na aplicação).
2. Criar/isolar registros de assinatura no servidor. RLS permite ao usuário apenas ler seu status; somente serviço autorizado atualiza a assinatura. Nunca derivar o direito Premium de localStorage, parâmetro de URL ou campo de perfil editável.
3. Implementar checkout autenticado para um preço fixo configurado no servidor, BRL 9,90 mensal. Vincular o identificador externo à conta autenticada.
4. Validar assinatura/webhook do provedor e consultar o estado oficial da cobrança no servidor. Processar eventos idempotentemente; não liberar pelo redirecionamento de sucesso do navegador.
5. Liberar Premium somente quando houver direito válido (estado e vigência confirmados). Tratar renovação, cancelamento, inadimplência, expiração, reembolso e reativação; preservar os dados.
6. Aplicar limites e autorizações no backend, em especial para buscas externas e recursos em nuvem/push. Conservar orçamento global e políticas de segurança.
7. Validar sandbox: checkout, tentativa recusada, webhook inválido/repetido, renovação, cancelamento, mudança de conta e expiração. Definir política de cobrança e suporte antes de ativar pagamento real.

## Prévia
A página começa em Gratuito e permite alternar visualmente para Premium de teste, sem pagamento, sem gravar direitos de assinatura e sem mexer no cadastro real de push. Ela usa o catálogo real e a conta/dados existentes; a alteração de um recurso local ou em nuvem pode afetar dados reais. A versão oficial e a candidata validada são publicadas separadamente.

# CRM Fralda — evolução V2
## V2.0 · primeira rodada
Base auditada: admin.html (CRM V1.6) da branch main. A prévia independente admin-v2-teste.html preserva os módulos e a autenticação originais, altera identidade visual para rosé, verde-petróleo e fundo claro, inclui atalhos de navegação e adapta o layout a dispositivos pequenos. Não altera o painel oficial. As consultas de orçamento, cache e engajamento iniciam em ambiente de teste. Os módulos que já consultam indicadores de produção continuam identificados como leitura. A prévia não disponibiliza alteração de orçamento e limita o cliente a RPCs de consulta e autorização. Não contém dados de clientes inseridos ou exemplos de métricas.
## Validação da rodada
- Sintaxe do JavaScript (node --check): aprovada.
- IDs únicos e links internos: aprovados.
- Teste simulado de autenticação permitida/negada, oito cartões, ambiente de teste e bloqueio de RPC de edição: aprovado. Reproduzir: node tests/crm-v20-static.cjs
- Navegador local: tentativa bloqueada pela ausência do executável Chromium. Validação visual mobile/desktop e autenticação integrada ainda pendentes.
- Nenhuma alteração no Supabase; nenhum deploy oficial, cobrança ou merge.
## Backlog
- V2.0: validar visual e interação no iPhone/desktop; revisar segurança de ponta a ponta e fluxo de preview isolado antes da aprovação.
- V2.1: integrar dados reais de usuários e funcionalidades disponíveis, com período, ambiente e cobertura explícitos.
- V2.2: assinaturas e Stripe sandbox; métricas e MRR somente após verificar a fonte e distinguir testes.
- V2.3: catálogo e Awin, estados de parceiros, cliques e comissões quando confirmados; coordenar contratos com o agente Awin.
- V2.4: marketing, conversão e financeiro, com definições e fontes verificadas.
- V2.5: auditoria, segurança, testes e relatórios. A publicação oficial requer autorização.
## Coordenação
Trabalhar apenas em crm-v2, verificar as branches de desenvolvimento e integração e seus contratos antes de cada alteração. Não aplicar migrações sobre produção, não expor segredos ou dados pessoais, não utilizar serviços pagos. Dados indisponíveis são sinalizados, nunca inventados. Registrar alterações e testes neste arquivo.

## Segunda rodada — prévia navegável
- Criada demonstração offline independente para revisão visual, sem credenciais, rede, SDK externo ou dados reais. Cliente simulado e dados explicitamente fictícios; sintaxe, links/IDs, ausência de recursos externos e renderização dos módulos em DOM simulado aprovados. A demonstração é um arquivo separado disponibilizado ao proprietário, não uma página autenticada.
- Inspecionado o workflow compartilhado Pages. A variante em crm-v2 permanece manual e adiciona /crm-v2/ ao pacote existente, sem alterar main nem teste-v2. Inclui comparação byte a byte dos arquivos oficiais, validação da prévia e execução dos testes já existentes. Não foi disparada; antes de publicar, atualizar a variante caso main tenha mudanças e confirmar autorização para republicar o pacote compartilhado. A URL prospectiva não está validada e não deve ser distribuída como ativa. Nenhuma alteração de configuração de Pages ou Supabase.
- Validação visual real e login autorizado pendentes; teste de navegador local não disponível.

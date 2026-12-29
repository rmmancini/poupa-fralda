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

## Terceira rodada — publicação autorizada (29/12/2026)
- Rafael autorizou explicitamente a alteração apenas do workflow compartilhado na main. Commit 16b987186da89f10fd3631412c89464797f3100b: único arquivo .github/workflows/deploy-interface.yml, 27 adições, nenhuma remoção. Alteração concorrente de sw-prod.js e push V3.9 preservada; nenhum código de interface oficial modificado.
- Workflow fixa a revisão crm-v2 f74f585d92feb7fab52dfdc20fea41e56e040813 até que próxima revisão seja validada. Testes locais de YAML, sintaxe JavaScript e testes estáticos aprovados; GitHub Actions run 52561949259: preparar e publicar concluídos com sucesso, incluindo comparação byte a byte dos arquivos oficiais e testes estáticos CRM. 
- URL publicada e verificada pelo navegador: https://rmmancini.github.io/poupa-fralda/crm-v2/ — título CRM V2.0, ambiente de testes, formulário de acesso restrito. Login real e validação de dados autenticados ainda pendentes; não foram solicitadas credenciais de CRM nem feitas alterações Supabase.
- Coordenação: manter as mudanças CRM em crm-v2; outros agentes não devem sobrescrever o workflow compartilhado. Deploys feitos por workflows de outras branches podem remover a rota de prévia; verificar URL após publicações e coordenar preservação da rota antes de ajustes adicionais. Nenhum horário de agente alterado, nenhum serviço pago contratado.

## Ajuste monetário BRL — 29/12/2026
- Solicitado por Rafael: apresentação em reais. Compras já em BRL permanecem inalteradas; custos originários de USD são convertidos por cotação de venda PTAX do Banco Central, consulta pública sem credenciais ou dados pessoais, com referência explícita e alternativa manual. Sem cotação, valor convertido fica indisponível, nunca rotulado incorretamente. Conversão de referência, não taxa histórica de cada transação; tributos não incluídos. Simulação manual recebe BRL diretamente; CSV financeiro inclui cotação/fonte/data e valores BRL; banco e RPCs USD preservados; orçamento segue somente leitura.
- Revisão 9859aebbbfbcaf014eb2ede300e2656eee50e3e7: testes locais aprovados (sintaxe, autorização simulada, moeda BRL, conversão manual, seleção de cotação recente, nulos, zero e CSV). Cotação online na sessão autenticada ainda não verificada. Pipeline main 837811d16030c3aa742d7a7983d5dc286af86ebf apenas atualiza a revisão fixada do CRM; arquivos oficiais não alterados.

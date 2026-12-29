# Marketing Fralda — Instagram V1 (teste, não publicar)

29/12/2026. Isolado do Farofa, CRM e main. Apenas o novo schema privado `marketing_fralda_ig_v1` e a Edge Function `marketing-fralda-ig-conexao-v1` foram criados. Nenhum cron, job ou chamada de publicação foi ativado. O repositório é público: não versionar tokens, chaves, segredos, credenciais ou dados de clientes.

## Autorização Meta (Rafael)
1. Tornar o perfil do Poupa Fralda profissional, preferencialmente Empresa, e confirmar seu @.
2. Abrir https://developers.facebook.com/apps/ e criar um app para o próprio Instagram, selecionando Instagram API com Instagram Login quando disponível.
3. Adicionar a conta de Instagram como conta autorizada/testadora e aceitar eventual convite na própria conta. Usar o fluxo do painel para gerar um Instagram User Access Token com acesso básico e publicação (conferir nomes exibidos no painel: instagram_business_basic e instagram_business_content_publishing). Não solicitar acesso a mensagens ou anúncios.
4. Guardar o token diretamente nos Edge Function Secrets do Supabase, nunca em chat ou no GitHub. Nomes: MARKETING_FRALDA_IG_ACCESS_TOKEN, MARKETING_FRALDA_IG_USERNAME (sem @), MARKETING_FRALDA_IG_API_VERSION (versão indicada no painel Meta, formato vNN.N), MARKETING_FRALDA_IG_PROBE_KEY (segredo aleatório de pelo menos 32 caracteres, criado localmente).
5. Testar a função no dashboard Supabase com método POST, JWT válido e cabeçalho x-marketing-key igual ao segredo. Resposta esperada: ok=true, read_only=true e username correto. Não registrar o valor dos cabeçalhos. O teste comprova identidade e acesso de leitura; não comprova publicação.
6. Verificar permissões e validade do token no painel Meta. Definir estratégia de renovação antes de habilitar automação, conforme documentação oficial.

## Segurança da fila
Schema sem acesso dos papéis anon, authenticated e service_role. RLS nas duas tabelas, sem políticas públicas. Controle global desligado. Criar rascunho via acesso administrativo; aprovação explícita deve referir-se ao conteúdo, legenda, arquivo imutável e horário. O SQL não é uma interface de aprovação; até que haja interface de aprovação autenticada, somente operador administrativo após consentimento do Rafael pode alterar rascunho para approved. Não delegar essa alteração ao gerador de conteúdo.
O teste SQL foi executado em transação com rollback; estado final: zero registros, publishing_enabled=false.

## V1.1 — pendências antes de qualquer publicação
- Confirmar conexão real, escopos e conta alvo; sem senhas.
- Criar armazenamento de imagem imutável (JPEG HTTPS acessível a Meta no instante da publicação) e testar limites gratuitos.
- Implementar aprovador separado do publicador, com papel de banco restrito e sem acesso ao restante do app; trilha de aprovação e hash de arquivo.
- Implementar worker com validação do perfil, autorização e chave global, claim_due atômico, POST /{ig-id}/media, verificação de status, POST /{ig-id}/media_publish e registro de ID. Em erro ou resposta incerta, marcar review_required; nunca reenviar automaticamente. Revisar via consulta de mídia antes de qualquer reprocessamento.
- Testar com mocks e simulação sem envio; habilitar cron somente após autorização específica, validar fuso America/Sao_Paulo e cotas gratuitas. Inicialmente imagem única; carrosséis, Reels e Stories em versões posteriores.
- Não publicar conteúdo antes de aprovação explícita. Não alterar main, funções do Farofa, CRM, DNS ou outras contas.

Fontes: https://developers.facebook.com/documentation/instagram-platform/content-publishing e https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/

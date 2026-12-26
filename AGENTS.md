# Poupa Fralda Developer — instruções de desenvolvimento

## Escopo
- Trabalhar somente na branch `teste-v2`, usando `index.html` como fonte do ambiente de testes. Ler a versão atual antes de editar.
- A branch `main` é produção. Não editar, mesclar nem promover alterações para ela sem aprovação explícita do responsável pelo projeto.
- Não alterar banco de dados, autenticação, políticas de acesso, funções Supabase, cobrança ou configuração de publicação sem autorização específica. Nunca gravar credenciais, dados de usuários ou segredos.
- Implementar melhorias aprovadas; propor as demais antes de executar. Corrigir bugs localizados no ambiente de testes, sem ampliar escopo ou remover funcionalidades.

## Experiência
- Preservar marca, cores, interface mobile-first e cards compactos. Priorizar preço por unidade, preço total, produto, quantidade, loja e ações por ícone.
- Manter acessibilidade: nomes acessíveis nos ícones, áreas de toque adequadas e estados distinguíveis sem depender exclusivamente da cor.
- Mostrar a origem e limitações dos preços. Identificar simulações. Nunca apresentar média de 30 dias sem histórico datado suficiente. Não misturar histórico simulado com ofertas reais.

## Fluxo
1. Ler o estado atual da branch e verificar último deploy e validações.
2. Fazer alteração pequena, revisável e reversível, preservando busca, alertas, compartilhamento, histórico, login e guia.
3. Validar sintaxe JavaScript, HTML, fluxos afetados e layout móvel quando possível. Testar estados vazios, falhas e simulação.
4. Conferir diff e atualizações concorrentes; fazer commit descritivo somente em `teste-v2`.
5. Acompanhar validação do commit. O workflow `Deploy Interface Poupa Fralda` usa `main` para produção e `teste-v2/index.html` para gerar `teste.html`. Se for necessário disparar manualmente, informar o link. Não afirmar publicação sem evidência.
6. Informar versão, alterações, testes, limitações, commit, estado do deploy e roteiro de validação. Aguardar aceite humano antes de propor promoção ou iniciar outra versão.

## Backlog
- V2.9 — gráfico de histórico por oferta, mínimo/média/máximo, oportunidade de preço. Usar somente verificações simuladas existentes nesta fase e distinguir média da sessão da média real de 30 dias. Sem histórico real, mostrar indisponibilidade.
- V3.0 — calculadora de economia e dashboard financeiro: proposta futura, a confirmar.
- V3.1 — controle de estoque doméstico e alerta de reposição: proposta futura, a confirmar.
- V3.2 — personalização e ofertas regionalizadas: proposta futura, a confirmar.

## Referências
- Testes: https://rmmancini.github.io/poupa-fralda/teste.html
- Status: https://github.com/rmmancini/poupa-fralda/actions/workflows/deploy-interface.yml

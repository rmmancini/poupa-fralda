# Poupa Fralda V4.6 — Lomadee (preparação)
28/12/2026. Validação privada de catálogo, sem deploy, sem banco e sem ofertas na interface. Awin e main intocadas.

## Documentação oficial
- https://docs.lomadee.com.br/api-reference/api-keys
- https://docs.lomadee.com.br/api-reference/affiliate/channels/all
- https://docs.lomadee.com.br/api-reference/affiliate/brands/get
- https://docs.lomadee.com.br/api-reference/affiliate/products/all
- https://docs.lomadee.com.br/docs/affiliates/deep-link

## Ativação
1. Titular cria conta afiliado gratuita, cadastra canal Poupa Fralda (comparador/site) no domínio real e solicita aprovação das farmácias. Confirmar permissões de exibir preços, imagens, histórico e comissionamento.
2. Criar credencial de afiliado somente leitura: channels:read, brands:read, products:read. Não enviar chave pelo chat, não registrar no GitHub. Futuro segredo server-side LOMADEE_API_KEY; não há função publicada nesta fase.
3. Confirmar o UUID do canal e os UUIDs das organizações aprovadas no painel. A API valida canal ativo, rede ativa, sinal de link liberado e consulta apenas IDs explícitos. No máximo quatro organizações e uma página de 25 produtos por organização por execução. Executar somente em ambiente privado, respeitar limites (10 consultas de produtos/minuto; parar em 429/503).
4. Usar preview() com chave obtida de variável segura, UUID do canal e lista de organizações explicitamente aprovadas. Resultado privado, intencionalmente incompleto. Nenhum link é publicado, nenhuma requisição de escrita ou clique, e nenhuma persistência. Preços retornados pela API em centavos; unidade monetária, preço final, condições de oferta e link comissionado específico devem ser validados antes de publicar. Rejeita metadados de preço/estoque, múltiplas variantes e quantidade/tamanho ambíguos; filtro conservador pode excluir ofertas válidas. O sinal de links disponíveis e formato de channel ID precisam ser validados com a resposta real; nenhuma aprovação foi presumida.
5. Depois de teste real aprovado, propor função Supabase e esquema privado isolado para importação/histórico, sem alterar estruturas existentes e com autorização específica.

## Teste
`node --check lomadee/preview.mjs && node --test lomadee/preview.test.mjs`
Sete testes locais passaram, com fixtures sintéticas em memória. Sem chamadas reais; sem ofertas fabricadas no ambiente de testes ou produção.

## Validação real — 28/12/2026
Resultados enviados pelo titular a partir do teste HTTP 200 no painel do Supabase, sem credenciais:
- Canal `PriceComparator` ativo, UUID `2437ebf8-fb92-4fd0-b682-fa228f970d47`.
- Consultas por Drogasil, Droga Raia, Drogaria São Paulo, Drogaria Pacheco não localizaram correspondências exatas; busca ampla não retornou farmácias relevantes, exceto farmácia de manipulação.
- Consulta de amostra por fralda: 25 produtos retornados, incluindo itens irrelevantes. Dois grupos com exemplos de fraldas Pampers/Babysec identificados (15 e 3 candidatos, não validados individualmente).
- `Drogasmil` (`d855f505-7e26-4961-a182-c2139aeadd2c`): `active:false`, `isPublic:false`, `hasRestriction:true`, `hasShortUrls:false`.
- `Drogaria Rosário` (`1fcee90e-562e-455c-97a5-6bdd6d60b589`): mesmos sinais de bloqueio. Campo site da API aponta para Drogasmil; confirmar identidade/destino com a rede antes de usar links.
- **Nenhum dos dois fornecedores está liberado para publicação.** Verificação de aprovação pendente; não inferir recusa nem criar links/armazenar ofertas. Orientar titular a verificar os programas no painel Marcas e solicitar esclarecimento ao suporte Lomadee sobre comparadores e ativação de parceiros. Nenhum dado de ofertas gravado, nenhum pedido de afiliação efetuado.
- Diagnóstico no Supabase `lomadee-teste-conexao` v6, JWT habilitado e segredo dedicado; modos channels, brands, discover, catalog-check, partner-check. Testes locais: 10 função + 8 preview, aprovados; conexão e resultados acima confirmados pelo titular. Nenhuma alteração em main ou no banco.

## Shopee via Lomadee — validação do titular
- Painel mostrou Shopee identificada e canal Poupa Fralda entre os aprovados; titular gerou link geral comissionado e informou sua geração. Link não foi aberto ou registrado no código para evitar cliques de teste.
- API: organização `124df9f6-2449-4bf5-ae80-dfc1fac6d46a`, nome Shopee, ativa, canal correspondente, sem restrição explícita, link encurtado reconhecido. Campo site retornou valor sem host comercial válido; não usar para validar destino de ofertas.
- Teste real `shopee-check` via painel: `ok:true`, `catalogQueried:true`, `rawCount:0`, `matchingOrganizationCount:0`, `samples:[]`, `publicationAllowed:false`. Consulta oficial filtrada por organização, fralda e disponibilidade; zero resultados nessa consulta, não prova ausência de todo catálogo Shopee.
- Próximo passo: conferir Produtos/Ofertas na Lomadee e solicitar acesso ao catálogo, ou integrar API oficial direta do programa Shopee após autorização e liberação. Nenhuma oferta publicada. Função diagnóstica v8: 12 testes locais aprovados. Main e banco preservados.

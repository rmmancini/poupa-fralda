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

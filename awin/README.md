# Integração Awin V4.0–V4.5

Branch isolada derivada de teste-v2. Não mesclar em main sem validação.

## Estado confirmado
- Esquema privado awin_teste_v40: parceiros, catalogos, ofertas, historico_precos, sincronizacoes.
- Auditoria 2026-12-27: RLS ativo e SELECT negado a anon/authenticated nas cinco tabelas.
- Última consulta Awin fornecida pelo administrador: seis pendentes, zero aprovados; não representa consulta atual.
- Função awin-gestao-parceiros: consulta validada pelo administrador; execução direta pelo conector indisponível.

## Próximos passos
Validar acesso server-side ao esquema sem expor credenciais; confirmar documentação e disponibilidade dos feeds; implementar importação idempotente, classificação conservadora, histórico e links comissionados; testar antes de ativar sincronização. Não cadastrar ofertas fictícias nem alterar main.

## Auditoria 2026-12-28
- Registros Supabase: Carrefour, Drogaria Catarinense, Drogaria Venancio, Farmácia Preço Popular, Pague Menos e Panvel ainda marcados pending (consulta de 27/12 às 13:55 BRT, não é confirmação ao vivo).
- 0 catálogos, ofertas, históricos e sincronizações; RLS e bloqueio SELECT anon/authenticated confirmados nas cinco tabelas.
- API oficial de descoberta publicada em dezembro: https://help.awin.com/apidocs/search-products. Para feeds CSV, a chave de feed é distinta da chave do Publisher API: https://help.awin.com/developers/docs/downloading-a-list-of-your-product-feeds.
- `preview.mjs` consulta somente programas joined, busca por anunciante, exige BRL/pt_BR, produto novo em estoque, marca, quantidade/tamanho inequívocos e link comissionado do anunciante e publisher corretos. Rejeita produto agregado de várias lojas, sem link rastreável, adulto, kit ambíguo ou dados insuficientes. Limita páginas por consulta e não grava dados.
- `node awin/preview.test.mjs` executado localmente com sucesso (fixtures em memória, nenhuma oferta fictícia gravada nem acesso externo). Commit dos testes 0ab4d460cb47053ea6f9ef4dec702854fbd452a4.
- Não houve consulta ao vivo com token Awin: conector Supabase não expõe execução das Edge Functions; a função existente exige segredo de teste. Nenhuma nova função publicada, sem mudanças em main ou tabelas. Próximo passo: revalidar joined e acesso a produtos no painel/endpoint autorizado, depois validar persistência transacional e histórico antes de qualquer importação real.

# Integração Awin V4.0–V4.5

Branch isolada derivada de teste-v2. Não mesclar em main sem validação.

## Estado confirmado
- Esquema privado awin_teste_v40: parceiros, catalogos, ofertas, historico_precos, sincronizacoes.
- Auditoria 2026-12-27: RLS ativo e SELECT negado a anon/authenticated nas cinco tabelas.
- Última consulta Awin fornecida pelo administrador: seis pendentes, zero aprovados; não representa consulta atual.
- Função awin-gestao-parceiros: consulta validada pelo administrador; execução direta pelo conector indisponível.

## Próximos passos
Validar acesso server-side ao esquema sem expor credenciais; confirmar documentação e disponibilidade dos feeds; implementar importação idempotente, classificação conservadora, histórico e links comissionados; testar antes de ativar sincronização. Não cadastrar ofertas fictícias nem alterar main.

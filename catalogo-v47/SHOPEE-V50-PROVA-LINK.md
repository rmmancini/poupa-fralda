# Prova de geração do link Shopee — V5.0, 01/01/2027

- Autorização: uma única chamada real de geração de link; produto substituto aprovado.
- Produto de teste: Pampers Pants Ajuste Total M, 84 unidades, Panvel Farmácias. O anúncio foi conferido no site antes do teste.
- Edge Function nova, isolada: shopee-short-link-teste-v50-once; JWT exigido no gateway e prova de capacidade temporária com hash e expiração. O token bruto não foi persistido no repositório nem na função e foi descartado após a requisição.
- Diário: poupa_shopee_short_link_teste_v50_journal (RLS habilitada, sem permissões de leitura ou escrita para anon/authenticated, inserção restrita ao serviço; ausência de políticas é deliberada). PK de claim garante uma única reserva mesmo com concorrência ou interrupção. Nenhuma chamada adicional liberada.
- 09:13 BRT: exatamente uma reserva, um resultado, HTTP 200, mutation generateShortLink bem-sucedida. Link HTTPS gerado e redirecionamento validado para o mesmo anúncio, com parâmetros de afiliado no destino.
- Nenhuma compra, conversão ou comissão comprovada. Nenhum candidato adicionado ao catálogo V5.0, nenhuma oferta publicada, nenhuma alteração em produção, outras funções, CRM ou credenciais existentes.
- 98 testes locais aprovados (6 novos de execução única). O ensaio reproduzível está no módulo e testes adjacentes; a configuração de capacidade temporária de execução não faz parte do repositório. Não reiniciar ou reutilizar a função para novas chamadas.
- Passo seguinte proposto: importação de catálogo isolada com validação dos campos, deduplicação e cache; novas chamadas dependem de autorização. Links de afiliado não serão considerados comprovadamente comissionados até evidência de conversão atribuída.

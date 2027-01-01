# V5.8 — menor preço por meio de pagamento (homologação)

- Regra: menor preço comprovado para a mesma variante e quantidade, em reais, entre os meios de pagamento efetivamente conferidos, inclusive Pix. Custo unitário = preço total do pacote / quantidade. Frete excluído.
- O menor preço e seu(s) meio(s) aparecem em destaque; o valor da API V5.7 permanece como referência sem identificação de moeda, sem custo unitário provisório. Preço alternativo conferido é exibido quando diferente. Um único valor não afirma ser o mínimo de todos os meios.
- Nesta etapa, apenas conferência manual na tela para os oito candidatos retornados. Nenhum desconto fixo/presumido, preço fictício, cashback, cupom pessoal ou obrigatório. Sem persistência: atualizar, recarregar resultados ou sair elimina os valores manuais; catálogo anterior V5.6 preservado.
- Nenhuma chamada nova à Shopee; leitura do journal V5.7 pelo endpoint já existente. Nenhuma alteração Supabase, produção, CRM ou contratação.
- A Central de Ajuda da Shopee confirma desconto Pix em itens elegíveis, exclusivo do meio de pagamento: https://help.shopee.com.br/portal/4/article/197770
- Automação pendente da descrição oficial dos campos de price, priceMin, priceMax, priceDiscountRate e eventual preço por pagamento, seguida de autorização para teste específico. Não pressupor que priceMin representa Pix; diferenças entre variantes e cupons também precisam de tratamento.

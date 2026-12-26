# Webhook Stripe sandbox V3.9
Endpoint: https://opiwcoxnsttvdbsjcqnz.supabase.co/functions/v1/poupa-stripe-webhook-teste-v39

## Configuração
Stripe sandbox, eventos da própria conta, **snapshot v1**. Eventos: checkout.session.completed, invoice.paid, invoice.payment_failed, customer.subscription.updated, customer.subscription.deleted, charge.refunded, charge.dispute.created, charge.dispute.updated, charge.dispute.closed, credit_note.created.

Copiar a signing secret iniciada por whsec_ diretamente para o Supabase Edge Function Secret POUPA_STRIPE_TEST_WEBHOOK_SECRET. Não colocar valores secretos no GitHub, HTML ou chat. O endpoint exige assinatura HMAC-SHA256, tolerância de 300 segundos, livemode=false e consulta de objetos na Stripe com chave de teste e API version 2024-06-20.

## Validação
- Vínculo exclusivo com checkout previamente salvo e metadata da conta autenticada.
- Confere assinatura, preço configurado, produto, moeda, periodicidade, uma unidade, cobrança capturada, invoice paga não out-of-band, e período da linha da invoice. Renovação preserva somente o período pago comprovado.
- Eventos serializados por conta com lease, deduplicação e atualização da vigência numa transação. Reembolso inclusive parcial/contestação bloqueia o período de teste. Cancelamento imediato revoga; cancelamento no fim do ciclo mantém o período pago.
- SQL real em transação com rollback: lease exclusiva, conta errada e token inválido negados, evento duplicado, cliente não autorizado, Premium e revogação. Zero fixtures persistentes.
- Teste Node com Stripe e database simulados e HMAC WebCrypto real: assinatura inválida, timestamp, live mode, pagamento, duplicata, cancelamento/renovação, reembolso, disputa, valor divergente, conta errada.
- Checkout continua hard-disabled. Ainda não houve webhook assinado real da Stripe, checkout completo, gestão pelo portal, reconciliação periódica, teste iPhone ou cobrança real. Não publicar na aplicação oficial. API histórica 2024-06-20 deve ser verificada com Stripe sandbox real.

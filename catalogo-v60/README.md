# Poupa Fralda V6.0 — homologação local
- Escopo: catálogo multiloja, separado da monetização; sem alteração ao CRM, V3.9 oficial ou ao Supabase.
- Em teste.html, entre com a conta administradora e abra Catálogo de ofertas · V6.0. A autorização é verificada pela RPC já existente `crm_is_admin`.
- Recuperar candidatos usa unicamente o status salvo da V5.7 (zero chamadas externas novas). CSV normalizado de catálogo autorizado e cadastro direto são alternativas. O modelo CSV NÃO é um adaptador nativo Awin/Admitad/Lomadee. A importação nunca publica preços.
- O administrador confere anúncio/variante/quantidade/estoque e preços BRL na loja, sem frete nem cupom pessoal. A classificação usa o menor preço efetivamente conferido entre meios informados, com prazo de 24h. Não aplica descontos estimados. Link afiliado opcional, apenas quando autorizado e conferido.
- Dados persistem por conta e dispositivo no localStorage, sem sincronização; links e valores são registros locais, não ofertas públicas. Não há coleta automática. O próximo marco é catálogo central administrado por servidor de teste, contratos/feeds autorizados, atualizações programadas e histórico. Meta comercial: 100 ofertas válidas de cinco lojas, não atingida por esta entrega.
- CSV UTF-8 com cabeçalhos: loja;nome;marca;tamanho;quantidade;link;fonte;referencia;afiliadoSugerido. As três últimas colunas são opcionais.
- Sem novas dependências, serviços pagos ou chamadas Shopee. Interface incorporada no index.html da branch teste-v2; o painel só aparece na rota de teste e para usuário autenticado, e as operações exigem abertura administrativa.
- Testes: `node --test catalogo-v47/*.test.mjs catalogo-v60/*.test.cjs`.

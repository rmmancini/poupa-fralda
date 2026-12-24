import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

function normalizarUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) {
      if (/^utm_/i.test(k) || ["gclid", "fbclid", "msclkid"].includes(k.toLowerCase())) u.searchParams.delete(k);
    }
    u.searchParams.sort();
    u.pathname = u.pathname.replace(/\/+$/, "") || "/";
    return u.href;
  } catch { return null; }
}

function numero(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string" && /^\d+(?:[.,]\d+)?$/.test(v.trim())) return Number(v.trim().replace(",", "."));
  return NaN;
}

const TAMANHOS = ["RN", "P", "M", "G", "XG", "XXG"];
const LIMITE_POR_HORA = 30;
const AMBIENTE = "producao";
const TTL = 6 * 60 * 60 * 1000;

// Somente as opcoes conhecidas da interface entram nas metricas de demanda.
const TIPOS_METRICAS = new Set(["descartável", "descartavel", "ecológica/premium", "calça (pants)"]);
const MARCAS_METRICAS = new Set(["", "pampers", "huggies", "mamypoko", "turma da mônica", "pom pom", "babysec", "personal", "cremer"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  if (req.method !== "POST") {
    return json({ erro: "Metodo nao permitido." }, 405);
  }

  try {
    const auth = req.headers.get("Authorization") ?? "";

    const sb = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } }
    );

    const { data: { user } } = await sb.auth.getUser();

    if (!user) {
      return json({ erro: "Faca login para pesquisar." }, 401);
    }

    const body = await req.json();

    const tam = TAMANHOS.includes(body.tam) ? body.tam : "M";
    const tipo = String(body.tipo ?? "Descartavel")
      .slice(0, 30).replace(/[^\p{L}\p{N} /()]/gu, "");
    const marca = String(body.marca ?? "")
      .slice(0, 40).replace(/[^\p{L}\p{N} ]/gu, "");

    const desde = new Date(Date.now() - 3600000).toISOString();

    const { count, error: countError } = await sb
      .from("pesquisas")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("ts", desde);

    if (countError) {
      return json({ erro: "Erro ao verificar limite de buscas." }, 500);
    }

    if ((count ?? 0) >= LIMITE_POR_HORA) {
      return json({ erro: "Limite de buscas por hora atingido." }, 429);
    }

    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const admin = serviceKey ? createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    }) : null;
    const norm = (v: string) => v.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
    const chave = JSON.stringify([AMBIENTE, "v1", tam, norm(tipo), norm(marca)]);

    // Guarda a chave exata do cache, sem CEP, email ou ID do cliente.
    // Valores fora das opcoes conhecidas continuam contando como hit/miss,
    // mas nao entram no ranking de demanda.
    const chaveMetrica = TIPOS_METRICAS.has(norm(tipo)) && MARCAS_METRICAS.has(norm(marca))
      ? chave : null;

    async function metrica(evento: "hit" | "miss") {
      if (!admin) return;
      try {
        const { error } = await admin.from("cache_metricas").insert({
          ambiente: AMBIENTE,
          evento,
          chave_busca: chaveMetrica
        }).abortSignal(AbortSignal.timeout(3000));
        if (error) console.warn("CACHE_METRICA", error.code);
      } catch { console.warn("CACHE_METRICA_FALHA"); }
    }
    async function historico(itens: any[], est: boolean) {
      if (String(AMBIENTE) !== "producao" || !itens.length) return;
      const m = itens[0];
      try {
        const { error } = await sb.from("pesquisas").insert({ user_id: user!.id, tam, marca: m.marca, loja: m.loja, pu: m.pu, est });
        if (error) console.warn("HISTORICO", error.code);
      } catch { console.warn("HISTORICO_FALHA"); }
    }
    if (admin) {
      try {
        const { data: cache, error } = await admin.from("cache_pesquisas")
          .select("resultado,criado_em,expira_em").eq("chave", chave)
          .gt("expira_em", new Date().toISOString()).maybeSingle();
        if (error) console.warn("CACHE_LEITURA", error.code);
        if (!error && cache && Array.isArray(cache.resultado?.itens) && cache.resultado.itens.length) {
          await metrica("hit");
          await historico(cache.resultado.itens, true);
          return json({ ...cache.resultado, ao_vivo: false, cache: true,
            atualizado_em: cache.criado_em,
            aviso: `Preços consultados em ${new Date(cache.criado_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Confirme na loja. Frete não consultado.` });
        }
      } catch { console.warn("CACHE_LEITURA_FALHA"); }
    }

    const modelo = Deno.env.get("OPENAI_MODEL");
    const apiKey = Deno.env.get("OPENAI_API_KEY");

    if (!modelo || !apiKey) {
      return json({ erro: "Servico de busca nao configurado." }, 500);
    }

    const prompt = `
Compare precos atuais de venda de fraldas no Brasil, incluindo precos regulares e promocionais.

Tamanho: ${tam}
Tipo: ${tipo}
Marca: ${marca || "Todas"}
Nao consulte frete nem prazo: ambos devem ser null; frete_gratis deve ser false.

Pesquise produtos pelo tamanho, marca, quantidade e preco, sem exigir promocao ou desconto.
Priorize consultas agrupadas a lojas brasileiras. Busque 3 a 8 produtos com preço e quantidade explícitos. Não é necessário consultar todas as lojas.
Compare pacotes de diferentes quantidades pelo preco por fralda.
Retorne ate 10 dos menores precos unitarios encontrados.
Respeite rigorosamente a marca, o tamanho e o tipo solicitados.
Use apenas precos e quantidades identificados nas fontes.
Nao invente precos, quantidades ou links.
Copie a URL exata da página do produto e inclua a citação correspondente.
Use numeros JSON para unidades e preco_total.
Nao invente frete ou prazo de entrega.
Use null quando nao houver informacao.
Nao consulte frete para nenhum CEP.
Observacoes curtas, sem URLs ou Markdown.

Responda apenas com JSON valido:

{
  "ao_vivo": true,
  "itens": [
    {
      "marca": "",
      "produto": "",
      "loja": "",
      "unidades": 0,
      "preco_total": 0,
      "frete_gratis": false,
      "frete_valor": null,
      "prazo_dias": null,
      "url": "",
      "observacao": ""
    }
  ],
  "aviso": ""
}
`;

    // Autoriza somente consultas externas. Cache valido retorna antes deste bloco.
    // Se o Supabase nao puder confirmar a reserva, nao chama a OpenAI.
    if (!admin) {
      return json({ erro: "Busca temporariamente indisponível. Tente mais tarde." }, 503);
    }
    let reservaId: string;
    try {
      const { data: autorizacao, error } = await admin.rpc("busca_reservar_api", {
        p_ambiente: AMBIENTE,
        p_origem: "usuario",
        p_modelo: modelo,
        p_simular: false,
      }).abortSignal(AbortSignal.timeout(5000));
      if (error || !autorizacao || autorizacao.ambiente !== AMBIENTE) {
        console.warn("ORCAMENTO_AUTORIZACAO_FALHA", error?.code ?? "resposta_invalida");
        return json({ erro: "Busca temporariamente indisponível. Tente mais tarde." }, 503);
      }
      if (autorizacao.autorizado !== true) {
        const motivo = autorizacao.motivo;
        console.info("ORCAMENTO_BLOQUEIO", motivo);
        if (motivo === "limite_diario") {
          return json({ erro: "Limite diário de novas consultas atingido. Ofertas já consultadas continuam disponíveis quando o cache estiver válido.", codigo: "LIMITE_DIARIO" }, 429);
        }
        return json({ erro: "Novas consultas temporariamente indisponíveis. Tente outra combinação já consultada ou volte mais tarde.", codigo: "BUSCA_INDISPONIVEL" }, 503);
      }
      if (autorizacao.simulacao !== false ||
          typeof autorizacao.id_reserva !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(autorizacao.id_reserva)) {
        console.warn("ORCAMENTO_RESERVA_INVALIDA");
        return json({ erro: "Busca temporariamente indisponível. Tente mais tarde." }, 503);
      }
      reservaId = autorizacao.id_reserva;
    } catch {
      console.warn("ORCAMENTO_AUTORIZACAO_FALHA");
      return json({ erro: "Busca temporariamente indisponível. Tente mais tarde." }, 503);
    }

    // Telemetria de consumo: apenas dados tecnicos, sem prompt, CEP ou usuario.
    // Valores ausentes permanecem null; zero nao significa consumo desconhecido.
    const inteiro = (v: unknown): number | null =>
      typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;

    async function registrarConsumo(
      statusHttp: number | null,
      statusResposta: string,
      resposta: any,
      duracaoMs: number
    ) {
      if (!admin) return;
      try {
        const uso = resposta?.usage;
        const chamadas = Array.isArray(resposta?.output)
          ? resposta.output.filter((o: any) => o?.type === "web_search_call")
          : null;
        const consumo = {
          modelo_resposta: typeof resposta?.model === "string" ? resposta.model : null,
          status_http: statusHttp,
          status_resposta: statusResposta,
          input_tokens: inteiro(uso?.input_tokens),
          cached_input_tokens: inteiro(uso?.input_tokens_details?.cached_tokens),
          output_tokens: inteiro(uso?.output_tokens),
          reasoning_tokens: inteiro(uso?.output_tokens_details?.reasoning_tokens),
          total_tokens: inteiro(uso?.total_tokens),
          chamadas_web: chamadas === null ? null : chamadas.length,
          chamadas_web_concluidas: chamadas === null ? null :
            chamadas.filter((o: any) => o.status === "completed").length,
          duracao_ms: Math.max(0, Math.round(duracaoMs)),
        };
        // A finalizacao e idempotente. Nunca insere telemetria avulsa:
        // se ambas as tentativas falharem, a reserva continua comprometida.
        for (let tentativa = 0; tentativa < 2; tentativa++) {
          try {
            const { data: finalizacao, error } = await admin.rpc("busca_finalizar_api", {
              p_reserva: reservaId,
              p_consumo: consumo,
            }).abortSignal(AbortSignal.timeout(3000));
            if (!error && finalizacao?.finalizado === true) return;
            console.warn("ORCAMENTO_FINALIZACAO", error?.code ?? "resposta_invalida");
          } catch { console.warn("ORCAMENTO_FINALIZACAO_FALHA"); }
        }
        console.warn("ORCAMENTO_RESERVA_PENDENTE", reservaId);
      } catch { console.warn("CONSUMO_API_FALHA"); }
    }

    await metrica("miss");
    const inicioApi = performance.now();
    let r: Response;
    try {
      r = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        signal: AbortSignal.timeout(85000),
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelo,
          tools: [{ type: "web_search" }],
          tool_choice: "required",
          max_tool_calls: 4,
          input: prompt,
          max_output_tokens: 6000,
          include: ["web_search_call.action.sources"],
          store: false,
        }),
      }
      );
    } catch (e) {
      const status = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
        ? "timeout" : "erro_rede";
      await registrarConsumo(null, status, null, performance.now() - inicioApi);
      throw e;
    }

    if (!r.ok) {
      const detalhe = await r.json().catch(() => null);
      await registrarConsumo(r.status, "erro_http", detalhe, performance.now() - inicioApi);
      console.error("OpenAI API", r.status);
      if (r.status === 429) {
        console.warn("OPENAI_429", detalhe?.error?.code ?? "desconhecido");
        return json({ erro: "Busca temporariamente indisponível por limite ou saldo do serviço. Tente mais tarde." }, 503);
      }
      return json({ erro: "Servico de busca indisponivel." }, 502);
    }

    let data: any;
    try {
      data = await r.json();
    } catch (e) {
      await registrarConsumo(r.status, "resposta_ilegivel", null, performance.now() - inicioApi);
      throw e;
    }

    await registrarConsumo(
      r.status,
      typeof data?.status === "string" ? data.status : "desconhecido",
      data,
      performance.now() - inicioApi
    );
    const output = data.output ?? [];

    if (!output.some((o: any) =>
      o.type === "web_search_call" &&
      o.status === "completed"
    )) {
      return json({ erro: "Busca na web nao concluida." }, 502);
    }

    const blocks = output
      .filter((o: any) => o.type === "message")
      .flatMap((o: any) => o.content ?? [])
      .filter((c: any) => c.type === "output_text");

    const texto = blocks
      .map((c: any) => c.text ?? "")
      .join("\n");

    const citacoes = blocks
      .flatMap((c: any) => c.annotations ?? [])
      .filter((a: any) => a.type === "url_citation")
      .map((a: any) => ({
        url: a.url,
        titulo: a.title,
      }));

    const fontes = [...citacoes, ...output.filter((o: any) => o.type === "web_search_call")
      .flatMap((o: any) => o.action?.sources ?? [])
      .filter((a: any) => typeof a.url === "string")
      .map((a: any) => ({url: a.url, titulo: a.title ?? ""}))];
    const ini = texto.indexOf("{");
    const fim = texto.lastIndexOf("}");

    if (ini < 0 || fim <= ini) {
      return json({ erro: "Nao foi possivel ler as ofertas." }, 502);
    }

    let out;
    try { out = JSON.parse(texto.slice(ini, fim + 1)); }
    catch { console.error("BUSCA_JSON_INVALIDO", data.status); return json({erro: "A pesquisa retornou dados incompletos. Tente novamente."}, 502); }

    const candidatos = Array.isArray(out.itens) ? out.itens : [];
    const rejeitados = { numeros: 0, url: 0, fonte: 0 };

    const vistos = new Set<string>();
    const validos = candidatos.flatMap((x: any) => {
      const unidades = numero(x?.unidades);
      const preco_total = numero(x?.preco_total);

      if (!Number.isInteger(unidades) || unidades <= 0 || !Number.isFinite(preco_total) || preco_total <= 0) {
        rejeitados.numeros++;
        return [];
      }

      const url = normalizarUrl(x?.url);

      if (!url) {
        rejeitados.url++;
        return [];
      }

      const fonte = fontes.find((f: any) => normalizarUrl(f.url) === url);

      if (!fonte) {
        rejeitados.fonte++;
        return [];
      }

      if (vistos.has(url)) return [];
      vistos.add(url);
      const limpar = (v: unknown) => String(v ?? "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "").trim().slice(0, 160);

      return [{
        marca: limpar(x.marca), produto: limpar(x.produto), loja: limpar(x.loja),
        observacao: limpar(x.observacao),
        unidades,
        preco_total,
        url: fonte.url,
        pu: preco_total / unidades,
        frete_gratis: false, frete_valor: null, prazo_dias: null
      }];
    }).sort((a: any, b: any) => a.pu - b.pu).slice(0, 10);

    console.log("DIAGNOSTICO_BUSCA", JSON.stringify({
      status: data.status,
      candidatos: candidatos.length,
      fontes: fontes.length,
      validos: validos.length,
      rejeitados,
      chamadas_web: output.filter((o: any) => o.type === "web_search_call").length,
    }));

    const atualizado_em = new Date().toISOString();
    const resultado = {
      cache: false,
      atualizado_em,
      ao_vivo: out.ao_vivo === true,
      aviso: validos.length ? "Preços encontrados na web; confirme na loja. Frete não consultado." : candidatos.length ? "Foram encontrados produtos, mas não foi possível validar seus links e preços." : "Nenhum preço verificável retornado nesta pesquisa.",
      itens: validos,
      fontes,
    };
    if (validos.length && resultado.ao_vivo && admin) {
      try {
        const { error } = await admin.from("cache_pesquisas").upsert({
          chave, tamanho: tam, tipo, marca, resultado,
          criado_em: atualizado_em,
          expira_em: new Date(Date.parse(atualizado_em) + TTL).toISOString()
        }, { onConflict: "chave" });
        if (error) console.warn("CACHE_GRAVACAO", error.code);
      } catch { console.warn("CACHE_GRAVACAO_FALHA"); }
    }
    await historico(validos, !resultado.ao_vivo);
    return json(resultado);

  } catch (e) {
    console.error(e);
    return json({ erro: "Erro inesperado na busca." }, 500);
  }
});

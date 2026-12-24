import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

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
const AMBIENTE = "teste";
const TTL = 6 * 60 * 60 * 1000;

// Somente as opcoes conhecidas da interface entram nas metricas de demanda.
const TIPOS_METRICAS = new Set(["descartável", "descartavel", "ecológica/premium", "calça (pants)"]);
const MARCAS_METRICAS = new Set(["", "pampers", "huggies", "mamypoko", "turma da mônica", "pom pom", "babysec", "personal", "cremer"]);


function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {"Content-Type": "application/json", "Cache-Control": "no-store"},
  });
}

async function tokenValido(a: string, b: string) {
  const encoder = new TextEncoder();
  const x = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(a)));
  const y = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(b)));
  let dif = 0;
  for (let i = 0; i < x.length; i++) dif |= x[i] ^ y[i];
  return dif === 0;
}

const norm = (v: string) => v.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

function interpretarChave(chave: unknown) {
  if (typeof chave !== "string") return null;
  try {
    const v = JSON.parse(chave);
    if (!Array.isArray(v) || v.length !== 5 ||
        v[0] !== AMBIENTE || v[1] !== "v1" ||
        !TAMANHOS.includes(v[2]) ||
        !TIPOS_METRICAS.has(v[3]) || !MARCAS_METRICAS.has(v[4]) ||
        JSON.stringify(v) !== chave) return null;
    return { chave, tam: v[2] as string, tipo: v[3] as string, marca: v[4] as string };
  } catch { return null; }
}

function criarPrompt(tam: string, tipo: string, marca: string) {
  return `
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

}

function validarResultado(data: any, marca: string) {
    if (data?.status !== "completed" || !Array.isArray(data.output)) return null;
    const output = data.output;
    if (!output.some((o: any) => o?.type === "web_search_call" && o.status === "completed")) return null;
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
      return null;
    }

    let out;
    try { out = JSON.parse(texto.slice(ini, fim + 1)); }
    catch { return null; }
    if (!out || out.ao_vivo !== true) return null;

    const candidatos = Array.isArray(out.itens) ? out.itens : [];
    const rejeitados = { numeros: 0, url: 0, fonte: 0 };

    const vistos = new Set<string>();
    const validos = candidatos.flatMap((x: any) => {
      if (marca && norm(String(x?.marca ?? "")) !== marca) return [];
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

    if (!validos.length) return null;
    return {
      cache: false,
      atualizado_em: new Date().toISOString(),
      ao_vivo: true,
      aviso: "Preços encontrados na web; confirme na loja. Frete não consultado.",
      itens: validos,
      fontes,
    };
}

const inteiro = (v: unknown): number | null =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "Metodo nao permitido" }, 405);
  try {
    const esperado = Deno.env.get("CACHE_PREVENTIVO_TOKEN");
    const recebido = req.headers.get("x-cache-token") ?? "";
    if (!esperado || esperado.length < 32) return json({ erro: "Agente nao configurado" }, 503);
    if (!recebido || !(await tokenValido(recebido, esperado))) return json({ erro: "Nao autorizado" }, 401);

    // Sem corpo ou sem modo explicito, apenas simula.
    let body: any;
    try { const raw = await req.text(); body = raw.trim() ? JSON.parse(raw) : {}; }
    catch { return json({ erro: "JSON invalido" }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ erro: "Corpo invalido" }, 400);
    const modo = body.modo ?? "simulacao";
    if (modo !== "simulacao" && modo !== "executar") return json({ erro: "Modo invalido" }, 400);

    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const modelo = Deno.env.get("OPENAI_MODEL");
    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!url || !key || !modelo || (modo === "executar" && !apiKey)) return json({ erro: "Agente nao configurado" }, 503);
    const admin = createClient(url, key, { auth: {persistSession:false, autoRefreshToken:false} });

    const {data, error} = await admin.rpc("cache_preventivo_planejar", { ambiente_alvo: AMBIENTE })
      .abortSignal(AbortSignal.timeout(5000));
    if (error || !Array.isArray(data)) return json({ erro: "Falha no planejamento" }, 503);
    const itens = data.slice(0, 5);
    const planejamento: any[] = [];
    const base = {ambiente: AMBIENTE, modo, combinacoes_monitoradas: itens.length, elegiveis: itens.filter(x=>x.elegivel===true).length};

    for (const item of itens) {
      const combo = interpretarChave(item.chave);
      if (!combo || item.elegivel !== true) {
        planejamento.push({...item, autorizado:false, motivo:combo?"demanda_insuficiente_ou_cache_valido":"chave_invalida"});
        continue;
      }

      const prompt = criarPrompt(combo.tam, combo.tipo, combo.marca);
      const {data: autorizacao,error: erroReserva} = await admin.rpc("cache_preventivo_autorizar", {
        p_ambiente: AMBIENTE, p_chave: combo.chave, p_modelo: modelo, p_simular: modo==="simulacao",
      }).abortSignal(AbortSignal.timeout(5000));
      if (erroReserva || !autorizacao || typeof autorizacao.autorizado !== "boolean") {
        // Uma reserva incerta nunca e seguida de uma chamada externa.
        return json({...base, consultas_openai:0, planejamento, erro:"Falha ao verificar reservas"},503);
      }
      planejamento.push({...item, autorizado:autorizacao.autorizado, motivo:autorizacao.motivo});
      if (modo === "simulacao" || !autorizacao.autorizado) continue;

      const reservaId = autorizacao.reserva_api_id;
      const execucaoId = autorizacao.execucao_id;
      if (autorizacao.simulacao !== false ||
          typeof reservaId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reservaId) ||
          !execucaoId) return json({...base, consultas_openai:0, erro:"Reserva invalida"},503);

      // Somente uma tentativa externa por acionamento autorizado.
      const inicio = performance.now();
      let statusHttp: number | null = null;
      let statusResposta = "desconhecido";
      let resposta: any = null;
      try {
        const r = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          signal: AbortSignal.timeout(85000),
          headers: {"Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json"},
          body: JSON.stringify({
            model: modelo, tools:[{type:"web_search"}], tool_choice:"required",
            max_tool_calls:4, input:prompt, max_output_tokens:6000,
            include:["web_search_call.action.sources"], store:false
          })
        });
        statusHttp = r.status;
        try {
          resposta = await r.json();
          statusResposta = r.ok ? (typeof resposta?.status === "string" ? resposta.status : "desconhecido") : "erro_http";
        } catch { statusResposta = r.ok ? "resposta_ilegivel" : "erro_http"; }
      } catch (e) {
        statusResposta = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError") ? "timeout" : "erro_rede";
      }

      const uso = resposta?.usage;
      const chamadas = Array.isArray(resposta?.output) ? resposta.output.filter((o:any)=>o?.type==="web_search_call") : null;
      const consumo = {
        modelo_resposta: typeof resposta?.model === "string" ? resposta.model : null,
        status_http: statusHttp, status_resposta: statusResposta,
        input_tokens: inteiro(uso?.input_tokens),
        cached_input_tokens: inteiro(uso?.input_tokens_details?.cached_tokens),
        output_tokens: inteiro(uso?.output_tokens),
        reasoning_tokens: inteiro(uso?.output_tokens_details?.reasoning_tokens),
        total_tokens: inteiro(uso?.total_tokens),
        chamadas_web: chamadas===null ? null : chamadas.length,
        chamadas_web_concluidas: chamadas===null ? null : chamadas.filter((o:any)=>o.status==="completed").length,
        duracao_ms: Math.max(0,Math.round(performance.now()-inicio)),
      };
      let conciliado=false;
      for (let tentativa=0; tentativa<2; tentativa++) {
        try {
          const {data:finalizacao,error} = await admin.rpc("busca_finalizar_api",{p_reserva:reservaId,p_consumo:consumo})
            .abortSignal(AbortSignal.timeout(3000));
          if (!error && finalizacao?.finalizado===true) {conciliado=true;break}
        } catch { console.warn("PREVENTIVO_FINALIZACAO_FALHA"); }
      }
      if (!conciliado) console.warn("PREVENTIVO_RESERVA_PENDENTE",reservaId);
      const retorno = {...base, consultas_openai:1, execucao_id:execucaoId, chave:combo.chave, conciliado};
      if (statusHttp===null || statusHttp<200 || statusHttp>=300 || statusResposta!=="completed") {
        return json({...retorno, atualizado:false, motivo:"falha_api"},502);
      }
      let resultado;
      try { resultado=validarResultado(resposta,combo.marca); } catch { resultado=null; }
      if (!resultado) return json({...retorno,atualizado:false,motivo:"sem_ofertas_validas"});
      // Se uma pesquisa do usuario renovou o cache durante a consulta, preserva-o.
      const {data:cacheAtual,error:erroCache} = await admin.from("cache_pesquisas")
        .select("expira_em").eq("chave",combo.chave).abortSignal(AbortSignal.timeout(3000)).maybeSingle();
      if (erroCache) return json({...retorno,atualizado:false,motivo:"falha_leitura_cache"},503);
      if (cacheAtual && Date.parse(cacheAtual.expira_em)>Date.now()+30*60*1000)
        return json({...retorno,atualizado:false,motivo:"cache_renovado"});
      const atualizado_em=resultado.atualizado_em;
      const {error:erroGravacao}=await admin.from("cache_pesquisas").upsert({
        chave:combo.chave,tamanho:combo.tam,tipo:combo.tipo,marca:combo.marca,resultado,
        criado_em:atualizado_em,expira_em:new Date(Date.parse(atualizado_em)+TTL).toISOString()
      },{onConflict:"chave"}).abortSignal(AbortSignal.timeout(3000));
      if (erroGravacao) return json({...retorno,atualizado:false,motivo:"falha_gravacao_cache"},503);
      return json({...retorno,atualizado:true,ofertas:resultado.itens.length,atualizado_em});
    }

    return json({...base, consultas_openai:0, planejamento, atualizado:false});
  } catch {
    console.warn("PREVENTIVO_FALHA_INTERNA");
    return json({erro:"Falha interna do agente"},500);
  }
});

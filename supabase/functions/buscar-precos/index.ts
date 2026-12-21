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
    const cep = String(body.cep ?? "").replace(/\D/g, "");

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
CEP: ${cep.length === 8 ? cep : "Nao informado"}

Pesquise produtos pelo tamanho, marca, quantidade e preco, sem exigir promocao ou desconto.
Consulte Amazon, Mercado Livre, Drogasil, Droga Raia, Magalu, Carrefour, Shopee, Pague Menos, Drogaria Sao Paulo e outras lojas brasileiras.
Compare pacotes de diferentes quantidades pelo preco por fralda.
Retorne ate 10 dos menores precos unitarios encontrados.
Respeite rigorosamente a marca, o tamanho e o tipo solicitados.
Use apenas precos e quantidades identificados nas fontes.
Nao invente precos, quantidades ou links.
Copie a URL exata da fonte citada.
Use numeros JSON para unidades e preco_total.
Nao invente frete ou prazo de entrega.
Use null quando nao houver informacao.
Frete gratis somente quando confirmado para o CEP.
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

    const r = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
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
          max_output_tokens: 8000,
          store: false,
        }),
      }
    );

    if (!r.ok) {
      console.error("OpenAI API", r.status);
      return json({ erro: "Servico de busca indisponivel." }, 502);
    }

    const data = await r.json();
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

    const fontes = blocks
      .flatMap((c: any) => c.annotations ?? [])
      .filter((a: any) => a.type === "url_citation")
      .map((a: any) => ({
        url: a.url,
        titulo: a.title,
      }));

    const ini = texto.indexOf("{");
    const fim = texto.lastIndexOf("}");

    if (ini < 0 || fim <= ini) {
      return json({ erro: "Nao foi possivel ler as ofertas." }, 502);
    }

    const out = JSON.parse(texto.slice(ini, fim + 1));

    const candidatos = Array.isArray(out.itens) ? out.itens : [];
    const rejeitados = { numeros: 0, url: 0, fonte: 0 };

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

      const frete = numero(x.frete_valor);

      return [{
        ...x,
        unidades,
        preco_total,
        url: fonte.url,
        pu: preco_total / unidades,
        frete_valor: x.frete_gratis === true ? 0 : frete > 0 ? frete : null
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

    if (validos.length) {
      const m = validos[0];

      const { error } = await sb.from("pesquisas").insert({
        tam,
        marca: m.marca ?? "",
        loja: m.loja ?? "",
        pu: m.pu,
        est: out.ao_vivo === false,
      });

      if (error) console.error("Historico", error.message);
    }

    return json({
      ao_vivo: out.ao_vivo === true,
      itens: validos,
      fontes,
      aviso: "Confirme precos, estoque e frete na loja.",
    });

  } catch (e) {
    console.error(e);
    return json({ erro: "Erro inesperado na busca." }, 500);
  }
});

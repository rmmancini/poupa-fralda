import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const AMBIENTE = "teste";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function tokenValido(a: string, b: string) {
  const encoder = new TextEncoder();

  const x = new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(a))
  );

  const y = new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(b))
  );

  let dif = 0;

  for (let i = 0; i < x.length; i++) {
    dif |= x[i] ^ y[i];
  }

  return dif === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return json({ erro: "Metodo nao permitido" }, 405);
  }

  try {
    const esperado = Deno.env.get("CACHE_PREVENTIVO_TOKEN");
    const recebido = req.headers.get("x-cache-token") ?? "";

    if (!esperado || esperado.length < 32) {
      return json({ erro: "Agente nao configurado" }, 503);
    }

    if (!recebido || !(await tokenValido(recebido, esperado))) {
      return json({ erro: "Nao autorizado" }, 401);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );

    const { data, error } = await admin.rpc(
      "cache_preventivo_planejar",
      { ambiente_alvo: AMBIENTE }
    );

    if (error) {
      return json({ erro: "Falha no planejamento" }, 500);
    }

    const itens = Array.isArray(data) ? data : [];

    return json({
      ambiente: AMBIENTE,
      modo: "simulacao",
      combinacoes_monitoradas: itens.length,
      elegiveis: itens.filter(x => x.elegivel === true).length,
      consultas_openai: 0,
      planejamento: itens
    });

  } catch {
    return json({ erro: "Falha interna do agente" }, 500);
  }
});

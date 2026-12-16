import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";
import { traduzir } from "./traduzir.js";
import { registrarChamadaSupabase } from "./diagnosticoPerformance.js";
import { performance } from "node:perf_hooks";

function identificarOperacao(url, metodo) {
  let pathname;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return { resource: "supabase.other", operation: metodo };
  }
  const rpc = pathname.match(/\/rest\/v1\/rpc\/([a-zA-Z0-9_.-]+)/);
  if (rpc) return { resource: `rpc.${rpc[1]}`, operation: "RPC" };

  const tabela = pathname.match(/\/rest\/v1\/([a-zA-Z0-9_.-]+)/);
  if (tabela) {
    const operacao = ({ GET: "SELECT", HEAD: "HEAD", POST: "INSERT", PATCH: "UPDATE", DELETE: "DELETE" })[metodo] ?? "OTHER";
    return { resource: `rest.${tabela[1]}`, operation: operacao };
  }

  const auth = pathname.match(/\/auth\/v1\/([a-zA-Z0-9_.-]+)/);
  if (auth) return { resource: `auth.${auth[1]}`, operation: "AUTH" };
  return { resource: "supabase.other", operation: metodo };
}

function fetchInstrumentado(req) {
  if (!req?.performanceMetrics) return globalThis.fetch;

  return async (input, init) => {
    const url = typeof input === "string" || input instanceof URL ? String(input) : input.url;
    const metodo = String(init?.method ?? input?.method ?? "GET").toUpperCase();
    const chamada = identificarOperacao(url, metodo);
    const inicio = performance.now();
    let status = "network_error";

    try {
      const resposta = await globalThis.fetch(input, init);
      status = resposta.status;
      return resposta;
    } finally {
      registrarChamadaSupabase(req, {
        ...chamada,
        duration_ms: Math.round((performance.now() - inicio) * 10) / 10,
        status,
      });
    }
  };
}

/**
 * Cliente do Supabase que age COMO O USUÁRIO: manda o token dele em cada consulta.
 * Por isso o RLS e os gatilhos do banco (criado_por, permissões por polo e papel) continuam
 * valendo normalmente. O back-end nunca usa a service_role para ler ou gravar dados de alunos.
 */
export const clientePara = (token, req = null) =>
  createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` }, fetch: fetchInstrumentado(req) },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

export function unwrap({ data, error }) {
  if (error) throw traduzir(error);
  return data;
}

export function unwrapPagina({ data, error, count }, { pagina, limite }) {
  if (error) throw traduzir(error);
  return { dados: data ?? [], total: count ?? 0, pagina, limite };
}

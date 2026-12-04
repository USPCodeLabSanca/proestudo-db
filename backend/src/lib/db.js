import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";
import { traduzir } from "./traduzir.js";

/**
 * Cliente do Supabase que age COMO O USUÁRIO: manda o token dele em cada consulta.
 * Por isso o RLS e os gatilhos do banco (criado_por, permissões por polo e papel) continuam
 * valendo normalmente. O back-end nunca usa a service_role para ler ou gravar dados de alunos.
 */
export const clientePara = (token) =>
  createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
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

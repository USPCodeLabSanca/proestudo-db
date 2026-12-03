import { createClient } from "@supabase/supabase-js";

// A configuração pública vem do backend em runtime. Nenhuma credencial Supabase
// ou URL de ambiente precisa ser embutida no bundle do frontend.
export let supabase = null;

export async function inicializarSupabase() {
  if (supabase) return supabase;
  const resposta = await fetch("/api/public-config", { cache: "no-store" });
  if (!resposta.ok) throw new Error("Não foi possível carregar a configuração do sistema.");
  const { supabaseUrl, supabaseAnonKey } = await resposta.json();
  if (!supabaseUrl || !supabaseAnonKey) throw new Error("Configuração pública do Supabase incompleta.");
  supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return supabase;
}

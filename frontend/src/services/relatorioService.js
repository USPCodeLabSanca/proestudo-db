import { supabase } from "../lib/supabase";

export async function listarPolos() {
  const { data, error } = await supabase
    .from("polo")
    .select("id, nome")
    .eq("ativo", true)
    .order("nome");
  if (error) throw error;
  return data ?? [];
}

/**
 * Relatório 1: estudantes atendidos × atendimentos realizados.
 * Só números agregados, calculados no banco (função com security invoker, respeita o RLS).
 * → { estudantes, atendimentos }
 */
export async function estudantesAtendidosEAtendimentos(poloId, range) {
  const { data, error } = await supabase.rpc("relatorio_estudantes_atendidos", {
    p_polo_id: Number(poloId),
    p_inicio: range.inicio,
    p_fim: range.fim,
  });
  if (error) throw error;
  const linha = Array.isArray(data) ? data[0] : data;
  return {
    estudantes: linha?.estudantes_atendidos ?? 0,
    atendimentos: linha?.atendimentos_realizados ?? 0,
  };
}

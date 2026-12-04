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

/** Chama uma função relatorio_* (polo + período) e devolve sempre uma lista de linhas. */
async function chamarRelatorio(funcao, poloId, range) {
  const { data, error } = await supabase.rpc(funcao, {
    p_polo_id: Number(poloId),
    p_inicio: range.inicio,
    p_fim: range.fim,
  });
  if (error) throw error;
  if (Array.isArray(data)) return data;
  return data ? [data] : [];
}

const porTexto = (campo) => (a, b) => String(a[campo]).localeCompare(String(b[campo]));

/**
 * Relatório 2: atendimentos realizados por mês (inclui meses com 0).
 * → [{ mes: "YYYY-MM-DD", valor }] em ordem cronológica
 */
export async function atendimentosPorMes(poloId, range) {
  const linhas = await chamarRelatorio("relatorio_atendimentos_por_mes", poloId, range);
  return linhas
    .map((linha) => ({ mes: linha.mes, valor: linha.atendimentos_realizados ?? 0 }))
    .sort(porTexto("mes"));
}

/**
 * Relatório 5: atendimentos por status no período.
 * → { agendados, realizados, faltas, reagendados, cancelados }
 */
export async function atendimentosPorStatus(poloId, range) {
  const [linha] = await chamarRelatorio("relatorio_atendimentos_por_status", poloId, range);
  return {
    agendados: linha?.agendados ?? 0,
    realizados: linha?.realizados ?? 0,
    faltas: linha?.faltas ?? 0,
    reagendados: linha?.reagendados ?? 0,
    cancelados: linha?.cancelados ?? 0,
  };
}

/**
 * Relatório 7: agendados (todos os marcados, qualquer status) × realizados por semana, por atendente.
 * Inclui semanas com 0. Semana = data da segunda-feira.
 * → [{ atendenteId, atendenteNome, semana: "YYYY-MM-DD", agendados, realizados }]
 */
export async function agendadosRealizadosPorSemana(poloId, range) {
  const linhas = await chamarRelatorio("relatorio_agendados_realizados_por_semana", poloId, range);
  return linhas
    .map((linha) => ({
      atendenteId: linha.atendente_id,
      atendenteNome: linha.atendente_nome,
      semana: linha.semana,
      agendados: linha.agendados ?? 0,
      realizados: linha.realizados ?? 0,
    }))
    .sort((a, b) => a.atendenteNome.localeCompare(b.atendenteNome, "pt-BR") || a.atendenteId.localeCompare(b.atendenteId) || a.semana.localeCompare(b.semana));
}

/**
 * Relatório 3: solicitações recebidas por mês, qualquer status (inclui meses com 0).
 * → [{ mes: "YYYY-MM-DD", valor }] em ordem cronológica
 */
export async function solicitacoesPorMes(poloId, range) {
  const linhas = await chamarRelatorio("relatorio_solicitacoes_por_mes", poloId, range);
  return linhas
    .map((linha) => ({ mes: linha.mes, valor: linha.solicitacoes ?? 0 }))
    .sort(porTexto("mes"));
}

/**
 * Relatório 8: quantos estudantes tiveram 1, 2, 3... atendimentos realizados (de 1 até o máximo).
 * → [{ atendimentos, estudantes }] em ordem crescente de atendimentos
 */
export async function estudantesPorQuantidadeDeAtendimentos(poloId, range) {
  const linhas = await chamarRelatorio("relatorio_estudantes_por_qtd_atendimentos", poloId, range);
  return linhas
    .map((linha) => ({ atendimentos: linha.atendimentos, estudantes: linha.estudantes ?? 0 }))
    .sort((a, b) => a.atendimentos - b.atendimentos);
}

/**
 * Relatório 20: principais temas (em quantos atendimentos realizados cada tema apareceu).
 * → [{ tema, atendimentos }] do mais frequente para o menos (empate em ordem alfabética)
 */
export async function principaisTemas(poloId, range) {
  const linhas = await chamarRelatorio("relatorio_temas", poloId, range);
  return linhas
    .map((linha) => ({ tema: linha.tema, atendimentos: linha.atendimentos ?? 0 }))
    .sort((a, b) => b.atendimentos - a.atendimentos || a.tema.localeCompare(b.tema, "pt-BR"));
}

/** Rótulo que as funções de perfil usam para valor nulo. */
export const NAO_INFORMADO = "Não informado";

// Perfil dos estudantes atendidos (com pelo menos 1 atendimento realizado no período):
// uma função SQL por dimensão, todas devolvendo (categoria, estudantes).
const FUNCOES_PERFIL = {
  unidade: "relatorio_perfil_unidade_academica",
  anoIngresso: "relatorio_perfil_ano_ingresso",
  formaIngresso: "relatorio_perfil_forma_ingresso",
  canal: "relatorio_perfil_canal_divulgacao",
  outraGraduacao: "relatorio_perfil_outra_graduacao",
  transferencia: "relatorio_perfil_transferencia",
  nivelCurso: "relatorio_perfil_nivel_curso",
};

/**
 * Relatórios de perfil (gráfico 15 e seguintes): estudantes distintos atendidos por categoria.
 * dimensao: chave de FUNCOES_PERFIL. A ordem de exibição fica com a tela.
 * → [{ categoria, estudantes }]
 */
export async function perfilEstudantes(dimensao, poloId, range) {
  const linhas = await chamarRelatorio(FUNCOES_PERFIL[dimensao], poloId, range);
  return linhas.map((linha) => ({ categoria: linha.categoria ?? NAO_INFORMADO, estudantes: linha.estudantes ?? 0 }));
}

/**
 * Serviço de atendimentos: fala com o back-end (backend/). Os formatos de retorno são os mesmos que as telas já usavam.
 */
import { api } from "../lib/api";
import { carregarCatalogos } from "./catalogoService";

/** → { dados: [{ id, inicio, status, confirmacao_status, modalidade, aluno_nome, atendente_nome, temas, numero, tipo, retorno_status, ... }], total } */
export function listarAtendimentos({ busca, de, ate, atendenteId, modalidade, status, pagina = 1, limite = 8 }) {
  return api.get("/atendimentos", { busca, de, ate, atendente_id: atendenteId, modalidade, status, pagina, limite });
}

/** → { total, realizados, agendados, esteMes, retornosPendentes } */
export function resumoAtendimentos() {
  return api.get("/atendimentos/resumo");
}

/** → [{ id, nome, papel, polo_id }] */
export function listarEquipe() {
  return api.get("/equipe/basico");
}

/** Listas dos selects, vindas do banco → { temas, intervencoes, materiais, polos, canais } */
export async function carregarOpcoes() {
  const c = await carregarCatalogos();
  return { temas: c.temas, intervencoes: c.intervencoes, materiais: c.materiais, polos: c.polos, canais: c.canaisDivulgacao };
}

/** O banco permite 1 acompanhamento ativo por aluno. → [{ id, data_inicio, queixa_principal, polo: { nome }, responsavel: { nome } }] */
export async function listarAcompanhamentosAtivos(alunoId, responsavelId) {
  return (await api.get("/acompanhamentos", { status: "ativo", aluno_id: alunoId, responsavel_id: responsavelId, limite: 100 })).dados;
}

export const listarConfirmacoes = () => api.get("/confirmacoes");
export const responderConfirmacao = (id, aceita) => api.post(`/confirmacoes/${id}/resposta`, { aceita });
export const reenviarConfirmacao = (id) => api.post(`/confirmacoes/${id}/reenvio`);
export const alterarResponsavelAcompanhamento = (id, responsavel_id) => api.patch(`/acompanhamentos/${id}`, { responsavel_id });
export const reagendarAtendimento = (id, inicio) => api.patch(`/atendimentos/${id}`, { status: "agendado", inicio });

/** Cria acompanhamento atribuído explicitamente a um atendente válido. → { id } */
export function iniciarAcompanhamento({ alunoId, poloId, canalId, queixa, responsavelId }) {
  return api.post("/acompanhamentos", {
    aluno_id: alunoId,
    polo_id: Number(poloId),
    responsavel_id: responsavelId,
    canal_divulgacao_id: canalId ? Number(canalId) : undefined,
    queixa_principal: queixa,
  });
}

/**
 * Registra um atendimento REALIZADO com tudo (temas, intervenções, materiais, encaminhamentos) em uma chamada.
 * A API calcula duracao_minutos a partir de inicio e fim; o banco armazena início + duração.
 * d.retorno: "encerrado" (não precisa de retorno) | "pendente" (precisa, sem data) | "agendado" (já combinado em d.retornoInicio).
 * No banco isso vira solicitou_retorno e, se agendado, uma nova consulta com status "agendado". → { id }
 */
export function registrarAtendimento(d) {
  const solicitouRetorno = d.retorno === "encerrado" ? false : d.retorno === "pendente" || d.retorno === "agendado" ? true : null;
  return api.post("/atendimentos", {
    acompanhamento_id: d.acompanhamentoId,
    atendente_id: d.atendenteId,
    inicio: d.inicio,
    fim: d.fim,
    modalidade: d.modalidade,
    status: "realizado",
    demanda_especifica: d.demanda,
    outras_demandas: d.outras,
    resumo: d.resumo,
    observacoes: d.observacoes,
    solicitou_retorno: solicitouRetorno,
    temas: d.temaIds,
    intervencoes: Object.entries(d.intervencoes).map(([id, descricao]) => ({ intervencao_id: Number(id), descricao })),
    materiais: Object.entries(d.materiais).map(([id, forma]) => ({ material_id: Number(id), forma_uso: forma || null })),
    encaminhamentos: d.encaminhamentos.filter((e) => e.destino.trim()).map((e) => ({ destino: e.destino.trim(), motivo: e.motivo })),
    retorno_agendado: d.retorno === "agendado" ? { inicio: d.retornoInicio, modalidade: d.retornoModalidade } : undefined,
  });
}

/** Cria só a consulta futura (status "agendado"). → { id } */
export function agendarAtendimento(d) {
  return api.post("/atendimentos", {
    acompanhamento_id: d.acompanhamentoId,
    atendente_id: d.atendenteId,
    inicio: d.inicio,
    modalidade: d.modalidade,
    status: "agendado",
  });
}

/** Acompanhamentos ativos cujo último atendimento pediu retorno e ainda não há consulta futura. */
export function listarRetornosPendentes() {
  return api.get("/atendimentos/retornos-pendentes");
}

/** Atendimento completo (para completar um agendado ou editar o registro). */
export function buscarAtendimento(id) {
  return api.get(`/atendimentos/${id}`);
}

/** Consultas ainda agendadas de um acompanhamento, da mais próxima para a mais distante (exclui `exceto`). */
export async function listarAgendadosDoAcompanhamento(acompanhamentoId, exceto) {
  const { dados } = await api.get("/atendimentos", { acompanhamento_id: acompanhamentoId, status: "agendado", limite: 20 });
  const agora = Date.now();
  return dados
    .filter((a) => a.id !== exceto && Date.parse(a.inicio) > agora)
    .sort((x, y) => Date.parse(x.inicio) - Date.parse(y.inicio));
}

/**
 * Completa/edita um atendimento existente (PATCH). Não cria outro registro: o mesmo id passa a "realizado".
 * d.retorno: "encerrado" | "pendente" | "agendado" (cria a consulta em d.retornoInicio) | "existente" (já há consulta agendada: não cria outra).
 * A API calcula duracao_minutos a partir de inicio e fim.
 */
export function atualizarAtendimento(id, d, perfil) {
  const solicitouRetorno = d.retorno === "encerrado" ? false : d.retorno ? true : null;
  return api.patch(`/atendimentos/${id}`, {
    ...(perfil.papel !== "atendente" && { atendente_id: d.atendenteId }),
    inicio: d.inicio,
    fim: d.fim,
    modalidade: d.modalidade,
    status: "realizado",
    demanda_especifica: d.demanda,
    outras_demandas: d.outras,
    resumo: d.resumo,
    observacoes: d.observacoes,
    solicitou_retorno: solicitouRetorno,
    temas: d.temaIds,
    intervencoes: Object.entries(d.intervencoes).map(([i, descricao]) => ({ intervencao_id: Number(i), descricao })),
    materiais: Object.entries(d.materiais).map(([i, forma]) => ({ material_id: Number(i), forma_uso: forma || null })),
    encaminhamentos: d.encaminhamentos.filter((e) => e.destino.trim()).map((e) => ({ destino: e.destino.trim(), motivo: e.motivo })),
    retorno_agendado: d.retorno === "agendado" ? { inicio: d.retornoInicio, modalidade: d.retornoModalidade } : undefined,
  });
}

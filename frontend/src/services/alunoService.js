/**
 * Serviço de alunos: fala com o back-end (backend/). Os formatos de retorno são os mesmos que as telas já usavam.
 */
import { api, ouNulo } from "../lib/api";
import { carregarCatalogos } from "./catalogoService";

/** → { dados: [{ id, nome, nome_social, email, matricula, curso, situacao, ultimo_atendimento }], total } */
export function listarAlunos({ busca, situacao, curso, periodo, pagina = 1, limite = 10 }) {
  return api.get("/alunos", { busca, situacao, curso, periodo, pagina, limite });
}

/** → { total, emAcompanhamento, aguardandoRetorno, novosNoMes } */
export function resumoAlunos() {
  return api.get("/alunos/resumo");
}

/** → [{ id, nome, nivel, unidade_academica: { sigla, instituicao } }] */
export async function listarCursos() {
  return (await carregarCatalogos()).cursos;
}

export async function listarFormasIngresso() {
  return (await carregarCatalogos()).formasIngresso;
}

const numeroOuNada = (v) => (v === "" || v == null ? undefined : Number(v));

/**
 * Cria o aluno com o primeiro vínculo acadêmico (uma única operação no banco).
 * E-mail já cadastrado: ApiError com codigo "ALUNO_JA_EXISTE" e detalhes.aluno_id do cadastro existente.
 */
export function cadastrarAluno({ aluno, vinculo }) {
  return api.post("/alunos", {
    nome: aluno.nome,
    nome_social: aluno.nome_social,
    email: aluno.email,
    data_nascimento: aluno.data_nascimento || undefined,
    vinculo: {
      curso_id: Number(vinculo.curso_id),
      matricula: vinculo.matricula,
      ano_ingresso: numeroOuNada(vinculo.ano_ingresso),
      forma_ingresso_id: numeroOuNada(vinculo.forma_ingresso_id),
    },
  });
}

/** → { id, nome, matricula, curso, situacao } ou null */
export function buscarAlunoResumo(id) {
  return ouNulo(api.get(`/alunos/${id}/resumo`));
}

export function buscarAlunosParaAtendimento(termo) {
  return api.get("/alunos/buscar", { q: termo });
}

/** Prontuário → { aluno, vinculos, acompanhamentos } ou null */
export function buscarAlunoDetalhe(id) {
  return ouNulo(api.get(`/alunos/${id}`));
}

/** Edita os dados cadastrais do aluno. E-mail já usado por outro aluno → ApiError "DUPLICADO". */
export function atualizarAluno(id, { nome, nome_social, email, data_nascimento }) {
  return api.patch(`/alunos/${id}`, { nome, nome_social: nome_social || null, email, data_nascimento: data_nascimento || null });
}

/**
 * Só administração. Sem histórico → exclui de vez; com histórico → arquiva (o registro é preservado).
 * → { resultado: "excluido" | "arquivado" }
 */
export function excluirAluno(id) {
  return api.delete(`/alunos/${id}`);
}

/** Alunos arquivados (só administração) → { dados: [{ id, nome, nome_social, email, arquivado_em }], total } */
export function listarAlunosArquivados({ pagina = 1, limite = 10 } = {}) {
  return api.get("/alunos/arquivados", { pagina, limite });
}

export function restaurarAluno(id) {
  return api.post(`/alunos/${id}/restaurar`);
}

/** Finaliza o acompanhamento sem precisar de um atendimento (ex.: o aluno deixou de comparecer). */
export function encerrarAcompanhamento(id, motivo) {
  return api.post(`/acompanhamentos/${id}/encerrar`, { motivo_encerramento: motivo });
}

/** Só supervisão/administração. */
export function reabrirAcompanhamento(id) {
  return api.post(`/acompanhamentos/${id}/reabrir`);
}
/**
 * Serviço de alunos. HOJE usa dados fictícios (services/mock/store.js).
 * Ao integrar o backend, mantenha as assinaturas e os formatos de retorno e troque só o corpo das funções.
 */
import { espera, alunos, acompanhamentos, atendimentos, cursos, formasIngresso, polos, linhaAluno, nomeEquipe, novoId } from "./mock/store";
import { normalizar, hojeISO, deslocarDia, diaBR } from "../lib/format";

function desdePeriodo(periodo) {
  if (periodo === "30d") return deslocarDia(hojeISO(), -30);
  if (periodo === "90d") return deslocarDia(hojeISO(), -90);
  if (periodo === "ano") return `${hojeISO().slice(0, 4)}-01-01`;
  return null;
}

/** → { dados: [{id, nome, nome_social, email, matricula, curso, situacao, ultimo_atendimento}], total } */
export async function listarAlunos({ busca = "", situacao = "", curso = "", periodo = "", pagina = 1, limite = 10 }) {
  await espera();
  const termo = normalizar(busca);
  const desde = desdePeriodo(periodo);
  const linhas = alunos
    .map(linhaAluno)
    .filter((l) => {
      const texto = normalizar([l.nome, l.nome_social, l.email, l.matricula, l.curso].filter(Boolean).join(" "));
      return (
        (!termo || texto.includes(termo)) &&
        (!situacao || l.situacao === situacao) &&
        (!curso || l.curso === curso) &&
        (!desde || (l.ultimo_atendimento && diaBR(l.ultimo_atendimento) >= desde))
      );
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const de = (pagina - 1) * limite;
  return { dados: linhas.slice(de, de + limite), total: linhas.length };
}

/** → { total, emAcompanhamento, aguardandoRetorno, novosNoMes } */
export async function resumoAlunos() {
  await espera();
  const linhas = alunos.map(linhaAluno);
  const mes = hojeISO().slice(0, 7);
  return {
    total: linhas.length,
    emAcompanhamento: linhas.filter((l) => l.situacao === "em_acompanhamento").length,
    aguardandoRetorno: linhas.filter((l) => l.situacao === "aguardando_retorno").length,
    novosNoMes: linhas.filter((l) => diaBR(l.criado_em).startsWith(mes)).length,
  };
}

/** → [{ id, nome, nivel, unidade_academica: { sigla, instituicao } }] */
export async function listarCursos() {
  await espera(100);
  return cursos;
}

export async function listarFormasIngresso() {
  await espera(100);
  return formasIngresso;
}

/** Cria aluno + vínculo acadêmico. Erro de e-mail duplicado: { code: "23505" } (ajuste ao código do backend). */
export async function cadastrarAluno({ aluno, vinculo }) {
  await espera(300);
  const email = aluno.email.trim().toLowerCase();
  if (alunos.some((a) => a.email === email)) throw { code: "23505" };
  const novo = {
    id: novoId("a"), nome: aluno.nome.trim(), nome_social: aluno.nome_social?.trim() || null, email,
    data_nascimento: aluno.data_nascimento || null, criado_em: new Date().toISOString(), solicitacaoAberta: false,
    vinculos: [{
      id: novoId("v"), matricula: vinculo.matricula?.trim() || null, curso_id: Number(vinculo.curso_id),
      ano_ingresso: vinculo.ano_ingresso ? Number(vinculo.ano_ingresso) : null,
      forma_ingresso_id: vinculo.forma_ingresso_id ? Number(vinculo.forma_ingresso_id) : null,
    }],
  };
  alunos.push(novo);
  return { id: novo.id };
}

/** → { id, nome, matricula, curso, situacao } ou null */
export async function buscarAlunoResumo(id) {
  await espera(100);
  const a = alunos.find((x) => x.id === id);
  if (!a) return null;
  const { nome, matricula, curso, situacao } = linhaAluno(a);
  return { id, nome, matricula, curso, situacao };
}

export async function buscarAlunosParaAtendimento(termo) {
  await espera(150);
  const t = normalizar(termo);
  return alunos
    .map(linhaAluno)
    .filter((l) => normalizar([l.nome, l.nome_social, l.email, l.matricula].filter(Boolean).join(" ")).includes(t))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, 8)
    .map(({ id, nome, matricula, curso, situacao }) => ({ id, nome, matricula, curso, situacao }));
}

/** Prontuário → { aluno, vinculos, acompanhamentos } ou null */
export async function buscarAlunoDetalhe(id) {
  await espera();
  const a = alunos.find((x) => x.id === id);
  if (!a) return null;
  return {
    aluno: { id: a.id, nome: a.nome, nome_social: a.nome_social, email: a.email, data_nascimento: a.data_nascimento, criado_em: a.criado_em },
    vinculos: a.vinculos.map((v) => {
      const c = cursos.find((x) => x.id === v.curso_id);
      return {
        id: v.id, matricula: v.matricula, ano_ingresso: v.ano_ingresso,
        curso: c ? { nome: c.nome, nivel: c.nivel, unidade_academica: c.unidade_academica } : null,
        forma_ingresso: formasIngresso.find((f) => f.id === v.forma_ingresso_id) ?? null,
      };
    }),
    acompanhamentos: acompanhamentos
      .filter((c) => c.aluno_id === id)
      .sort((x, y) => (x.data_inicio < y.data_inicio ? 1 : -1))
      .map((c) => ({
        id: c.id, status: c.status, data_inicio: c.data_inicio, data_encerramento: c.data_encerramento,
        motivo_encerramento: c.motivo_encerramento, queixa_principal: c.queixa_principal,
        polo: polos.find((p) => p.id === c.polo_id) ?? null,
        responsavel: { nome: nomeEquipe(c.responsavel_id) },
        atendimento: atendimentos
          .filter((t) => t.acompanhamento_id === c.id)
          .sort((x, y) => (x.inicio < y.inicio ? 1 : -1))
          .map(({ id: tid, inicio, status, modalidade, duracao_minutos }) => ({ id: tid, inicio, status, modalidade, duracao_minutos })),
      })),
  };
}

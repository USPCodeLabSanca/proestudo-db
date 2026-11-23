/**
 * DADOS FICTÍCIOS EM MEMÓRIA — usados enquanto o backend não existe.
 * Nada aqui é persistido: recarregar a página volta ao estado inicial.
 * Os serviços (../alunoService.js e ../atendimentoService.js) são o único lugar que lê este arquivo;
 * ao integrar o backend, troque o corpo das funções deles por chamadas HTTP e apague esta pasta.
 */
import { hojeISO, deslocarDia } from "../../lib/format";

export const espera = (ms = 200) => new Promise((r) => setTimeout(r, ms));
let seq = 1000;
export const novoId = (prefixo) => `${prefixo}${++seq}`;

export const polos = [{ id: 1, nome: "UFSCar São Carlos" }, { id: 2, nome: "USP São Carlos" }];
export const canais = [{ id: 1, nome: "Indicação" }, { id: 2, nome: "Redes sociais" }, { id: 3, nome: "Cartaz" }, { id: 4, nome: "Professor" }];
export const formasIngresso = [{ id: 1, nome: "Vestibular" }, { id: 2, nome: "SISU" }, { id: 3, nome: "Transferência" }, { id: 4, nome: "Outra" }];
export const cursos = [
  { id: 1, nome: "Psicologia", nivel: "graduacao", unidade_academica: { sigla: "CECH", instituicao: "UFSCar" } },
  { id: 2, nome: "Engenharia Civil", nivel: "graduacao", unidade_academica: { sigla: "CCET", instituicao: "UFSCar" } },
  { id: 3, nome: "Administração", nivel: "graduacao", unidade_academica: { sigla: "CCHB", instituicao: "UFSCar" } },
  { id: 4, nome: "Computação", nivel: "graduacao", unidade_academica: { sigla: "CCET", instituicao: "UFSCar" } },
  { id: 5, nome: "Física", nivel: "graduacao", unidade_academica: { sigla: "IFSC", instituicao: "USP" } },
  { id: 6, nome: "Engenharia Elétrica", nivel: "graduacao", unidade_academica: { sigla: "EESC", instituicao: "USP" } },
];
export const temas = [
  { id: 1, nome: "Adaptação acadêmica" }, { id: 2, nome: "Organização de estudos" }, { id: 3, nome: "Ansiedade" },
  { id: 4, nome: "Planejamento acadêmico" }, { id: 5, nome: "Produtividade" }, { id: 6, nome: "Procrastinação" }, { id: 7, nome: "Concentração" },
];
export const intervencoes = [
  { id: 1, nome: "Plano semanal de estudos" }, { id: 2, nome: "Técnica Pomodoro" },
  { id: 3, nome: "Registro de rotina" }, { id: 4, nome: "Divisão de tarefas em etapas" },
];
export const materiais = [
  { id: 1, nome: "Planner semanal", tipo: "ferramenta" }, { id: 2, nome: "Guia de técnicas de estudo", tipo: "orientacao" },
  { id: 3, nome: "Cronograma de provas", tipo: "ferramenta" },
];
export const equipe = [
  { id: "m1", nome: "Lucas Ferreira" }, { id: "m2", nome: "Mariana Costa" },
  { id: "m3", nome: "Daniel Pereira" }, { id: "m4", nome: "Eduardo Costa" },
];

export const alunos = [];
export const acompanhamentos = [];
export const atendimentos = [];
export const retornos = [];

const NOMES = ["Ana Clara Souza", "Bruno Henrique Silva", "Carla Mendes Oliveira", "Daniel Ferreira Lima", "Eduardo Costa Pereira",
  "Fernanda Alves Rocha", "Gabriel Santos Martins", "Helena Barbosa Dias", "Igor Nascimento Cruz", "Juliana Pires Moura",
  "Kaique Ribeiro Gomes", "Larissa Teixeira Nunes", "Mateus Carvalho Araújo", "Natália Freitas Lopes", "Otávio Monteiro Reis",
  "Patrícia Duarte Campos", "Rafael Moreira Pinto", "Sofia Cardoso Melo", "Thiago Batista Farias", "Valentina Correia Rangel",
  "William Andrade Souza", "Yasmin Lacerda Vieira"];

const hora = (h) => `${String(h).padStart(2, "0")}:30:00-03:00`;

NOMES.forEach((nome, i) => {
  const hoje = hojeISO();
  const id = `a${i + 1}`;
  alunos.push({
    id, nome, nome_social: i === 3 ? "Dani Lima" : null, email: `aluno${i + 1}@exemplo.edu.br`,
    data_nascimento: `${2000 + (i % 6)}-0${1 + (i % 9)}-1${i % 9}`,
    criado_em: `${deslocarDia(hoje, -((i * 17) % 300))}T12:00:00-03:00`,
    solicitacaoAberta: i % 5 === 2,
    vinculos: [{ id: `v${i + 1}`, matricula: String(10000000 + ((i * 7919) % 89999999)), curso_id: cursos[i % cursos.length].id, ano_ingresso: 2020 + (i % 6), forma_ingresso_id: 1 + (i % 4) }],
  });

  const estado = i % 5; // 0,1: ativo · 3: encerrado · 2 e 4: sem acompanhamento
  if (![0, 1, 3].includes(estado)) return;
  const ac = {
    id: `c${i + 1}`, aluno_id: id, status: estado === 3 ? "encerrado" : "ativo",
    data_inicio: deslocarDia(hoje, -(40 + i * 9)), data_encerramento: estado === 3 ? deslocarDia(hoje, -10) : null,
    motivo_encerramento: estado === 3 ? "objetivo_atingido" : null,
    queixa_principal: "Dificuldade para organizar a rotina de estudos.",
    polo_id: 1 + (i % 2), responsavel_id: equipe[i % equipe.length].id, vinculo_academico_id: `v${i + 1}`,
  };
  acompanhamentos.push(ac);
  for (let k = 0; k < 2 + (i % 3); k++) {
    const futuro = k === 0 && estado !== 3 && i % 4 === 0;
    atendimentos.push({
      id: `t${atendimentos.length + 1}`, acompanhamento_id: ac.id, aluno_id: id,
      inicio: `${deslocarDia(hoje, futuro ? 2 + (i % 5) : -(k * 8 + (i % 6)))}T${hora(8 + ((i + k) % 9))}`,
      duracao_minutos: 50, modalidade: (i + k) % 3 === 0 ? "remoto" : "presencial",
      status: futuro ? "agendado" : (k + i) % 7 === 0 ? "falta" : "realizado",
      atendente_id: ac.responsavel_id, temaIds: futuro ? [] : [temas[(i + k) % temas.length].id],
      intervencoes: [], materiais: [], encaminhamentos: [], solicitou_retorno: null,
    });
  }
});

export const nomeEquipe = (id) => equipe.find((m) => m.id === id)?.nome ?? "—";

export function garantirMembro(m) {
  if (!equipe.some((x) => x.id === m.id)) equipe.push({ id: m.id, nome: m.nome ?? "Você" });
}

/** Linha da lista de alunos (equivale à consulta que o backend fará). */
export function linhaAluno(a) {
  const acs = acompanhamentos.filter((c) => c.aluno_id === a.id);
  const ativos = acs.filter((c) => c.status === "ativo").length;
  const v = a.vinculos[0];
  const curso = v ? cursos.find((c) => c.id === v.curso_id) : null;
  const realizados = atendimentos.filter((t) => t.aluno_id === a.id && t.status === "realizado").map((t) => t.inicio).sort();
  return {
    id: a.id, nome: a.nome, nome_social: a.nome_social, email: a.email, criado_em: a.criado_em,
    matricula: v?.matricula ?? null, curso: curso?.nome ?? null,
    situacao: ativos ? "em_acompanhamento" : a.solicitacaoAberta ? "aguardando_retorno" : acs.length ? "finalizado" : "sem_acompanhamento",
    ultimo_atendimento: realizados.at(-1) ?? null,
  };
}

/** Linha da lista de atendimentos. */
export function linhaAtendimento(t) {
  const aluno = alunos.find((a) => a.id === t.aluno_id);
  const l = linhaAluno(aluno);
  return {
    id: t.id, inicio: t.inicio, status: t.status, modalidade: t.modalidade, duracao_minutos: t.duracao_minutos,
    aluno_id: t.aluno_id, aluno_nome: aluno.nome, matricula: l.matricula, curso: l.curso,
    atendente_id: t.atendente_id, atendente_nome: nomeEquipe(t.atendente_id),
    temas: (t.temaIds ?? []).map((id) => temas.find((x) => x.id === id)?.nome).filter(Boolean).sort().join(", "),
    acompanhamento_id: t.acompanhamento_id,
    retorno_status: t.retorno_status ?? null,
    resumo: t.resumo ?? null,
    observacoes: t.observacoes ?? null,
  };
}

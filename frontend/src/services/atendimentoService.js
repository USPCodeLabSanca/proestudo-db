/**
 * Serviço de atendimentos. HOJE usa dados fictícios (services/mock/store.js).
 * Ao integrar o backend, mantenha as assinaturas e os formatos de retorno e troque só o corpo das funções.
 * Num backend com transação, registrarAtendimento vira uma única chamada (um POST com todas as listas).
 */
import {
  espera, alunos, acompanhamentos, atendimentos, retornos, temas, intervencoes, materiais, polos, canais, equipe,
  linhaAtendimento, nomeEquipe, novoId, garantirMembro,
} from "./mock/store";
import { normalizar, hojeISO, diaBR } from "../lib/format";

/** → { dados: [{id, inicio, status, modalidade, duracao_minutos, aluno_id, aluno_nome, matricula, curso, atendente_id, atendente_nome, temas}], total } */
export async function listarAtendimentos({ busca = "", de = "", ate = "", atendenteId = "", modalidade = "", status = "", pagina = 1, limite = 8 }) {
  await espera();
  const termo = normalizar(busca);
  const linhas = atendimentos
    .map(linhaAtendimento)
    .filter((l) => {
      const dia = diaBR(l.inicio);
      return (
        (!termo || normalizar(`${l.aluno_nome} ${l.atendente_nome} ${l.temas}`).includes(termo)) &&
        (!de || dia >= de) && (!ate || dia <= ate) &&
        (!atendenteId || l.atendente_id === atendenteId) &&
        (!modalidade || l.modalidade === modalidade) &&
        (!status || l.status === status)
      );
    })
    .sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
  const inicio = (pagina - 1) * limite;
  return { dados: linhas.slice(inicio, inicio + limite), total: linhas.length };
}

/** → { total, realizados, pendentes, esteMes } */
export async function resumoAtendimentos() {
  await espera();
  const mes = hojeISO().slice(0, 7);
  return {
    total: atendimentos.length,
    realizados: atendimentos.filter((t) => t.status === "realizado").length,
    agendados: atendimentos.filter((t) => t.status === "agendado").length,
    retornosPendentes: retornos.filter((r) => r.status === "pendente").length,
    esteMes: atendimentos.filter((t) => diaBR(t.inicio).startsWith(mes)).length,
  };
}

/** → [{ id, nome }] */
export async function listarEquipe() {
  await espera(100);
  return [...equipe];
}

/** Listas dos selects do formulário → { temas, intervencoes, materiais, polos, canais } */
export async function carregarOpcoes() {
  await espera(100);
  return { temas, intervencoes, materiais, polos, canais };
}

/** → [{ id, data_inicio, queixa_principal, polo: { nome }, responsavel: { nome } }] */
export async function listarAcompanhamentosAtivos(alunoId) {
  await espera(150);
  return acompanhamentos
    .filter((c) => c.aluno_id === alunoId && c.status === "ativo")
    .sort((x, y) => (x.data_inicio < y.data_inicio ? 1 : -1))
    .map((c) => ({
      id: c.id, data_inicio: c.data_inicio, queixa_principal: c.queixa_principal,
      polo: polos.find((p) => p.id === c.polo_id) ?? null, responsavel: { nome: nomeEquipe(c.responsavel_id) },
    }));
}

/** `membro` = usuário logado ({ id, nome }). → { id } */
export async function iniciarAcompanhamento({ alunoId, poloId, queixa }, membro) {
  await espera(300);
  garantirMembro(membro);
  const aluno = alunos.find((a) => a.id === alunoId);
  const novo = {
    id: novoId("c"), aluno_id: alunoId, status: "ativo", data_inicio: hojeISO(), data_encerramento: null,
    motivo_encerramento: null, queixa_principal: queixa?.trim() || null, polo_id: Number(poloId),
    responsavel_id: membro.id, vinculo_academico_id: aluno?.vinculos[0]?.id ?? null,
  };
  acompanhamentos.push(novo);
  return { id: novo.id };
}

/**
 * `d` = { acompanhamentoId, atendenteId, inicio (ISO com fuso), duracao, modalidade, status, demanda, outras, resumo,
 * observacoes, solicitouRetorno, temaIds[], intervencoes{id: descricao}, materiais{id: forma_uso}, encaminhamentos[{destino, motivo}] }
 * → { id }
 */
export async function registrarAtendimento(d, membro) {
  await espera(400);
  garantirMembro(membro);
  const ac = acompanhamentos.find((c) => c.id === d.acompanhamentoId);
  if (!ac) throw { code: "404" };
  const novo = {
    id: novoId("t"), acompanhamento_id: ac.id, aluno_id: ac.aluno_id, inicio: d.inicio,
    duracao_minutos: d.duracao ? Number(d.duracao) : null, modalidade: d.modalidade, status: "realizado",
    atendente_id: d.atendenteId, temaIds: [...d.temaIds],
    demanda_especifica: d.demanda?.trim() || null, outras_demandas: d.outras?.trim() || null,
    resumo: d.resumo?.trim() || null, observacoes: d.observacoes?.trim() || null, solicitou_retorno: d.solicitouRetorno,
    intervencoes: Object.entries(d.intervencoes).map(([id, descricao]) => ({ intervencao_id: Number(id), descricao })),
    materiais: Object.entries(d.materiais).map(([id, forma_uso]) => ({ material_id: Number(id), forma_uso })),
    encaminhamentos: d.encaminhamentos.filter((e) => e.destino.trim()), retorno_status: null,
  };
  atendimentos.push(novo);
  if (d.retorno === "pendente") {
    retornos.push({ id: novoId("r"), atendimento_id: novo.id, acompanhamento_id: ac.id, aluno_id: ac.aluno_id, responsavel_id: d.atendenteId, status: "pendente" });
    novo.retorno_status = "pendente";
  } else if (d.retorno === "agendado") {
    novo.retorno_status = "agendado";
    await agendarAtendimento({ acompanhamentoId: ac.id, inicio: d.retornoInicio, modalidade: d.retornoModalidade, atendenteId: d.atendenteId }, membro);
  } else if (d.retorno === "encerrado") {
    novo.retorno_status = "encerrado";
  }
  return { id: novo.id };
}

/** Cria apenas a consulta futura; os dados clínicos são preenchidos no registro realizado. */
export async function agendarAtendimento(d, membro) {
  await espera(300);
  garantirMembro(membro);
  const ac = acompanhamentos.find((c) => c.id === d.acompanhamentoId && c.status === "ativo");
  if (!ac) throw { code: "404" };
  const novo = {
    id: novoId("t"), acompanhamento_id: ac.id, aluno_id: ac.aluno_id, inicio: d.inicio,
    duracao_minutos: null, modalidade: d.modalidade, status: "agendado", atendente_id: d.atendenteId,
    temaIds: [], intervencoes: [], materiais: [], encaminhamentos: [], solicitou_retorno: null, resumo: null,
  };
  atendimentos.push(novo);
  return { id: novo.id };
}

export async function listarRetornosPendentes() {
  await espera(80);
  return retornos.filter((r) => r.status === "pendente").map((r) => ({ ...r, aluno_nome: alunos.find((a) => a.id === r.aluno_id)?.nome, responsavel_nome: nomeEquipe(r.responsavel_id) }));
}


/** Resumo dos indicadores exibidos na Visão Geral. */
export async function resumoVisaoGeral() {
  await espera(150);

  return {
    realizados: atendimentos.filter(
      (t) => t.status === "realizado"
    ).length,

    agendados: atendimentos.filter(
      (t) => t.status === "agendado"
    ).length,

    solicitacoes: alunos.filter(
      (a) => a.solicitacaoAberta
    ).length,

    acompanhamentosAtivos: acompanhamentos.filter(
      (a) => a.status === "ativo"
    ).length,

    retornosPendentes: retornos.filter(
      (r) => r.status === "pendente"
    ).length,
  };
}


/** Quantidade de atendimentos por status. */
export async function resumoStatusAtendimentos() {
  await espera(150);

  return {
    realizados: atendimentos.filter(
      (t) => t.status === "realizado"
    ).length,

    agendados: atendimentos.filter(
      (t) => t.status === "agendado"
    ).length,

    faltas: atendimentos.filter(
      (t) => t.status === "falta"
    ).length,
  };
}

/** Evolução dos atendimentos realizados nas últimas 4 semanas. */

/** Evolução dos atendimentos nas últimas quatro semanas. */
export async function resumoEvolucaoAtendimentos() {
  await espera(150);

  const hoje = new Date(`${hojeISO()}T12:00:00`);

  // Início do período: 21 dias atrás.
  const inicioPeriodo = new Date(hoje);
  inicioPeriodo.setDate(hoje.getDate() - 21);

  // Cria quatro semanas.
  const semanas = Array.from({ length: 4 }, (_, i) => {
    const inicio = new Date(inicioPeriodo);
    inicio.setDate(inicioPeriodo.getDate() + i * 7);

    const fim = new Date(inicio);
    fim.setDate(inicio.getDate() + 6);

    const formatarData = (data) =>
      data.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
      });

    return {
      periodo: `${formatarData(inicio)} - ${formatarData(fim)}`,
      realizados: 0,
      agendados: 0,
    };
  });

  // Distribui os atendimentos nas semanas correspondentes.
  atendimentos.forEach((atendimento) => {
    if (
      atendimento.status !== "realizado" &&
      atendimento.status !== "agendado"
    ) {
      return;
    }

    const data = new Date(
      `${atendimento.inicio.slice(0, 10)}T12:00:00`
    );

    const diferenca = data - inicioPeriodo;
    const indiceSemana = Math.floor(
      diferenca / (7 * 24 * 60 * 60 * 1000)
    );

    if (indiceSemana >= 0 && indiceSemana < 4) {
      semanas[indiceSemana][atendimento.status === "realizado"
        ? "realizados"
        : "agendados"]++;
    }
  });

  return semanas;
}

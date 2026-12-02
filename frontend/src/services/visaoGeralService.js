import { supabase } from "../lib/supabase";
import { hojeISO } from "../lib/format";

const DIA_MS = 24 * 60 * 60 * 1000;
const PAGINA_CONSULTA = 1000;

async function consultarTudo(criarConsulta) {
  const linhas = [];
  for (let inicio = 0; ; inicio += PAGINA_CONSULTA) {
    const { data, error } = await criarConsulta(inicio, inicio + PAGINA_CONSULTA - 1);
    if (error) throw error;
    linhas.push(...(data ?? []));
    if (!data || data.length < PAGINA_CONSULTA) return linhas;
  }
}

function lotes(lista, tamanho = 100) {
  return Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, indice) => lista.slice(indice * tamanho, (indice + 1) * tamanho));
}

function dataLocal(valor) {
  const [ano, mes, dia] = valor.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia
    ? data
    : null;
}

function isoLocal(data) {
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, "0")}-${String(data.getUTCDate()).padStart(2, "0")}`;
}

function inicioDiaSaoPaulo(data) {
  const [ano, mes, dia] = data.split("-").map(Number);
  const base = Date.UTC(ano, mes - 1, dia);
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(base));
  const valores = Object.fromEntries(partes.map(({ type, value }) => [type, Number(value)]));
  const representadoComoUtc = Date.UTC(valores.year, valores.month - 1, valores.day, valores.hour, valores.minute, valores.second);
  const offset = representadoComoUtc - base;
  return new Date(base - offset).toISOString();
}

function limites(dataInicio, dataFim) {
  const inicioLocal = dataLocal(dataInicio);
  const fimLocal = dataLocal(dataFim);
  if (!inicioLocal || !fimLocal || inicioLocal > fimLocal) return null;
  const fimExclusivo = new Date(fimLocal);
  fimExclusivo.setUTCDate(fimExclusivo.getUTCDate() + 1);
  return {
    dataInicio,
    dataFim,
    inicio: inicioDiaSaoPaulo(dataInicio),
    fim: inicioDiaSaoPaulo(isoLocal(fimExclusivo)),
    dias: Math.round((fimLocal - inicioLocal) / DIA_MS) + 1,
  };
}

export function resolverPeriodo(filtro) {
  if (filtro.tipo === "primeiro-semestre" || filtro.tipo === "ano-todo") {
    const ano = String(filtro.ano ?? "").padStart(4, "0");
    const fim = filtro.tipo === "primeiro-semestre" ? "06-30" : "12-31";
    const range = /^\d{4}$/.test(ano) ? limites(`${ano}-01-01`, `${ano}-${fim}`) : null;
    return range ? { range } : { erro: "Informe um ano válido." };
  }

  if (filtro.tipo === "personalizado") {
    if (!filtro.dataInicio || !filtro.dataFim) return { erro: "Informe as datas inicial e final do período." };
    const range = limites(filtro.dataInicio, filtro.dataFim);
    return range ? { range } : { erro: "O intervalo informado é inválido. Confira as datas." };
  }

  const hoje = hojeISO();
  const hojeData = dataLocal(hoje);
  if (filtro.tipo === "todos-os-tempos") {
    return { range: { dataInicio: hoje, dataFim: hoje, inicio: null, fim: null, dias: 0, todosTempos: true } };
  }

  let inicio = new Date(hojeData);
  const meses = { "ultimo-mes": 1, "ultimo-semestre": 6, "ultimo-ano": 12 }[filtro.tipo];
  if (meses) {
    const dia = inicio.getUTCDate();
    inicio.setUTCDate(1);
    inicio.setUTCMonth(inicio.getUTCMonth() - meses);
    const ultimoDiaDoMes = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 0)).getUTCDate();
    inicio.setUTCDate(Math.min(dia, ultimoDiaDoMes));
  } else {
    inicio.setUTCDate(inicio.getUTCDate() - 6);
  }
  return { range: limites(isoLocal(inicio), hoje) };
}

function aplicarPeriodo(query, campo, range) {
  if (range.todosTempos) return query;
  return query.gte(campo, range.inicio).lt(campo, range.fim);
}

function aplicarAtendente(query, atendenteId, campo = "atendente_id") {
  return atendenteId && atendenteId !== "todos" ? query.eq(campo, atendenteId) : query;
}

async function contar(query) {
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

export async function resumoIndicadores(range, atendenteId = "todos", responsavelRetornoId = atendenteId) {
  const atendimentosBase = (status) => aplicarAtendente(
    aplicarPeriodo(supabase.from("atendimento").select("id", { count: "exact", head: true }).eq("status", status), "inicio", range),
    atendenteId,
  );
  const solicitacoes = aplicarPeriodo(
    supabase.from("solicitacao").select("id", { count: "exact", head: true }).eq("status", "pendente"),
    "recebida_em", range,
  );
  const acompanhamentos = aplicarAtendente(
    supabase.from("acompanhamento").select("id", { count: "exact", head: true }).eq("status", "ativo"),
    atendenteId, "responsavel_id",
  );

  const [realizados, agendados, solicitacoesCount, acompanhamentosAtivos, retornos] = await Promise.all([
    contar(atendimentosBase("realizado")),
    contar(atendimentosBase("agendado")),
    contar(solicitacoes),
    contar(acompanhamentos),
    listarRetornosPendentes(responsavelRetornoId),
  ]);
  return { realizados, agendados, solicitacoes: solicitacoesCount, acompanhamentosAtivos, retornosPendentes: retornos.length };
}

async function buscarAtendimentos(range, atendenteId, statuses) {
  return consultarTudo((inicio, fim) => {
    let query = aplicarPeriodo(
      supabase.from("atendimento").select("id, inicio, status").in("status", statuses),
      "inicio", range,
    );
    query = aplicarAtendente(query, atendenteId);
    return query.order("id").range(inicio, fim);
  });
}

export async function resumoStatusAtendimentos(range, atendenteId = "todos") {
  const atendimentos = await buscarAtendimentos(range, atendenteId, ["realizado", "agendado", "falta"]);
  return atendimentos.reduce((resumo, item) => {
    if (item.status === "realizado") resumo.realizados += 1;
    if (item.status === "agendado") resumo.agendados += 1;
    if (item.status === "falta") resumo.faltas += 1;
    return resumo;
  }, { realizados: 0, agendados: 0, faltas: 0 });
}

function criarFaixas(range) {
  const inicio = dataLocal(range.dataInicio);
  const fim = dataLocal(range.dataFim);
  const dias = range.dias;
  const tipo = dias <= 14 ? "dia" : dias <= 70 ? "semana" : dias <= 370 ? "mes" : "trimestre";
  const faixas = [];
  let cursor = new Date(inicio);
  if (tipo === "semana") cursor.setUTCDate(cursor.getUTCDate() - ((cursor.getUTCDay() + 6) % 7));
  if (tipo === "mes") cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), 1));
  if (tipo === "trimestre") cursor = new Date(Date.UTC(cursor.getUTCFullYear(), Math.floor(cursor.getUTCMonth() / 3) * 3, 1));

  while (cursor <= fim) {
    const proximo = new Date(cursor);
    if (tipo === "dia") proximo.setUTCDate(proximo.getUTCDate() + 1);
    if (tipo === "semana") proximo.setUTCDate(proximo.getUTCDate() + 7);
    if (tipo === "mes") proximo.setUTCMonth(proximo.getUTCMonth() + 1);
    if (tipo === "trimestre") proximo.setUTCMonth(proximo.getUTCMonth() + 3);
    const formatar = (data) => data.toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" });
    const chaveInicio = isoLocal(cursor);
    const chaveFim = isoLocal(proximo);
    faixas.push({
      inicio: new Date(inicioDiaSaoPaulo(chaveInicio)),
      fim: new Date(inicioDiaSaoPaulo(chaveFim)),
      periodo: tipo === "dia" ? formatar(cursor) : tipo === "semana" ? `${formatar(cursor)}–${formatar(new Date(proximo.getTime() - DIA_MS))}` : tipo === "trimestre" ? `T${Math.floor(cursor.getUTCMonth() / 3) + 1}/${cursor.getUTCFullYear()}` : formatar(cursor),
      realizados: 0,
      agendados: 0,
    });
    cursor = proximo;
  }
  return faixas;
}

export async function resumoEvolucaoAtendimentos(range, atendenteId = "todos") {
  const atendimentos = await buscarAtendimentos(range, atendenteId, ["realizado", "agendado"]);
  let rangeEvolucao = range;
  if (range.todosTempos) {
    if (!atendimentos.length) return [];
    const formatarDataSP = (valor) => {
      const partes = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
      }).formatToParts(new Date(valor));
      const data = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
      return `${data.year}-${data.month}-${data.day}`;
    };
    const datas = atendimentos.map(({ inicio }) => formatarDataSP(inicio)).sort();
    rangeEvolucao = limites(datas[0], datas[datas.length - 1]);
  }
  const faixas = criarFaixas(rangeEvolucao);
  for (const atendimento of atendimentos) {
    const data = new Date(atendimento.inicio);
    const faixa = faixas.find((item) => data >= item.inicio && data < item.fim);
    if (faixa) faixa[atendimento.status === "realizado" ? "realizados" : "agendados"] += 1;
  }
  return faixas.map(({ periodo, realizados, agendados }) => ({ periodo, realizados, agendados }));
}

export async function temasMaisFrequentes(range, atendenteId = "todos") {
  const [temasResult, atendimentos] = await Promise.all([
    supabase.from("tema").select("id, nome").eq("ativo", true),
    buscarAtendimentos(range, atendenteId, ["realizado"]),
  ]);
  if (temasResult.error) throw temasResult.error;
  if (!atendimentos.length || !temasResult.data?.length) return [];

  const temaIds = temasResult.data.map(({ id }) => id);
  const relacoes = (await Promise.all(lotes(atendimentos.map(({ id }) => id)).map((ids) => consultarTudo((inicio, fim) => supabase
    .from("atendimento_tema")
    .select("atendimento_id, tema_id")
    .in("atendimento_id", ids)
    .in("tema_id", temaIds)
    .order("atendimento_id").order("tema_id").range(inicio, fim))))).flat();

  const nomes = new Map(temasResult.data.map((tema) => [tema.id, tema.nome]));
  const idsPorTema = new Map();
  for (const relacao of relacoes ?? []) {
    if (!idsPorTema.has(relacao.tema_id)) idsPorTema.set(relacao.tema_id, new Set());
    idsPorTema.get(relacao.tema_id).add(relacao.atendimento_id);
  }
  return [...idsPorTema.entries()]
    .map(([id, atendimentosIds]) => ({ id, nome: nomes.get(id), quantidade: atendimentosIds.size }))
    .sort((a, b) => b.quantidade - a.quantidade || a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, 4);
}

export async function listarRetornosPendentes(atendenteId = "todos") {
  const acompanhamentos = await consultarTudo((inicio, fim) => {
    let query = supabase.from("acompanhamento").select("id, aluno_id, responsavel_id").eq("status", "ativo");
    query = aplicarAtendente(query, atendenteId, "responsavel_id");
    return query.order("id").range(inicio, fim);
  });
  if (!acompanhamentos?.length) return [];

  const ids = acompanhamentos.map(({ id }) => id);
  const alunosIds = [...new Set(acompanhamentos.map(({ aluno_id }) => aluno_id))];
  const equipeIds = [...new Set(acompanhamentos.map(({ responsavel_id }) => responsavel_id).filter(Boolean))];
  const [atendimentos, alunosData, equipeData] = await Promise.all([
    Promise.all(lotes(ids, 100).map((lote) => consultarTudo((inicio, fim) => supabase.from("atendimento").select("id, acompanhamento_id, inicio, status, solicitou_retorno").in("acompanhamento_id", lote).in("status", ["realizado", "agendado"]).order("id").range(inicio, fim)))).then((paginas) => paginas.flat()),
    Promise.all(lotes(alunosIds, 100).map((lote) => consultarTudo((inicio, fim) => supabase.from("aluno").select("id, nome, nome_social").in("id", lote).order("id").range(inicio, fim)))).then((paginas) => paginas.flat()),
    Promise.all(lotes(equipeIds, 100).map((lote) => consultarTudo((inicio, fim) => supabase.from("membro_equipe").select("id, nome").in("id", lote).order("id").range(inicio, fim)))).then((paginas) => paginas.flat()),
  ]);

  const porAcompanhamento = new Map();
  for (const atendimento of atendimentos) {
    if (!porAcompanhamento.has(atendimento.acompanhamento_id)) porAcompanhamento.set(atendimento.acompanhamento_id, []);
    porAcompanhamento.get(atendimento.acompanhamento_id).push(atendimento);
  }
  const alunos = new Map(alunosData.map((aluno) => [aluno.id, aluno]));
  const equipe = new Map(equipeData.map((membro) => [membro.id, membro.nome]));
  const agora = Date.now();

  return acompanhamentos.flatMap((acompanhamento) => {
    const sessoes = porAcompanhamento.get(acompanhamento.id) ?? [];
    const realizados = sessoes.filter((item) => item.status === "realizado").sort((a, b) => Date.parse(b.inicio) - Date.parse(a.inicio));
    const ultimo = realizados[0];
    const temAgendamentoFuturo = sessoes.some((item) => item.status === "agendado" && Date.parse(item.inicio) > agora);
    const aluno = alunos.get(acompanhamento.aluno_id);
    if (!ultimo?.solicitou_retorno || temAgendamentoFuturo || !aluno) return [];
    return [{
      acompanhamentoId: acompanhamento.id,
      alunoId: aluno.id,
      nome: aluno.nome_social || aluno.nome,
      ultimoAtendimento: ultimo.inicio,
      responsavel: equipe.get(acompanhamento.responsavel_id) ?? null,
    }];
  }).sort((a, b) => Date.parse(a.ultimoAtendimento) - Date.parse(b.ultimoAtendimento));
}

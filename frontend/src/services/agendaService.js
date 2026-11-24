import { supabase } from "../lib/supabase";
import { MODALIDADE } from "../lib/rotulos";

const TAMANHO_PAGINA = 1000;
const TAMANHO_LOTE = 100;

function dataIso(data) {
  const [ano, mes, dia] = data.split("-").map(Number);
  const resultado = new Date(Date.UTC(ano, mes - 1, dia));
  if (resultado.getUTCFullYear() !== ano || resultado.getUTCMonth() !== mes - 1 || resultado.getUTCDate() !== dia) {
    throw new Error("Data inválida para consulta da Agenda.");
  }
  return resultado;
}

function inicioDoDiaSaoPaulo(data) {
  const dataUtc = dataIso(data);
  const base = Date.UTC(dataUtc.getUTCFullYear(), dataUtc.getUTCMonth(), dataUtc.getUTCDate());
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(base));
  const valores = Object.fromEntries(partes.map(({ type, value }) => [type, Number(value)]));
  const representadoComoUtc = Date.UTC(valores.year, valores.month - 1, valores.day, valores.hour, valores.minute, valores.second);
  return new Date(base - (representadoComoUtc - base)).toISOString();
}

function formatarDataIso(data) {
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, "0")}-${String(data.getUTCDate()).padStart(2, "0")}`;
}

function lotes(valores) {
  return Array.from({ length: Math.ceil(valores.length / TAMANHO_LOTE) }, (_, indice) =>
    valores.slice(indice * TAMANHO_LOTE, (indice + 1) * TAMANHO_LOTE));
}

async function consultarTudo(criarConsulta) {
  const linhas = [];
  for (let inicio = 0; ; inicio += TAMANHO_PAGINA) {
    const { data, error } = await criarConsulta(inicio, inicio + TAMANHO_PAGINA - 1);
    if (error) throw error;
    linhas.push(...(data ?? []));
    if (!data || data.length < TAMANHO_PAGINA) return linhas;
  }
}

async function consultarPorIds(tabela, campos, ids) {
  if (!ids.length) return [];
  const paginas = await Promise.all(lotes([...new Set(ids)]).map((lote) => consultarTudo((inicio, fim) =>
    supabase.from(tabela).select(campos).in("id", lote).order("id").range(inicio, fim))));
  return paginas.flat();
}

async function buscarAtendimentosAgendados({ de, ate, depoisDe, perfil }) {
  let acompanhamentosDoAtendente = null;
  if (perfil.papel === "atendente") {
    const acompanhamentos = await consultarTudo((inicio, fim) => supabase
      .from("acompanhamento").select("id").eq("responsavel_id", perfil.id).order("id").range(inicio, fim));
    acompanhamentosDoAtendente = acompanhamentos.map(({ id }) => id);
    if (!acompanhamentosDoAtendente.length) return [];
  }

  const intervalos = [];
  if (de && ate) {
    const fim = dataIso(ate);
    fim.setUTCDate(fim.getUTCDate() + 1);
    intervalos.push({
      inicio: inicioDoDiaSaoPaulo(de),
      fim: inicioDoDiaSaoPaulo(formatarDataIso(fim)),
    });
  }
  if (depoisDe) intervalos.push({ inicio: depoisDe, fim: null });

  const resultados = await Promise.all(intervalos.map(async ({ inicio, fim }) => {
    const buscar = (acompanhamentoIds) => consultarTudo((paginaInicio, paginaFim) => {
      let query = supabase.from("atendimento")
        .select("id, acompanhamento_id, atendente_id, inicio, duracao_minutos, modalidade, status")
        .eq("status", "agendado")
        .gte("inicio", inicio);
      if (fim) query = query.lt("inicio", fim);
      if (acompanhamentoIds) query = query.in("acompanhamento_id", acompanhamentoIds);
      return query.order("inicio").order("id").range(paginaInicio, paginaFim);
    });
    if (!acompanhamentosDoAtendente) return buscar(null);
    const paginas = await Promise.all(lotes(acompanhamentosDoAtendente).map((lote) => buscar(lote)));
    return paginas.flat();
  }));

  return [...new Map(resultados.flat().map((item) => [item.id, item])).values()];
}

function mapearCompromisso(atendimento, acompanhamento, aluno, profissionais, perfil) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(atendimento.inicio));
  const valores = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  const data = new Date(Number(valores.year), Number(valores.month) - 1, Number(valores.day));
  const inicio = `${valores.hour}:${valores.minute}`;
  const duracao = Number(atendimento.duracao_minutos) || 60;
  const fimMinutos = Number(valores.hour) * 60 + Number(valores.minute) + duracao;
  const fim = `${String(Math.floor(fimMinutos / 60) % 24).padStart(2, "0")}:${String(fimMinutos % 60).padStart(2, "0")}`;
  const modalidade = MODALIDADE[atendimento.modalidade] ?? atendimento.modalidade ?? "Modalidade não informada";
  const atendente = ["administrador", "supervisor"].includes(perfil.papel)
    ? profissionais.get(atendimento.atendente_id) ?? null
    : null;
  const titulo = `Atendimento - ${aluno?.nome_social || aluno?.nome || "Aluno"}`;
  return {
    id: atendimento.id,
    data,
    inicio,
    fim,
    titulo,
    modalidade,
    atendente,
    rotuloMes: [titulo, modalidade, atendente].filter(Boolean).join(" · "),
    detalhes: [`${inicio}–${fim}`, modalidade, atendente && `Atendente: ${atendente}`].filter(Boolean).join(" · "),
    instante: Date.parse(atendimento.inicio),
  };
}

async function enriquecerCompromissos(atendimentos, perfil) {
  if (!atendimentos.length) return [];
  const acompanhamentos = await consultarPorIds("acompanhamento", "id, aluno_id", atendimentos.map(({ acompanhamento_id }) => acompanhamento_id));
  const acompanhamentoPorId = new Map(acompanhamentos.map((item) => [item.id, item]));
  const alunos = await consultarPorIds("aluno", "id, nome, nome_social", acompanhamentos.map(({ aluno_id }) => aluno_id));
  const alunoPorId = new Map(alunos.map((item) => [item.id, item]));
  const equipe = await consultarPorIds("membro_equipe", "id, nome", atendimentos.map(({ atendente_id }) => atendente_id).filter(Boolean));
  const profissionais = new Map(equipe.map(({ id, nome }) => [id, nome]));
  return atendimentos.map((atendimento) => {
    const acompanhamento = acompanhamentoPorId.get(atendimento.acompanhamento_id);
    return mapearCompromisso(atendimento, acompanhamento, alunoPorId.get(acompanhamento?.aluno_id), profissionais, perfil);
  });
}

/** Consulta compromissos agendados no período e restringe atendentes aos acompanhamentos sob sua responsabilidade atual. */
export async function listarCompromissosAgenda({ de, ate, perfil }) {
  if (!perfil?.id || !perfil?.papel) return [];
  const atendimentos = await buscarAtendimentosAgendados({ de, ate, perfil });
  return enriquecerCompromissos(atendimentos, perfil);
}

/** Consulta a lista cronológica de próximos compromissos visíveis ao perfil autenticado. */
export async function listarProximosCompromissosAgenda(perfil, agora = new Date()) {
  if (!perfil?.id || !perfil?.papel) return [];
  const atendimentos = await buscarAtendimentosAgendados({ depoisDe: agora.toISOString(), perfil });
  return (await enriquecerCompromissos(atendimentos, perfil)).sort((a, b) => a.instante - b.instante);
}

import { api } from "../lib/api";
import { hojeISO } from "../lib/format";

const DIA_MS = 86400000;
const cache = new Map();
const dataLocal = (s) => { const [a, m, d] = s.split("-").map(Number); return new Date(Date.UTC(a, m - 1, d)); };
const isoLocal = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
function inicioDiaSP(data) {
  const base = dataLocal(data);
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(base);
  const v = Object.fromEntries(partes.map(({ type, value }) => [type, Number(value)]));
  return new Date(base.getTime() - (Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - base.getTime())).toISOString();
}
function limites(de, ate) {
  const a = dataLocal(de), b = dataLocal(ate);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || a > b) return null;
  return { dataInicio: de, dataFim: ate, inicio: inicioDiaSP(de), fim: inicioDiaSP(isoLocal(new Date(b.getTime() + DIA_MS))), dias: Math.round((b - a) / DIA_MS) + 1 };
}
export function resolverPeriodo(filtro) {
  if (filtro.tipo === "primeiro-semestre" || filtro.tipo === "ano-todo") {
    const ano = String(filtro.ano ?? "").padStart(4, "0");
    const fim = filtro.tipo === "primeiro-semestre" ? "06-30" : "12-31";
    const range = /^\d{4}$/.test(ano) ? limites(`${ano}-01-01`, `${ano}-${fim}`) : null;
    return range ? { range } : { erro: "Informe um ano válido." };
  }

  const hoje = hojeISO();
  if (filtro.tipo === "personalizado") {
    if (!filtro.dataInicio || !filtro.dataFim) return { erro: "Informe as datas inicial e final do período." };
    const range = limites(filtro.dataInicio, filtro.dataFim);
    return range ? { range } : { erro: "O intervalo informado é inválido. Confira as datas." };
  }
  if (filtro.tipo === "todos-os-tempos") return { range: { dataInicio: null, dataFim: null, inicio: null, fim: null, dias: 0, todosTempos: true } };
  const inicio = dataLocal(hoje);
  const meses = { "ultimo-mes": 1, "ultimo-semestre": 6, "ultimo-ano": 12 }[filtro.tipo];
  if (meses) { const dia = inicio.getUTCDate(); inicio.setUTCDate(1); inicio.setUTCMonth(inicio.getUTCMonth() - meses); inicio.setUTCDate(Math.min(dia, new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 0)).getUTCDate())); }
  else inicio.setUTCDate(inicio.getUTCDate() - 6);
  return { range: limites(isoLocal(inicio), hoje) };
}

async function carregar(range, atendenteId = "todos") {
  const chave = JSON.stringify([range?.dataInicio ?? null, range?.dataFim ?? null, atendenteId]);
  if (!cache.has(chave)) {
    const query = { de: range?.dataInicio || undefined, ate: range?.dataFim || undefined, atendente_id: atendenteId };
    const promessa = api.get("/dashboard", query);
    cache.set(chave, promessa);
    promessa.then(() => cache.delete(chave), () => cache.delete(chave));
  }
  return cache.get(chave);
}

export async function resumoIndicadores(range, atendenteId = "todos") {
  const d = await carregar(range, atendenteId);
  return { realizados: d.atendimentos.filter((x) => x.status === "realizado").length,
    agendados: d.atendimentos.filter((x) => x.status === "agendado").length,
    solicitacoes: d.solicitacoes, acompanhamentosAtivos: d.acompanhamentosAtivos, retornosPendentes: d.retornos.length };
}
export async function resumoStatusAtendimentos(range, atendenteId = "todos") {
  const a = (await carregar(range, atendenteId)).atendimentos;
  return a.reduce((r, x) => { if (x.status === "realizado") r.realizados++; if (x.status === "agendado") r.agendados++; if (x.status === "falta") r.faltas++; return r; }, { realizados: 0, agendados: 0, faltas: 0 });
}
function chaveSP(valor) { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(valor)); }
function inicioFaixa(data, tipo) {
  const d = dataLocal(data);
  if (tipo === "semana") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  if (tipo === "mes") d.setUTCDate(1);
  if (tipo === "trimestre") { d.setUTCDate(1); d.setUTCMonth(Math.floor(d.getUTCMonth() / 3) * 3); }
  return d;
}
export async function resumoEvolucaoAtendimentos(range, atendenteId = "todos") {
  const atendimentos = (await carregar(range, atendenteId)).atendimentos.filter((x) => ["realizado", "agendado"].includes(x.status));
  if (!atendimentos.length) return [];
  const datas = atendimentos.map((x) => chaveSP(x.inicio)).sort();
  const inicio = range?.todosTempos ? datas[0] : range.dataInicio;
  const fim = range?.todosTempos ? datas[datas.length - 1] : range.dataFim;
  const dias = Math.round((dataLocal(fim) - dataLocal(inicio)) / DIA_MS) + 1;
  const tipo = dias <= 14 ? "dia" : dias <= 70 ? "semana" : dias <= 370 ? "mes" : "trimestre";
  let cursor = inicioFaixa(inicio, tipo), ultimo = dataLocal(fim), faixas = [];
  const fmt = (d) => d.toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" });
  while (cursor <= ultimo) {
    const prox = new Date(cursor);
    if (tipo === "dia") prox.setUTCDate(prox.getUTCDate() + 1);
    if (tipo === "semana") prox.setUTCDate(prox.getUTCDate() + 7);
    if (tipo === "mes") prox.setUTCMonth(prox.getUTCMonth() + 1);
    if (tipo === "trimestre") prox.setUTCMonth(prox.getUTCMonth() + 3);
    faixas.push({ de: cursor, ate: prox, periodo: tipo === "dia" ? fmt(cursor) : tipo === "semana" ? `${fmt(cursor)}–${fmt(new Date(prox - DIA_MS))}` : tipo === "trimestre" ? `T${Math.floor(cursor.getUTCMonth() / 3) + 1}/${cursor.getUTCFullYear()}` : fmt(cursor), realizados: 0, agendados: 0 });
    cursor = prox;
  }
  for (const a of atendimentos) { const d = dataLocal(chaveSP(a.inicio)); const f = faixas.find((x) => d >= x.de && d < x.ate); if (f) f[a.status === "realizado" ? "realizados" : "agendados"]++; }
  return faixas.map(({ periodo, realizados, agendados }) => ({ periodo, realizados, agendados }));
}
export async function temasMaisFrequentes(range, atendenteId = "todos") { return (await carregar(range, atendenteId)).temas; }
export async function listarRetornosPendentes(atendenteId = "todos") { return (await carregar(null, atendenteId)).retornos; }

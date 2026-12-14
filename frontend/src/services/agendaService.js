import { api } from "../lib/api";
import { MODALIDADE } from "../lib/rotulos";

function mapear(item) {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(item.inicio));
  const v = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  const data = new Date(Number(v.year), Number(v.month) - 1, Number(v.day));
  const inicio = `${v.hour}:${v.minute}`;
  const duracao = Number(item.duracao_minutos) || 60;
  const fimMin = Number(v.hour) * 60 + Number(v.minute) + duracao;
  const fim = `${String(Math.floor(fimMin / 60) % 24).padStart(2, "0")}:${String(fimMin % 60).padStart(2, "0")}`;
  const modalidade = MODALIDADE[item.modalidade] ?? item.modalidade;
  const titulo = `Atendimento - ${item.aluno_nome || "Aluno"}`;
  const confirmacao = ({ pendente: "Aguardando confirmação", confirmado: "Confirmado", recusado: "Recusado" })[item.confirmacao_status];
  return { id: item.id, data, inicio, fim, titulo, modalidade, atendente: item.atendente_nome,
    confirmacaoStatus: item.confirmacao_status,
    rotuloMes: [titulo, modalidade, item.atendente_nome, confirmacao].filter(Boolean).join(" · "),
    detalhes: [inicio + "–" + fim, modalidade, item.atendente_nome && `Atendente: ${item.atendente_nome}`].filter(Boolean).join(" · "), instante: Date.parse(item.inicio) };
}
export async function listarCompromissosAgenda({ de, ate }) { return (await api.get("/agenda", { de, ate })).map(mapear); }
export async function listarProximosCompromissosAgenda(_perfil, agora = new Date()) {
  const de = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
  const ate = new Date(agora); ate.setFullYear(ate.getFullYear() + 1);
  const fim = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(ate);
  return (await listarCompromissosAgenda({ de, ate: fim })).filter((x) => x.instante >= agora.getTime()).sort((a, b) => a.instante - b.instante);
}

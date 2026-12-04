import { Router } from "express";
import { z } from "zod";
import { validate } from "../lib/validate.js";
import { auditar } from "../lib/audit.js";
import { unwrap } from "../lib/db.js";
import { intId, uuid, dataISO } from "../lib/schemas.js";
import { inicioDoDia, diaSeguinte } from "../lib/busca.js";
import { acompanhamentosDoUsuario } from "../lib/escopo.js";

const r = Router();
const MAX_LINHAS = 5000;
const STATUS = z.enum(["agendado", "realizado", "falta", "cancelado", "reagendado"]);
const ROTULO_STATUS = { agendado: "Agendado", realizado: "Realizado", falta: "Falta", cancelado: "Cancelado", reagendado: "Reagendado" };
const ROTULO_RETORNO = { pendente: "Aguardando agendamento", agendado: "Retorno agendado", encerrado: "Finalizado" };

// Células que começam com = + - @ seriam executadas como fórmula ao abrir no Excel: prefixamos com apóstrofo.
function celula(valor) {
  let t = valor == null ? "" : String(valor);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}
const dataBR = (iso) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const horaBR = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

// Exporta os atendimentos do período em CSV (separador ";", UTF-8 com BOM para o Excel em português).
// Atendente exporta só os seus; administração exporta todos. A exportação fica no registro de acessos.
r.get("/atendimentos.csv", validate({ query: z.object({
  de: dataISO.optional(), ate: dataISO.optional(), polo_id: intId.optional(), status: STATUS.optional(), atendente_id: uuid.optional(),
}) }), auditar("exportar", "atendimento"), async (req, res) => {
  const q = req.valid.query;
  let consulta = req.db.from("vw_atendimentos_lista").select(
    "inicio, aluno_nome, matricula, curso, polo_id, atendente_nome, modalidade, status, duracao_minutos, temas, retorno_status, remarcado_de, remarcado_para_inicio");
  if (req.user.papel === "atendente") {
    const ids = await acompanhamentosDoUsuario(req);
    consulta = consulta.in("acompanhamento_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  }
  if (q.de) consulta = consulta.gte("inicio", inicioDoDia(q.de));
  if (q.ate) consulta = consulta.lt("inicio", inicioDoDia(diaSeguinte(q.ate)));
  for (const campo of ["polo_id", "status", "atendente_id"]) if (q[campo] !== undefined) consulta = consulta.eq(campo, q[campo]);
  const linhas = unwrap(await consulta.order("inicio", { ascending: true }).range(0, MAX_LINHAS - 1));
  const polos = Object.fromEntries(unwrap(await req.db.from("polo").select("id, nome")).map((p) => [p.id, p.nome]));

  const cabecalho = ["Data", "Hora", "Aluno", "Matrícula", "Curso", "Polo", "Atendente", "Modalidade", "Status", "Duração (min)", "Temas", "Situação do retorno", "Remarcação"];
  const corpo = linhas.map((l) => [
    dataBR(l.inicio), horaBR(l.inicio), l.aluno_nome, l.matricula, l.curso, polos[l.polo_id], l.atendente_nome,
    l.modalidade === "remoto" ? "Remoto" : "Presencial", ROTULO_STATUS[l.status], l.duracao_minutos, l.temas,
    ROTULO_RETORNO[l.retorno_status] ?? "",
    l.remarcado_para_inicio ? `Remarcado para ${dataBR(l.remarcado_para_inicio)}` : l.remarcado_de ? "É uma remarcação" : "",
  ]);
  const csv = [cabecalho, ...corpo].map((linha) => linha.map(celula).join(";")).join("\r\n");

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="atendimentos.csv"');
  res.setHeader("Cache-Control", "no-store");
  res.send(`\uFEFF${csv}\r\n`);
});

export default r;
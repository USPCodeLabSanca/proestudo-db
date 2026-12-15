import { Router } from "express";
import { z } from "zod";
import { validate } from "../lib/validate.js";
import { auditar } from "../lib/audit.js";
import { unwrap } from "../lib/db.js";
import { requireRole } from "../middleware/auth.js";
import { idParam } from "../lib/schemas.js";
import { traduzir } from "../lib/traduzir.js";
import { solicitarReenvioConfirmacao } from "../lib/confirmacaoEmail.js";

const r = Router();
const GESTAO = requireRole("administrador", "supervisor");

r.get("/", auditar("listar", "confirmacao_atendimento"), async (req, res) => {
  const gestao = ["administrador", "supervisor"].includes(req.user.papel);
  let consulta = req.db.from("atendimento").select(
    "id, acompanhamento_id, atendente_id, inicio, duracao_minutos, modalidade, status, confirmacao_status, atendente:membro_equipe!atendimento_atendente_id_fkey(nome)"
  ).in("confirmacao_status", gestao ? ["pendente", "recusado", "confirmado"] : ["pendente", "recusado"]).eq("status", "agendado").order("inicio");
  if (!gestao) consulta = consulta.eq("atendente_id", req.user.id);
  const itens = unwrap(await consulta);
  if (gestao) {
    const enriquecidos = await Promise.all(itens.map(async (item) => {
      if (item.confirmacao_status !== "pendente") return item;
      const { data, error } = await req.db.rpc("estado_email_confirmacao_atendimento", { p_id: item.id });
      if (error) throw traduzir(error);
      return { ...item, email: data?.[0] ?? null };
    }));
    return res.json(enriquecidos);
  }
  res.json(itens);
});

r.post("/:id/resposta", validate({ params: idParam, body: z.object({ aceita: z.boolean() }).strict() }), auditar("responder", "confirmacao_atendimento"), async (req, res) => {
  const { data, error } = await req.db.rpc("responder_confirmacao_atendimento", {
    p_id: req.valid.params.id, p_aceita: req.valid.body.aceita,
  });
  if (error) {
    console.error("[SUPABASE_RPC_ERROR]", {
      route: "POST /api/v1/confirmacoes/:id/resposta",
      operation: "responder_confirmacao_atendimento",
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    throw traduzir(error);
  }
  res.json({ confirmacao_status: data });
});

r.post("/:id/reenvio", GESTAO, validate({ params: idParam }), auditar("reenviar", "confirmacao_atendimento"), async (req, res) => {
  const estado = await solicitarReenvioConfirmacao(req.db, req.valid.params.id);
  res.json({ estado_email: estado });
});

export default r;

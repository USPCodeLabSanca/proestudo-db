import { Router } from "express";
import { z } from "zod";
import { validate } from "../lib/validate.js";
import { unwrap } from "../lib/db.js";
import { auditar } from "../lib/audit.js";
import { dataISO } from "../lib/schemas.js";
import { acompanhamentosDoUsuario } from "../lib/escopo.js";

const r = Router();
const schema = z.object({ de: dataISO, ate: dataISO }).strict().refine((v) => v.de <= v.ate, { message: "Período inválido." });
r.get("/", validate({ query: schema }), auditar("listar", "agenda"), async (req, res) => {
  const { de, ate } = req.valid.query;
  const ids = await acompanhamentosDoUsuario(req);
  let consulta = req.db.from("vw_atendimentos_lista").select(
    "id, acompanhamento_id, inicio, duracao_minutos, modalidade, aluno_nome, aluno_nome_social, atendente_nome, atendente_id"
  ).eq("status", "agendado").gte("inicio", `${de}T00:00:00-03:00`).lt("inicio", `${ate}T23:59:59.999-03:00`);
  if (ids !== null) consulta = ids.length ? consulta.in("acompanhamento_id", ids) : consulta.in("acompanhamento_id", ["00000000-0000-0000-0000-000000000000"]);
  const { data, error } = await consulta.order("inicio").limit(2000);
  if (error) throw error;
  const idsAgenda = (data ?? []).map((x) => x.id);
  const estados = idsAgenda.length
    ? unwrap(await req.db.from("atendimento").select("id, confirmacao_status").in("id", idsAgenda))
    : [];
  const confirmacoes = new Map(estados.map((x) => [x.id, x.confirmacao_status]));
  res.json((data ?? []).map((x) => ({ id: x.id, inicio: x.inicio, duracao_minutos: x.duracao_minutos,
    modalidade: x.modalidade, aluno_nome: x.aluno_nome_social || x.aluno_nome,
    atendente_nome: req.user.papel === "atendente" ? null : x.atendente_nome,
    confirmacao_status: confirmacoes.get(x.id) ?? "nao_requerida" })));
});
export default r;

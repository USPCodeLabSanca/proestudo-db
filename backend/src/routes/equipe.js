import { Router } from "express";
import { z } from "zod";
import { requireRole } from "../middleware/auth.js";
import { validate } from "../lib/validate.js";
import { auditar } from "../lib/audit.js";
import { unwrap } from "../lib/db.js";
import { idParam, intId, textoObrig, emailSchema } from "../lib/schemas.js";
import { forbidden, conflict, notFound } from "../lib/errors.js";
import { traduzir } from "../lib/traduzir.js";

const papel = z.enum(["atendente", "supervisor", "administrador"]);
const vinculo = z.enum(["estagiario", "bolsista", "voluntario", "docente"]);
const criarSchema = z.object({
  nome: textoObrig(200), email: emailSchema, papel: papel.default("atendente"),
  vinculo: vinculo.nullish(), polo_id: intId.nullish(),
}).strict();
const editarSchema = z.object({ nome: textoObrig(200), papel, vinculo: vinculo.nullable(), polo_id: intId.nullable(), ativo: z.boolean() }).partial().strict();

const r = Router();

// Para escolher responsável/atendente (toda a equipe vê): só id, nome, papel e polo.
r.get("/atendentes", async (req, res) => {
  res.json(unwrap(await req.db.from("membro_equipe").select("id, nome").eq("papel", "atendente").eq("ativo", true).order("nome")));
});

r.get("/basico", async (req, res) => {
  res.json(unwrap(await req.db.from("membro_equipe").select("id, nome, papel, polo_id").eq("ativo", true).order("nome")));
});

r.use(requireRole("administrador"));

r.get("/", auditar("listar", "membro_equipe"), async (req, res) => {
  res.json(unwrap(await req.db.from("membro_equipe").select("id, nome, email, papel, vinculo, polo_id, ativo, criado_em").order("nome")));
});

// Cria o cadastro na equipe. O acesso é liberado quando existir uma conta do Supabase Auth com o MESMO e-mail
// (criada em Authentication > Users ou por convite) e confirmada.
r.post("/", validate({ body: criarSchema }), auditar("criar", "membro_equipe"), async (req, res) => {
  res.status(201).json(unwrap(await req.db.from("membro_equipe").insert(req.valid.body).select("id, nome, email, papel, vinculo, polo_id, ativo").single()));
});

r.patch("/:id", validate({ params: idParam, body: editarSchema }), auditar("atualizar", "membro_equipe"), async (req, res) => {
  const b = req.valid.body;
  if (req.valid.params.id === req.user.id && (b.ativo === false || (b.papel && b.papel !== "administrador")))
    throw forbidden("Você não pode remover seu próprio acesso de administração.");
  res.json(unwrap(await req.db.from("membro_equipe").update(b).eq("id", req.valid.params.id).select("id, nome, email, papel, vinculo, polo_id, ativo").single()));
});

// Exclusão só para cadastros sem histórico (sem atendimentos nem acompanhamentos). Nos demais casos, use "ativo: false".
r.delete("/:id", validate({ params: idParam }), auditar("excluir", "membro_equipe"), async (req, res) => {
  if (req.valid.params.id === req.user.id) throw forbidden("Você não pode excluir o próprio cadastro.");
  const { data, error } = await req.db.from("membro_equipe").delete().eq("id", req.valid.params.id).select("id");
  if (error) {
    const erro = traduzir(error);
    if (erro.codigo === "REFERENCIA_INVALIDA") throw conflict("Este membro tem atendimentos ou acompanhamentos registrados. Desative o acesso em vez de excluir.", "MEMBRO_COM_HISTORICO");
    throw erro;
  }
  if (!data?.length) throw notFound();
  res.status(204).end();
});

export default r;
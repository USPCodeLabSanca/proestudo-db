import { Router } from "express";
import { z } from "zod";
import { requireRole } from "../middleware/auth.js";
import { validate } from "../lib/validate.js";
import { auditar } from "../lib/audit.js";
import { unwrap } from "../lib/db.js";
import { idParam, intId, textoObrig, emailSchema } from "../lib/schemas.js";
import { HttpError, forbidden, conflict, notFound } from "../lib/errors.js";
import { traduzir } from "../lib/traduzir.js";
import { convidarUsuario, excluirUsuarioPorEmail } from "../lib/authAdmin.js";

const papel = z.enum(["atendente", "administrador"]);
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

// Cria o cadastro na equipe e já convida o e-mail no Supabase Auth: o membro recebe um e-mail,
// define a própria senha em /definir-senha e o acesso é liberado (o login casa pelo MESMO e-mail).
r.post("/", validate({ body: criarSchema }), auditar("criar", "membro_equipe"), async (req, res) => {
  // 1) Cadastro primeiro: se o e-mail já existir na equipe, falha aqui (DUPLICADO) antes de mexer no Auth.
  const membro = unwrap(await req.db.from("membro_equipe").insert(req.valid.body).select("id, nome, email, papel, vinculo, polo_id, ativo").single());

  // 2) Convite no Auth. Se falhar, desfaz o cadastro para não sobrar membro sem conta.
  let convite;
  try {
    convite = await convidarUsuario(membro.email);
  } catch (err) {
    await req.db.from("membro_equipe").delete().eq("id", membro.id);
    if (err?.status === 429 || err?.code === "over_email_send_rate_limit") {
      throw new HttpError(429, "Limite de envio de e-mails atingido (o Supabase permite poucos por hora). O cadastro não foi criado; tente novamente mais tarde.", "LIMITE_EMAIL");
    }
    // Não registrar e-mail, resposta do Auth ou qualquer dado potencialmente sensível.
    throw new HttpError(502, "Não foi possível enviar o convite por e-mail. O cadastro não foi criado; tente novamente.", "CONVITE_FALHOU");
  }

  res.status(201).json({ ...membro, convite }); // convite: "enviado" | "conta_existente"
});

r.patch("/:id", validate({ params: idParam, body: editarSchema }), auditar("atualizar", "membro_equipe"), async (req, res) => {
  const b = req.valid.body;
  if (req.valid.params.id === req.user.id && (b.ativo === false || (b.papel && b.papel !== "administrador")))
    throw forbidden("Você não pode remover seu próprio acesso de administração.");
  res.json(unwrap(await req.db.from("membro_equipe").update(b).eq("id", req.valid.params.id).select("id, nome, email, papel, vinculo, polo_id, ativo").single()));
});

// Exclusão só para cadastros sem histórico (sem atendimentos nem acompanhamentos). Nos demais casos, use "ativo: false".
// Depois de excluir o cadastro, remove também a conta de login no Supabase Auth.
r.delete("/:id", validate({ params: idParam }), auditar("excluir", "membro_equipe"), async (req, res) => {
  if (req.valid.params.id === req.user.id) throw forbidden("Você não pode excluir o próprio cadastro.");
  const { data, error } = await req.db.from("membro_equipe").delete().eq("id", req.valid.params.id).select("id, email");
  if (error) {
    const erro = traduzir(error);
    if (erro.codigo === "REFERENCIA_INVALIDA") throw conflict("Este membro tem atendimentos ou acompanhamentos registrados. Desative o acesso em vez de excluir.", "MEMBRO_COM_HISTORICO");
    throw erro;
  }
  if (!data?.length) throw notFound();

  // O cadastro já foi removido (isso é o que bloqueia o acesso); se a limpeza do Auth falhar, só registra.
  try {
    await excluirUsuarioPorEmail(data[0].email);
  } catch (err) {
    console.error("Cadastro excluído, mas falhou excluir a conta no Auth de", data[0].email, err);
  }
  res.status(204).end();
});

export default r;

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
  res.json(unwrap(await req.db.from("membro_equipe").select("id, nome").eq("papel", "atendente").eq("ativo", true).eq("conta_configurada", true).order("nome")));
});

r.get("/basico", async (req, res) => {
  res.json(unwrap(await req.db.from("membro_equipe").select("id, nome, papel, polo_id").eq("ativo", true).eq("conta_configurada", true).order("nome")));
});

r.use(requireRole("administrador"));

// Por padrão lista só quem está ativo. Com ?arquivados=true lista os arquivados (ativo = false).
r.get("/", validate({ query: z.object({ arquivados: z.enum(["true", "false"]).default("false") }) }), auditar("listar", "membro_equipe"), async (req, res) => {
  const arquivados = req.valid.query.arquivados === "true";
  res.json(unwrap(await req.db.from("membro_equipe").select("id, nome, email, papel, vinculo, polo_id, ativo, conta_configurada, criado_em").eq("ativo", !arquivados).order("nome")));
});

// Cria o cadastro na equipe e já convida o e-mail no Supabase Auth: o membro recebe um e-mail,
// define a própria senha em /definir-senha e o acesso é liberado (o login casa pelo MESMO e-mail).
r.post("/", validate({ body: criarSchema }), auditar("criar", "membro_equipe"), async (req, res) => {
  // 1) Cadastro primeiro: se o e-mail já existir na equipe, falha aqui (DUPLICADO) antes de mexer no Auth.
  const membro = unwrap(await req.db.from("membro_equipe").insert({ ...req.valid.body, conta_configurada: false }).select("id, nome, email, papel, vinculo, polo_id, ativo").single());

  // 2) Convite no Auth. Se falhar, desfaz o cadastro para não sobrar membro sem conta.
  let convite;
  try {
    convite = await convidarUsuario(membro.email);
  } catch (err) {
    await req.db.from("membro_equipe").delete().eq("id", membro.id);
    if (err?.status === 429 || err?.code === "over_email_send_rate_limit") {
      throw new HttpError(429, "Limite de envio de e-mails atingido (o Supabase permite poucos por hora). O cadastro não foi criado; tente novamente mais tarde.", "LIMITE_EMAIL");
    }
    // Registra apenas os metadados do erro: não expõe e-mail, resposta completa do Auth nem dados do cadastro.
    console.error("[CONVITE_EQUIPE_FALHOU]", { status: err?.status, codigo: err?.code, nome: err?.name });
    if (err?.code === "email_provider_disabled") {
      throw new HttpError(503, "O envio de convites está desativado no Supabase. Ative o provedor de e-mail em Authentication > Providers > Email e tente novamente.", "EMAIL_DESATIVADO");
    }
    if (err?.status === 401 || err?.status === 403) {
      throw new HttpError(503, "A configuração de administração do Supabase Auth está inválida. Confira a chave SUPABASE_SERVICE_ROLE_KEY do backend.", "AUTH_ADMIN_CONFIGURACAO");
    }
    throw new HttpError(503, "O Supabase Auth não conseguiu enviar o convite. Confira a configuração de e-mail do projeto e tente novamente.", "CONVITE_FALHOU");
  }

  res.status(201).json({ ...membro, convite }); // convite: "enviado" | "conta_existente"
});

r.patch("/:id", validate({ params: idParam, body: editarSchema }), auditar("atualizar", "membro_equipe"), async (req, res) => {
  const b = req.valid.body;
  if (req.valid.params.id === req.user.id && (b.ativo === false || (b.papel && b.papel !== "administrador")))
    throw forbidden("Você não pode remover seu próprio acesso de administração.");
  res.json(unwrap(await req.db.from("membro_equipe").update(b).eq("id", req.valid.params.id).select("id, nome, email, papel, vinculo, polo_id, ativo").single()));
});

// Exclusão inteligente (a decisão é do banco, na função excluir_membro):
//  • sem nenhum registro ligado ao membro → exclui de verdade (e remove a conta de login no Auth);
//  • com atividade (acompanhamentos, atendimentos, cadastros feitos por ele, acessos registrados) → arquiva
//    (ativo = false): some da lista e perde o acesso, mas o histórico permanece. Restaure com PATCH { ativo: true }.
// Responde 200 { resultado: "excluido" | "arquivado" }.
r.delete("/:id", validate({ params: idParam }), auditar("excluir", "membro_equipe"), async (req, res) => {
  const { id } = req.valid.params;
  if (id === req.user.id) throw forbidden("Você não pode excluir o próprio cadastro.");

  // O e-mail é lido antes, porque depois da exclusão o cadastro não existe mais.
  const membro = unwrap(await req.db.from("membro_equipe").select("id, email").eq("id", id).maybeSingle());
  if (!membro) throw notFound();

  const { data: resultado, error } = await req.db.rpc("excluir_membro", { p_id: id });
  if (error) throw traduzir(error);

  if (resultado === "sem_permissao") throw forbidden("Somente a administração exclui membros da equipe.");
  if (resultado === "proprio") throw forbidden("Você não pode excluir o próprio cadastro.");
  if (resultado === "nao_encontrado") throw notFound();
  if (resultado === "ja_arquivado") throw conflict("Este membro já está arquivado e tem registros, então não pode ser excluído. Ele continua preservado no banco.", "MEMBRO_JA_ARQUIVADO");
  if (resultado === "arquivado") return res.json({ resultado });
  if (resultado !== "excluido") throw new HttpError(500, "Resposta inesperada do banco ao excluir o membro.", "ERRO_BANCO");

  // O cadastro já foi removido (isso é o que bloqueia o acesso); se a limpeza do Auth falhar, só registra.
  try {
    await excluirUsuarioPorEmail(membro.email);
  } catch (err) {
    console.error("Cadastro excluído, mas falhou excluir a conta no Auth de", membro.email, err);
  }
  res.json({ resultado });
});

export default r;

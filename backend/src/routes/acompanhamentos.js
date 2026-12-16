import { Router } from "express";
import { z } from "zod";
import { requireRole } from "../middleware/auth.js";
import { validate } from "../lib/validate.js";
import { auditar } from "../lib/audit.js";
import { unwrap, unwrapPagina } from "../lib/db.js";
import { traduzir } from "../lib/traduzir.js";
import { forbidden, conflict, notFound } from "../lib/errors.js";
import { idParam, intId, uuid, texto, dataISO, paginacao, intervaloDe } from "../lib/schemas.js";
import { hojeISO } from "../lib/busca.js";
import { acompanhamentosDoUsuario } from "../lib/escopo.js";
import { validarAtendenteResponsavel } from "../lib/responsavel.js";

const r = Router();
const ADMIN = requireRole("administrador");

const EMBUTIDOS =
  "id, aluno_id, status, data_inicio, data_encerramento, motivo_encerramento, queixa_principal, polo_id, responsavel_id, canal_divulgacao_id, vinculo_academico_id, " +
  "polo(nome), responsavel:membro_equipe!acompanhamento_responsavel_id_fkey(nome), aluno(nome, nome_social)";

const criarSchema = z.object({
  aluno_id: uuid, polo_id: intId.optional(), canal_divulgacao_id: intId.nullish(), vinculo_academico_id: uuid.nullish(),
  responsavel_id: uuid.nullish(), queixa_principal: texto(), data_inicio: dataISO.optional(),
}).strict();
const editarSchema = z.object({ vinculo_academico_id: uuid.nullable(), canal_divulgacao_id: intId.nullable(), queixa_principal: texto(), responsavel_id: uuid.nullable() }).partial().strict();
const encerrarSchema = z.object({
  motivo_encerramento: z.enum(["objetivo_atingido", "desistencia", "encaminhado", "fim_do_periodo", "outro"]),
  data_encerramento: dataISO.optional(),
}).strict();
const anamneseSchema = z.object({
  semestre_atual: z.number().int().min(1).max(20).nullish(), possui_reprovacoes: z.boolean().nullish(), reprovacoes_detalhe: texto(),
  psicoterapia: z.enum(["nunca", "ja_fez", "faz_atualmente"]).nullish(), psicoterapia_detalhe: texto(),
  usa_medicacao_psiquiatrica: z.boolean().nullish(), medicacao_detalhe: texto(),
}).strict();
const ANAMNESE_COLUNAS = Object.keys(anamneseSchema.shape);
const ADMINervisaoSchema = z.object({
  data: dataISO.optional(), ADMINervisor_id: uuid.optional(),
  aspectos_abordados: texto(), orientacoes_retorno: texto(), sugestoes_intervencao: texto(), temas_proximo_retorno: texto(),
}).strict();

r.get("/", validate({ query: paginacao.extend({
  status: z.enum(["ativo", "encerrado"]).optional(), aluno_id: uuid.optional(), polo_id: intId.optional(), responsavel_id: uuid.optional(),
}).extend({ limite: z.coerce.number().int().min(1).max(100).default(50) }) }), auditar("listar", "acompanhamento"), async (req, res) => {
  const q = req.valid.query;
  let consulta = req.db.from("acompanhamento").select(EMBUTIDOS, { count: "exact" });
  if (req.user.papel === "atendente") {
    const ids = await acompanhamentosDoUsuario(req);
    if (!ids.length) return res.json({ dados: [], total: 0, pagina: q.pagina, limite: q.limite });
    consulta = consulta.in("id", ids);
  }
  for (const campo of ["status", "aluno_id", "polo_id", "responsavel_id"]) if (q[campo]) consulta = consulta.eq(campo, q[campo]);
  const [de, ate] = intervaloDe(q);
  res.json(unwrapPagina(await consulta.order("data_inicio", { ascending: false }).range(de, ate), q));
});

// Só pode haver UM acompanhamento ativo por aluno (regra do banco): se já existir, responde 409.
r.post(
  "/",
  (req, _res, next) => {
    console.log("[ACOMPANHAMENTO_POST_RECEBIDO]");
    next();
  },
  validate({ body: criarSchema }),
  auditar("criar", "acompanhamento"),
  async (req, res) => {
    const b = req.valid.body;

    console.log("[ACOMPANHAMENTO_HANDLER]", {
      papel: req.user.papel,
      poloUsuario: req.user.polo_id,
      poloEnviado: b.polo_id ?? null,
      responsavelInformado: Boolean(b.responsavel_id),
    });

    if (req.user.papel === "atendente" && b.responsavel_id && b.responsavel_id !== req.user.id) {
      throw forbidden("Atendentes só podem ser responsáveis pelos próprios acompanhamentos.");
    }

    if (req.user.papel === "atendente" && b.polo_id && b.polo_id !== req.user.polo_id) {
      throw forbidden("Atendentes só podem iniciar acompanhamentos no próprio polo.");
    }

    const polo = req.user.papel === "atendente"
      ? req.user.polo_id
      : (b.polo_id ?? req.user.polo_id);

    if (!polo) {
      throw conflict("Informe o polo do acompanhamento.", "POLO_OBRIGATORIO");
    }

    // Atendentes ficam responsáveis por si; admin/supervisão precisam enviar um atendente.
    const responsavelId = req.user.papel === "atendente" ? req.user.id : b.responsavel_id;
    await validarAtendenteResponsavel(req, responsavelId);
    const dadosRPC = {
      ...b,
      polo_id: polo,
      responsavel_id: responsavelId,
    };

    console.log("[ACOMPANHAMENTO_RPC_PAYLOAD]", {
      usuarioId: req.user.id,
      responsavelId: dadosRPC.responsavel_id,
      mesmoResponsavel: dadosRPC.responsavel_id === req.user.id,
      poloId: dadosRPC.polo_id,
    });

    const { data, error } = await req.db.rpc("iniciar_acompanhamento", {
      p_dados: dadosRPC,
    });

    if (error) {
      console.error("[ADMINABASE_DB_ERROR]", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      throw traduzir(error);
    }

    console.log("[ACOMPANHAMENTO_RPC_OK]");
    res.status(201).json({ id: data });
  },
);

r.get("/:id", validate({ params: idParam }), auditar("ler", "acompanhamento"), async (req, res) => {
  res.json(unwrap(await req.db.from("acompanhamento").select(EMBUTIDOS).eq("id", req.valid.params.id).single()));
});

r.patch("/:id", validate({ params: idParam, body: editarSchema }), auditar("atualizar", "acompanhamento"), async (req, res) => {
  if ("responsavel_id" in req.valid.body) {
    if (req.user.papel === "atendente")
      throw forbidden("Somente administradores alteram o responsável.");
    if (req.valid.body.responsavel_id !== null)
      await validarAtendenteResponsavel(req, req.valid.body.responsavel_id);
  }
  res.json(unwrap(await req.db.from("acompanhamento").update(req.valid.body).eq("id", req.valid.params.id).select("id, status, responsavel_id, queixa_principal").single()));
});

r.post("/:id/encerrar", validate({ params: idParam, body: encerrarSchema }), auditar("encerrar", "acompanhamento"), async (req, res) => {
  const { id } = req.valid.params;
  const b = req.valid.body;
  // A função do banco encerra e cancela as consultas ainda agendadas, tudo na mesma transação.
  const { data, error } = await req.db.rpc("encerrar_acompanhamento", { p_id: id, p_motivo: b.motivo_encerramento, p_data: b.data_encerramento ?? null });
  if (error) throw traduzir(error);
  if (data === "nao_encontrado") throw notFound();
  if (data === "ja_encerrado") throw conflict("Este acompanhamento já está encerrado.", "JA_ENCERRADO");
  res.json({ id, status: "encerrado" });
});

r.post("/:id/reabrir", ADMIN, validate({ params: idParam }), auditar("reabrir", "acompanhamento"), async (req, res) => {
  res.json(unwrap(await req.db.from("acompanhamento")
    .update({ status: "ativo", motivo_encerramento: null, data_encerramento: null })
    .eq("id", req.valid.params.id).select("id, status").single()));
});

// ---- Anamnese (1 por acompanhamento; dado sensível: o RLS limita a responsável, ADMINervisão do polo e administração)
r.get("/:id/anamnese", validate({ params: idParam }), auditar("ler", "anamnese"), async (req, res) => {
  res.json(unwrap(await req.db.from("anamnese").select(ANAMNESE_COLUNAS.join(", ")).eq("acompanhamento_id", req.valid.params.id).maybeSingle()));
});

r.put("/:id/anamnese", validate({ params: idParam, body: anamneseSchema }), auditar("gravar", "anamnese"), async (req, res) => {
  const linha = { acompanhamento_id: req.valid.params.id, ...Object.fromEntries(ANAMNESE_COLUNAS.map((c) => [c, req.valid.body[c] ?? null])) };
  res.json(unwrap(await req.db.from("anamnese").upsert(linha, { onConflict: "acompanhamento_id" }).select(ANAMNESE_COLUNAS.join(", ")).single()));
});

// ---- ADMINervisões (escrita: ADMINervisão e administração)
r.get("/:id/ADMINervisoes", validate({ params: idParam }), auditar("ler", "ADMINervisao"), async (req, res) => {
  res.json(unwrap(await req.db.from("ADMINervisao")
    .select("id, data, ADMINervisor_id, aspectos_abordados, orientacoes_retorno, sugestoes_intervencao, temas_proximo_retorno, ADMINervisor:membro_equipe!ADMINervisao_ADMINervisor_id_fkey(nome)")
    .eq("acompanhamento_id", req.valid.params.id).order("data", { ascending: false })));
});

r.post("/:id/ADMINervisoes", ADMIN, validate({ params: idParam, body: ADMINervisaoSchema }), auditar("criar", "ADMINervisao"), async (req, res) => {
  const b = req.valid.body;
  res.status(201).json(unwrap(await req.db.from("ADMINervisao")
    .insert({ ...b, acompanhamento_id: req.valid.params.id, ADMINervisor_id: b.ADMINervisor_id ?? req.user.id }).select().single()));
});

r.patch("/:id/ADMINervisoes/:sid", ADMIN, validate({ params: z.object({ id: uuid, sid: uuid }), body: ADMINervisaoSchema.omit({ ADMINervisor_id: true }).partial().strict() }), auditar("atualizar", "ADMINervisao", "sid"), async (req, res) => {
  const { id, sid } = req.valid.params;
  res.json(unwrap(await req.db.from("ADMINervisao").update(req.valid.body).eq("id", sid).eq("acompanhamento_id", id).select().single()));
});

export default r;

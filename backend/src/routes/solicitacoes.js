import { Router } from "express";
import { z } from "zod";
import { validate } from "../lib/validate.js";
import { auditar } from "../lib/audit.js";
import { unwrap, unwrapPagina } from "../lib/db.js";
import { traduzir } from "../lib/traduzir.js";
import { forbidden } from "../lib/errors.js";
import { idParam, intId, uuid, texto, paginacao, intervaloDe, alunoSchema, MODALIDADE } from "../lib/schemas.js";
import { validarAtendenteResponsavel } from "../lib/responsavel.js";

const r = Router();
const STATUS = z.enum(["pendente", "agendada", "sem_retorno", "cancelada"]);

const criarSchema = z.object({
  aluno_id: uuid.optional(), aluno: alunoSchema.optional(), polo_id: intId,
  disponibilidade: texto(1000), modalidade_preferida: MODALIDADE.nullish(), observacoes: texto(),
}).strict().refine((b) => Boolean(b.aluno_id) !== Boolean(b.aluno), { message: "Informe aluno_id OU aluno", path: ["aluno"] });
const editarSchema = z.object({ status: STATUS, disponibilidade: texto(1000), modalidade_preferida: MODALIDADE.nullable(), observacoes: texto() }).partial().strict();
const converterSchema = z.object({ responsavel_id: uuid.nullish(), canal_divulgacao_id: intId.nullish(), vinculo_academico_id: uuid.nullish(), queixa_principal: texto() }).strict();

const COLUNAS = "id, aluno_id, polo_id, recebida_em, disponibilidade, modalidade_preferida, status, observacoes, polo(nome), aluno(nome, nome_social, email)";

r.get("/", validate({ query: paginacao.extend({ status: STATUS.optional(), polo_id: intId.optional(), aluno_id: uuid.optional() }) }), auditar("listar", "solicitacao"), async (req, res) => {
  const q = req.valid.query;
  let consulta = req.db.from("solicitacao").select(COLUNAS, { count: "exact" });
  for (const campo of ["status", "polo_id", "aluno_id"]) if (q[campo]) consulta = consulta.eq(campo, q[campo]);
  const [de, ate] = intervaloDe(q);
  res.json(unwrapPagina(await consulta.order("recebida_em", { ascending: false }).range(de, ate), q));
});

// Aceita aluno_id OU os dados do aluno (se o e-mail já existir, reaproveita o cadastro: registro único).
r.post("/", validate({ body: criarSchema }), auditar("criar", "solicitacao"), async (req, res) => {
  const b = req.valid.body;
  let alunoId = b.aluno_id;
  if (!alunoId) {
    const { data: existente, error } = await req.db.from("aluno").select("id").eq("email", b.aluno.email).maybeSingle();
    if (error) throw traduzir(error);
    if (existente) alunoId = existente.id;
    else {
      const { data, error: erroCadastro } = await req.db.rpc("cadastrar_aluno", { p_dados: b.aluno });
      if (erroCadastro) throw traduzir(erroCadastro);
      alunoId = data;
    }
  }
  const linha = unwrap(await req.db.from("solicitacao")
    .insert({ aluno_id: alunoId, polo_id: b.polo_id, disponibilidade: b.disponibilidade ?? null, modalidade_preferida: b.modalidade_preferida ?? null, observacoes: b.observacoes ?? null })
    .select("id, aluno_id, polo_id, status").single());
  res.status(201).json(linha);
});

r.get("/:id", validate({ params: idParam }), auditar("ler", "solicitacao"), async (req, res) => {
  res.json(unwrap(await req.db.from("solicitacao").select(COLUNAS).eq("id", req.valid.params.id).single()));
});

r.patch("/:id", validate({ params: idParam, body: editarSchema }), auditar("atualizar", "solicitacao"), async (req, res) => {
  res.json(unwrap(await req.db.from("solicitacao").update(req.valid.body).eq("id", req.valid.params.id).select("id, status").single()));
});

// Transforma a solicitação em acompanhamento (e marca a solicitação como "agendada") numa única operação.
r.post("/:id/converter", validate({ params: idParam, body: converterSchema }), auditar("converter", "solicitacao"), async (req, res) => {
  const b = req.valid.body;
  const sol = unwrap(await req.db.from("solicitacao").select("id, aluno_id, polo_id, status").eq("id", req.valid.params.id).single());
  if (sol.status === "cancelada") throw forbidden("Solicitação cancelada não pode ser convertida.");
  if (req.user.papel === "atendente" && b.responsavel_id && b.responsavel_id !== req.user.id)
    throw forbidden("Atendentes só podem ser responsáveis pelos próprios acompanhamentos.");
  const responsavelId = req.user.papel === "atendente" ? req.user.id : b.responsavel_id;
  await validarAtendenteResponsavel(req, responsavelId);
  const { data, error } = await req.db.rpc("iniciar_acompanhamento", {
    p_dados: { ...b, aluno_id: sol.aluno_id, polo_id: sol.polo_id, solicitacao_id: sol.id, responsavel_id: responsavelId },
  });
  if (error) throw traduzir(error);
  res.status(201).json({ id: data });
});

export default r;

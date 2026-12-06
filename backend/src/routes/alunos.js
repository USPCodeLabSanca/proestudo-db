import { Router } from "express";
import { z } from "zod";
import { validate } from "../lib/validate.js";
import { auditar } from "../lib/audit.js";
import { unwrap, unwrapPagina } from "../lib/db.js";
import { traduzir } from "../lib/traduzir.js";
import { HttpError, notFound, conflict, forbidden } from "../lib/errors.js";
import { requireRole } from "../middleware/auth.js";
import { idParam, uuid, intId, texto, paginacao, intervaloDe, alunoSchema, vinculoSchema } from "../lib/schemas.js";
import { termoBusca, hojeISO, deslocarDia } from "../lib/busca.js";
import { acompanhamentosDoUsuario } from "../lib/escopo.js";

const r = Router();

const COLUNAS_LISTA = "id, nome, nome_social, email, matricula, curso, situacao, ultimo_atendimento, criado_em";
const sensiveisSchema = z.object({ identidade_genero: texto(100), orientacao_sexual: texto(100) }).strict();
const cadastroSchema = alunoSchema.extend({ vinculo: vinculoSchema.optional() }).strict();

function desdePeriodo(periodo) {
  if (periodo === "30d") return `${deslocarDia(hojeISO(), -30)}T00:00:00-03:00`;
  if (periodo === "90d") return `${deslocarDia(hojeISO(), -90)}T00:00:00-03:00`;
  if (periodo === "ano") return `${hojeISO().slice(0, 4)}-01-01T00:00:00-03:00`;
  return null;
}

r.get("/", validate({ query: paginacao.extend({
  busca: z.string().max(100).optional(), situacao: z.enum(["em_acompanhamento", "aguardando_retorno", "finalizado", "sem_acompanhamento"]).optional(),
  curso: z.string().max(200).optional(), periodo: z.enum(["30d", "90d", "ano"]).optional(),
}).extend({ limite: z.coerce.number().int().min(1).max(100).default(10) }) }), auditar("listar", "aluno"), async (req, res) => {
  const q = req.valid.query;
  let consulta = req.db.from("vw_alunos_lista").select(COLUNAS_LISTA, { count: "exact" });
  if (req.user.papel === "atendente") {
    const ids = await acompanhamentosDoUsuario(req);
    if (!ids.length) return res.json({ dados: [], total: 0, pagina: q.pagina, limite: q.limite });
    const casos = unwrap(await req.db.from("acompanhamento").select("aluno_id").in("id", ids));
    const alunosIds = [...new Set(casos.map((x) => x.aluno_id))];
    if (!alunosIds.length) return res.json({ dados: [], total: 0, pagina: q.pagina, limite: q.limite });
    consulta = consulta.in("id", alunosIds);
  }
  const termo = termoBusca(q.busca);
  if (termo) consulta = consulta.ilike("busca", `%${termo}%`);
  if (q.situacao) consulta = consulta.eq("situacao", q.situacao);
  if (q.curso) consulta = consulta.eq("curso", q.curso);
  const desde = desdePeriodo(q.periodo);
  if (desde) consulta = consulta.gte("ultimo_atendimento", desde);
  const [de, ate] = intervaloDe(q);
  res.json(unwrapPagina(await consulta.order("nome").range(de, ate), q));
});

// Cartões da tela de alunos
r.get("/resumo", async (req, res) => {
  const idsCasos = await acompanhamentosDoUsuario(req);
  let idsAlunos = null;
  if (idsCasos !== null) {
    const casos = idsCasos.length ? unwrap(await req.db.from("acompanhamento").select("aluno_id").in("id", idsCasos)) : [];
    idsAlunos = [...new Set(casos.map((x) => x.aluno_id))];
  }
  const contar = async (aplicar) => {
    let consulta = req.db.from("vw_alunos_lista").select("id", { count: "exact", head: true });
    if (idsAlunos !== null) consulta = idsAlunos.length ? consulta.in("id", idsAlunos) : consulta.in("id", ["00000000-0000-0000-0000-000000000000"]);
    const { count, error } = await aplicar(consulta);
    if (error) throw traduzir(error);
    return count ?? 0;
  };
  const inicioMes = `${hojeISO().slice(0, 7)}-01T00:00:00-03:00`;
  const [total, emAcompanhamento, aguardandoRetorno, novosNoMes] = await Promise.all([
    contar((q) => q), contar((q) => q.eq("situacao", "em_acompanhamento")),
    contar((q) => q.eq("situacao", "aguardando_retorno")), contar((q) => q.gte("criado_em", inicioMes)),
  ]);
  res.json({ total, emAcompanhamento, aguardandoRetorno, novosNoMes });
});

// Busca rápida para escolher o aluno no formulário de atendimento
r.get("/buscar", validate({ query: z.object({ q: z.string().trim().max(100).default("") }) }), auditar("buscar", "aluno"), async (req, res) => {
  const termo = termoBusca(req.valid.query.q);
  res.json(unwrap(await req.db.rpc("buscar_alunos_para_atendimento", { p_busca: termo })));
});

// Registro único por aluno: se o e-mail já existe, responde 409 com o id do cadastro existente.
r.post("/", validate({ body: cadastroSchema }), auditar("criar", "aluno"), async (req, res) => {
  const { data, error } = await req.db.rpc("cadastrar_aluno", { p_dados: req.valid.body });
  if (error) {
    const erro = traduzir(error);
    if (erro.codigo === "ALUNO_JA_EXISTE") {
      const { data: existente } = await req.db.from("aluno").select("id").eq("email", req.valid.body.email).maybeSingle();
      throw new HttpError(409, erro.message, erro.codigo, { aluno_id: existente?.id ?? null });
    }
    throw erro;
  }
  res.status(201).json({ id: data });
});

// Alunos arquivados (só administração). Ficam fora das demais listas, mas continuam no banco.
r.get("/arquivados", requireRole("administrador"), validate({ query: paginacao }), auditar("listar", "aluno_arquivado"), async (req, res) => {
  const q = req.valid.query;
  const [de, ate] = intervaloDe(q);
  res.json(unwrapPagina(await req.db.from("aluno").select("id, nome, nome_social, email, arquivado_em", { count: "exact" })
    .not("arquivado_em", "is", null).order("nome").range(de, ate), q));
});

r.get("/:id/resumo", validate({ params: idParam }), auditar("ler", "aluno"), async (req, res) => {
  if (req.user.papel === "atendente") {
    const ids = await acompanhamentosDoUsuario(req);
    const permitido = ids.length ? unwrap(await req.db.from("acompanhamento").select("id").eq("aluno_id", req.valid.params.id).in("id", ids).limit(1)) : [];
    if (!permitido.length) throw notFound();
  }
  const aluno = unwrap(await req.db.from("vw_alunos_lista").select("id, nome, matricula, curso, situacao").eq("id", req.valid.params.id).maybeSingle());
  if (!aluno) throw notFound();
  res.json(aluno);
});

// Prontuário: dados, vínculos e acompanhamentos (só os que a pessoa pode ver) com os atendimentos.
r.get("/:id", validate({ params: idParam }), auditar("ler", "aluno"), async (req, res) => {
  const { id } = req.valid.params;
  if (req.user.papel === "atendente") {
    const ids = await acompanhamentosDoUsuario(req);
    const caso = ids.length ? unwrap(await req.db.from("acompanhamento").select("id").eq("aluno_id", id).in("id", ids).limit(1)) : [];
    if (!caso.length) throw notFound();
  }
  const [aluno, vinculos, acompanhamentos] = await Promise.all([
    req.db.from("aluno").select("id, nome, nome_social, email, data_nascimento, criado_em, arquivado_em").eq("id", id).maybeSingle(),
    req.db.from("vinculo_academico")
      .select("id, matricula, ano_ingresso, veio_transferencia, cursou_outra_graduacao, curso(nome, nivel, unidade_academica(sigla, instituicao)), forma_ingresso(nome)")
      .eq("aluno_id", id).order("ano_ingresso", { ascending: false }),
    req.db.from("acompanhamento")
      .select("id, status, data_inicio, data_encerramento, motivo_encerramento, queixa_principal, polo(nome), responsavel:membro_equipe!acompanhamento_responsavel_id_fkey(nome), " +
        "atendimento(id, inicio, status, modalidade, duracao_minutos, atendente:membro_equipe!atendimento_atendente_id_fkey(nome), demanda_especifica, outras_demandas, resumo, observacoes, solicitou_retorno, " +
        "temas:atendimento_tema(tema:tema_id(nome)), " +
        "intervencoes:atendimento_intervencao(intervencao:intervencao_id(nome), descricao), " +
        "avaliacoes:avaliacao_intervencao(intervencao:intervencao_id(nome), resultado, observacao), " +
        "materiais:atendimento_material(material:material_id(nome), forma_uso), encaminhamentos:encaminhamento(id, destino, motivo))")
      .eq("aluno_id", id).order("data_inicio", { ascending: false }),
  ]);
  const dadosAluno = unwrap(aluno);
  if (!dadosAluno) throw notFound();
  if (dadosAluno.arquivado_em && req.user.papel === "atendente") throw notFound(); // arquivado: só administração/supervisão veem
  res.json({
    aluno: dadosAluno,
    vinculos: unwrap(vinculos),
    acompanhamentos: unwrap(acompanhamentos).map((a) => ({
      ...a, atendimento: [...(a.atendimento ?? [])].sort((x, y) => (x.inicio < y.inicio ? 1 : -1)),
    })),
  });
});

r.patch("/:id", validate({ params: idParam, body: alunoSchema.partial().strict() }), auditar("atualizar", "aluno"), async (req, res) => {
  res.json(unwrap(await req.db.from("aluno").update(req.valid.body).eq("id", req.valid.params.id).select("id, nome, nome_social, email, data_nascimento").single()));
});

// Exclusão (só administração), decidida pelo banco (função excluir_aluno):
//  • aluno SEM acompanhamento nem solicitação → exclui de verdade (cadastro feito por engano);
//  • aluno com histórico → NÃO é apagado (o registro do acompanhamento deve ser preservado): é arquivado,
//    some das listas e continua no banco. Restaure com POST /alunos/:id/restaurar.
// Responde 200 { resultado: "excluido" | "arquivado" }.
r.delete("/:id", requireRole("administrador"), validate({ params: idParam }), auditar("excluir", "aluno"), async (req, res) => {
  const { data, error } = await req.db.rpc("excluir_aluno", { p_id: req.valid.params.id });
  if (error) throw traduzir(error);
  if (data === "sem_permissao") throw forbidden("Somente a administração exclui alunos.");
  if (data === "acompanhamento_ativo") throw conflict("Este aluno tem um acompanhamento ativo. Encerre o acompanhamento antes de arquivar o aluno.", "ACOMPANHAMENTO_ATIVO_EXISTE");
  if (data === "ja_arquivado") throw conflict("Este aluno já está arquivado e tem histórico, então não pode ser excluído.", "ALUNO_JA_ARQUIVADO");
  if (data !== "excluido" && data !== "arquivado") throw notFound();
  res.json({ resultado: data });
});

r.post("/:id/restaurar", requireRole("administrador"), validate({ params: idParam }), auditar("restaurar", "aluno"), async (req, res) => {
  const { data, error } = await req.db.rpc("restaurar_aluno", { p_id: req.valid.params.id });
  if (error) throw traduzir(error);
  if (data === "sem_permissao") throw forbidden("Somente a administração restaura alunos.");
  if (data !== "restaurado") throw notFound();
  res.json({ resultado: data });
});

// ---- Dados sensíveis (gênero, orientação sexual): quem pode ver é decidido pelo RLS do banco
r.get("/:id/dados-sensiveis", validate({ params: idParam }), auditar("ler", "aluno_dados_sensiveis"), async (req, res) => {
  res.json(unwrap(await req.db.from("aluno_dados_sensiveis").select("identidade_genero, orientacao_sexual").eq("aluno_id", req.valid.params.id).maybeSingle()));
});

r.put("/:id/dados-sensiveis", validate({ params: idParam, body: sensiveisSchema }), auditar("gravar", "aluno_dados_sensiveis"), async (req, res) => {
  const b = req.valid.body;
  res.json(unwrap(await req.db.from("aluno_dados_sensiveis")
    .upsert({ aluno_id: req.valid.params.id, identidade_genero: b.identidade_genero ?? null, orientacao_sexual: b.orientacao_sexual ?? null }, { onConflict: "aluno_id" })
    .select("identidade_genero, orientacao_sexual").single()));
});

// ---- Vínculos acadêmicos
r.post("/:id/vinculos", validate({ params: idParam, body: vinculoSchema }), auditar("criar", "vinculo_academico"), async (req, res) => {
  res.status(201).json(unwrap(await req.db.from("vinculo_academico").insert({ ...req.valid.body, aluno_id: req.valid.params.id }).select().single()));
});

r.patch("/:id/vinculos/:vid", validate({ params: z.object({ id: uuid, vid: uuid }), body: vinculoSchema.partial().strict() }), auditar("atualizar", "vinculo_academico", "vid"), async (req, res) => {
  const { id, vid } = req.valid.params;
  res.json(unwrap(await req.db.from("vinculo_academico").update(req.valid.body).eq("id", vid).eq("aluno_id", id).select().single()));
});

r.delete("/:id/vinculos/:vid", requireRole("administrador"), validate({ params: z.object({ id: uuid, vid: uuid }) }), auditar("excluir", "vinculo_academico", "vid"), async (req, res) => {
  const { id, vid } = req.valid.params;
  const { data, error } = await req.db.from("vinculo_academico").delete().eq("id", vid).eq("aluno_id", id).select("id");
  if (error) {
    const erro = traduzir(error);
    if (erro.codigo === "REFERENCIA_INVALIDA") throw conflict("Este vínculo está em uso por um acompanhamento e não pode ser excluído.", "VINCULO_EM_USO");
    throw erro;
  }
  if (!data?.length) throw notFound();
  res.status(204).end();
});

export default r;

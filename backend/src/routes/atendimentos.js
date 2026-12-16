import { Router } from "express";
import { z } from "zod";
import { validate } from "../lib/validate.js";
import { auditar } from "../lib/audit.js";
import { unwrap, unwrapPagina } from "../lib/db.js";
import { traduzir } from "../lib/traduzir.js";
import { forbidden, badRequest, conflict } from "../lib/errors.js";
import { idParam, intId, uuid, texto, textoObrig, dataISO, dataHora, paginacao, intervaloDe, MODALIDADE } from "../lib/schemas.js";
import { termoBusca, inicioDoDia, diaSeguinte, inicioDoMes, inicioDoProximoMes } from "../lib/busca.js";
import { acompanhamentosDoUsuario } from "../lib/escopo.js";
import { validarAtendenteResponsavel } from "../lib/responsavel.js";

const r = Router();
const STATUS = z.enum(["agendado", "realizado", "falta", "cancelado", "reagendado"]);
const unicos = (lista, chave) => [...new Map(lista.map((x) => [x[chave], x])).values()];

// Regras do banco: só atendimento REALIZADO tem duração, demandas, resumo, retorno, temas, intervenções,
// avaliações, materiais e encaminhamentos. Validamos aqui para devolver um erro claro.
const CAMPOS_SO_REALIZADO = ["fim", "duracao_minutos", "demanda_especifica", "outras_demandas", "resumo", "solicitou_retorno"];

function calcularDuracaoMinutos(inicio, fim) {
  const inicioMs = Date.parse(inicio);
  const fimMs = Date.parse(fim);
  const diferencaMs = fimMs - inicioMs;
  if (!Number.isFinite(inicioMs) || !Number.isFinite(fimMs) || diferencaMs <= 0 || diferencaMs % 60_000 !== 0)
    return null;
  return diferencaMs / 60_000;
}
const LISTAS = ["temas", "intervencoes", "avaliacoes", "materiais", "encaminhamentos"];

// Valida início/fim de um atendimento realizado (mesmas regras na criação e na edição).
function validarHorarioRealizado(b, ctx) {
  if (b.inicio && new Date(b.inicio) > new Date())
    ctx.addIssue({ code: "custom", path: ["inicio"], message: "A data do atendimento realizado não pode ser futura." });
  if (!b.fim) return;
  if (!b.inicio) {
    ctx.addIssue({ code: "custom", path: ["inicio"], message: "Informe a hora de início junto com a hora de fim." });
    return;
  }
  const duracao = calcularDuracaoMinutos(b.inicio, b.fim);
  if (!duracao) ctx.addIssue({ code: "custom", path: ["fim"], message: "A hora de fim precisa ser posterior à hora de início." });
  else if (duracao > 600) ctx.addIssue({ code: "custom", path: ["fim"], message: "A duração máxima permitida é de 10 horas." });
}

function exigirSoRealizado(b, ctx) {
  if (!b.status || b.status === "realizado") return;
  const preenchido = [
    ...CAMPOS_SO_REALIZADO.filter((c) => b[c] !== undefined && b[c] !== null),
    ...LISTAS.filter((l) => b[l]?.length),
    ...(b.retorno_agendado ? ["retorno_agendado"] : []),
  ];
  if (preenchido.length) {
    ctx.addIssue({ code: "custom", path: [preenchido[0]], message: "Só atendimentos realizados podem ter horário final, duração, demandas, resumo, temas, intervenções, materiais, encaminhamentos ou retorno." });
  }
}

const listas = {
  temas: z.array(intId).max(30),
  intervencoes: z.array(z.object({ intervencao_id: intId, descricao: texto(2000) }).strict()).max(30),
  avaliacoes: z.array(z.object({ intervencao_id: intId, resultado: z.enum(["nao_fez", "fez_parcialmente", "fez_completamente", "desenvolveu_sozinho"]), observacao: texto(2000) }).strict()).max(30),
  materiais: z.array(z.object({ material_id: intId, forma_uso: z.enum(["aplicado_na_sessao", "enviado_ao_aluno"]).nullish() }).strict()).max(30),
  encaminhamentos: z.array(z.object({ destino: textoObrig(300), motivo: texto(2000) }).strict()).max(10),
};
const campos = {
  atendente_id: uuid, inicio: dataHora, modalidade: MODALIDADE,
  duracao_minutos: z.number().int().min(1).max(600).nullish(),
  demanda_especifica: texto(), outras_demandas: texto(), resumo: texto(20000), observacoes: texto(),
  solicitou_retorno: z.boolean().nullish(),
};
const retornoAgendado = z.object({ inicio: dataHora, modalidade: MODALIDADE.default("presencial"), atendente_id: uuid.optional() }).strict();

// Um POST grava o atendimento inteiro (agendado ou realizado) e, se pedido, já agenda o retorno.
const criarSchema = z.object({
  acompanhamento_id: uuid, status: STATUS.default("agendado"),
  ...campos, fim: dataHora.optional(), atendente_id: uuid.optional(), modalidade: MODALIDADE.default("presencial"),
  temas: listas.temas.optional(), intervencoes: listas.intervencoes.optional(), avaliacoes: listas.avaliacoes.optional(),
  materiais: listas.materiais.optional(), encaminhamentos: listas.encaminhamentos.optional(),
  retorno_agendado: retornoAgendado.nullish(),
}).strict().superRefine((b, ctx) => {
  exigirSoRealizado(b, ctx);
  if (b.status === "realizado") {
    if (!b.fim) ctx.addIssue({ code: "custom", path: ["fim"], message: "Informe a hora de fim do atendimento." });
    validarHorarioRealizado(b, ctx);
  }
  if (b.status === "agendado" && new Date(b.inicio) <= new Date())
    ctx.addIssue({ code: "custom", path: ["inicio"], message: "O agendamento precisa ser em uma data futura." });
  if (b.retorno_agendado && new Date(b.retorno_agendado.inicio) <= new Date())
    ctx.addIssue({ code: "custom", path: ["retorno_agendado", "inicio"], message: "O retorno agendado precisa ser em uma data futura." });
});

// No PATCH, cada lista enviada SUBSTITUI a atual; lista ausente não é alterada.
const editarSchema = z.object({ status: STATUS, ...campos, fim: dataHora, ...listas, retorno_agendado: retornoAgendado.nullish() })
  .partial().strict().superRefine((b, ctx) => {
    exigirSoRealizado(b, ctx);
    if (b.status === "realizado") {
      // completar um atendimento agendado: a duração vem da hora de fim (calculada no servidor)
      if (!b.fim && b.duracao_minutos == null)
        ctx.addIssue({ code: "custom", path: ["fim"], message: "Informe a hora de fim do atendimento." });
      validarHorarioRealizado(b, ctx);
    }
    if (b.status === "agendado" && b.inicio && new Date(b.inicio) <= new Date())
      ctx.addIssue({ code: "custom", path: ["inicio"], message: "O agendamento precisa ser em uma data futura." });
    if (b.retorno_agendado && new Date(b.retorno_agendado.inicio) <= new Date())
      ctx.addIssue({ code: "custom", path: ["retorno_agendado", "inicio"], message: "O retorno agendado precisa ser em uma data futura." });
  });

const NAO_REALIZADO = Object.fromEntries([
  ...CAMPOS_SO_REALIZADO.map((c) => [c, null]),
  ...LISTAS.map((l) => [l, []]),
]);

function montarPayload(b, usuario, responsavelAtual = null) {
  const p = { ...b };
  // A hora final é usada para calcular a duração no servidor; o banco mantém início + minutos.
  if (p.fim) {
    const duracao = calcularDuracaoMinutos(p.inicio, p.fim);
    if (!duracao || duracao > 600) throw badRequest("Informe um intervalo válido de até 10 horas.", "HORARIO_INVALIDO");
    p.duracao_minutos = duracao;
  }
  delete p.fim;
  if (p.intervencoes) p.intervencoes = unicos(p.intervencoes, "intervencao_id");
  if (p.avaliacoes) p.avaliacoes = unicos(p.avaliacoes, "intervencao_id");
  if (p.materiais) p.materiais = unicos(p.materiais, "material_id");
  if (p.temas) p.temas = [...new Set(p.temas)];
  if (p.retorno_agendado) {
    p.retorno_agendado = { ...p.retorno_agendado, atendente_id: p.retorno_agendado.atendente_id ?? responsavelAtual ?? p.atendente_id ?? usuario.id };
    p.solicitou_retorno = true; // quem agenda o retorno pediu retorno
  } else {
    delete p.retorno_agendado;
  }
  return p;
}

async function responsavelDoAcompanhamento(req, acompanhamentoId) {
  const caso = unwrap(await req.db.from("acompanhamento")
    .select("id, status, responsavel_id").eq("id", acompanhamentoId).maybeSingle());
  if (!caso || caso.status !== "ativo" || !caso.responsavel_id)
    throw conflict("O agendamento exige um acompanhamento ativo com profissional responsável.", "RESPONSAVEL_INVALIDO");
  return validarAtendenteResponsavel(req, caso.responsavel_id);
}

function conferirAtendente(req, atendenteId) {
  if (req.user.papel === "atendente" && atendenteId && atendenteId !== req.user.id)
    throw forbidden("Atendentes só registram atendimentos em seu próprio nome.");
}

const COLUNAS_LISTA =
  "id, acompanhamento_id, aluno_id, polo_id, inicio, duracao_minutos, modalidade, status, aluno_nome, aluno_nome_social, matricula, curso, atendente_id, atendente_nome, temas, numero, tipo, retorno_status";

r.get("/", validate({ query: paginacao.extend({
  busca: z.string().max(100).optional(), de: dataISO.optional(), ate: dataISO.optional(),
  atendente_id: uuid.optional(), modalidade: MODALIDADE.optional(), status: STATUS.optional(),
  acompanhamento_id: uuid.optional(), aluno_id: uuid.optional(),
}).extend({ limite: z.coerce.number().int().min(1).max(100).default(8) }) }), auditar("listar", "atendimento"), async (req, res) => {
  const q = req.valid.query;
  let consulta = req.db.from("vw_atendimentos_lista").select(COLUNAS_LISTA, { count: "exact" });
  if (req.user.papel === "atendente") {
    const ids = await acompanhamentosDoUsuario(req);
    if (!ids.length) return res.json({ dados: [], total: 0, pagina: q.pagina, limite: q.limite });
    consulta = consulta.in("acompanhamento_id", ids);
  }
  const termo = termoBusca(q.busca);
  if (termo) consulta = consulta.ilike("busca", `%${termo}%`);
  if (q.de) consulta = consulta.gte("inicio", inicioDoDia(q.de));
  if (q.ate) consulta = consulta.lt("inicio", inicioDoDia(diaSeguinte(q.ate)));
  for (const campo of ["atendente_id", "modalidade", "status", "acompanhamento_id", "aluno_id"]) if (q[campo]) consulta = consulta.eq(campo, q[campo]);
  const [de, ate] = intervaloDe(q);
  const pagina = unwrapPagina(await consulta.order("inicio", { ascending: false }).range(de, ate), q);
  const ids = pagina.dados.map((item) => item.id);
  const estados = ids.length
    ? unwrap(await req.db.from("atendimento").select("id, confirmacao_status").in("id", ids))
    : [];
  const confirmacoes = new Map(estados.map((item) => [item.id, item.confirmacao_status]));
  res.json({
    ...pagina,
    dados: pagina.dados.map((item) => ({
      ...item,
      confirmacao_status: confirmacoes.get(item.id) ?? "nao_requerida",
    })),
  });
});

// Cartões da tela de atendimentos
r.get("/resumo", async (req, res) => {
  const contar = async (aplicar, tabela = "vw_atendimentos_lista") => {
    const { count, error } = await aplicar(req.db.from(tabela).select("*", { count: "exact", head: true }));
    if (error) throw traduzir(error);
    return count ?? 0;
  };
  const [total, realizados, agendados, esteMes, retornosPendentes] = await Promise.all([
    contar((q) => q), contar((q) => q.eq("status", "realizado")), contar((q) => q.eq("status", "agendado")),
    contar((q) => q.gte("inicio", inicioDoMes()).lt("inicio", inicioDoProximoMes())),
    contar((q) => q, "vw_retornos_pendentes"),
  ]);
  res.json({ total, realizados, agendados, esteMes, retornosPendentes });
});

r.get("/retornos-pendentes", auditar("listar", "retorno_pendente"), async (req, res) => {
  let consulta = req.db.from("vw_retornos_pendentes")
    .select("acompanhamento_id, aluno_id, aluno_nome, aluno_nome_social, responsavel_id, responsavel_nome, ultimo_atendimento");
  if (req.user.papel === "atendente") consulta = consulta.eq("responsavel_id", req.user.id);
  const linhas = unwrap(await consulta.order("ultimo_atendimento", { ascending: true }));
  res.json(linhas.map((x) => ({ acompanhamentoId: x.acompanhamento_id, alunoId: x.aluno_id,
    nome: x.aluno_nome_social || x.aluno_nome, ultimoAtendimento: x.ultimo_atendimento, responsavel: x.responsavel_nome })));
});

r.post("/", validate({ body: criarSchema }), auditar("criar", "atendimento"), async (req, res) => {
  const iniciadoEm = Date.now();
  const b = req.valid.body;
  console.info("[ATENDIMENTO_POST_RECEBIDO]", {
    status: b.status,
    temHoraFim: Boolean(b.fim),
    quantidadeTemas: b.temas?.length ?? 0,
    quantidadeIntervencoes: b.intervencoes?.length ?? 0,
    quantidadeMateriais: b.materiais?.length ?? 0,
    quantidadeEncaminhamentos: b.encaminhamentos?.length ?? 0,
  });

  try {
    conferirAtendente(req, b.atendente_id);
    conferirAtendente(req, b.retorno_agendado?.atendente_id);
    const responsavelAtual = (b.status === "agendado" || b.retorno_agendado)
      ? await responsavelDoAcompanhamento(req, b.acompanhamento_id) : null;
    const gestor = ["administrador", "supervisor"].includes(req.user.papel);
    const atendenteEscolhido = b.atendente_id ?? (b.status === "agendado"
      ? (gestor ? responsavelAtual : req.user.id)
      : null);
    if (b.status === "agendado" && atendenteEscolhido !== responsavelAtual)
      throw conflict("O profissional precisa ser o responsável atual pelo acompanhamento.", "RESPONSAVEL_INVALIDO");
    if (b.retorno_agendado?.atendente_id && b.retorno_agendado.atendente_id !== responsavelAtual)
      throw conflict("O retorno precisa ser atribuído ao responsável atual pelo acompanhamento.", "RESPONSAVEL_INVALIDO");
    const payload = montarPayload({ ...b, ...(atendenteEscolhido && { atendente_id: atendenteEscolhido }) }, req.user, responsavelAtual);

    console.info("[ATENDIMENTO_RPC_INICIO]", {
      status: payload.status,
      duracaoMinutos: payload.duracao_minutos ?? null,
      quantidadeTemas: payload.temas?.length ?? 0,
      quantidadeIntervencoes: payload.intervencoes?.length ?? 0,
      quantidadeMateriais: payload.materiais?.length ?? 0,
      quantidadeEncaminhamentos: payload.encaminhamentos?.length ?? 0,
      temRetornoAgendado: Boolean(payload.retorno_agendado),
    });

    const { data, error } = await req.db.rpc("registrar_atendimento", { p_id: null, p_dados: payload });
    if (error) {
      console.error("[ATENDIMENTO_RPC_ERRO]", {
        codigo: error.code,
        mensagem: error.message,
        dica: error.hint,
        duracaoMs: Date.now() - iniciadoEm,
      });
      throw traduzir(error);
    }

    console.info("[ATENDIMENTO_RPC_OK]", { duracaoMs: Date.now() - iniciadoEm });
    res.status(201).json({ id: data });
  } catch (error) {
    console.error("[ATENDIMENTO_POST_FALHOU]", {
      nome: error?.name,
      codigo: error?.code ?? error?.codigo,
      status: error?.status,
      mensagem: error?.message,
      duracaoMs: Date.now() - iniciadoEm,
    });
    throw error;
  }
});

r.get("/:id", validate({ params: idParam }), auditar("ler", "atendimento"), async (req, res) => {
  res.json(unwrap(await req.db.from("atendimento").select(
    "id, acompanhamento_id, atendente_id, inicio, duracao_minutos, modalidade, status, demanda_especifica, outras_demandas, resumo, observacoes, solicitou_retorno, criado_em, " +
    "atendente:membro_equipe!atendimento_atendente_id_fkey(nome), " +
    "acompanhamento:acompanhamento!atendimento_acompanhamento_id_fkey(aluno_id, polo_id, aluno(id, nome, nome_social)), " +
    "temas:atendimento_tema(tema_id), intervencoes:atendimento_intervencao(intervencao_id, descricao), " +
    "avaliacoes:avaliacao_intervencao(intervencao_id, resultado, observacao), materiais:atendimento_material(material_id, forma_uso), " +
    "encaminhamentos:encaminhamento(id, destino, motivo)",
  ).eq("id", req.valid.params.id).single()));
});

// Editar dados e/ou refazer o registro (ex.: transformar um atendimento agendado em realizado).
r.patch("/:id", validate({ params: idParam, body: editarSchema }), auditar("atualizar", "atendimento"), async (req, res) => {
  const b = req.valid.body;
  if (!Object.keys(b).length) throw badRequest("Nenhum campo para atualizar.");
  conferirAtendente(req, b.atendente_id);
  conferirAtendente(req, b.retorno_agendado?.atendente_id);
  let responsavelAtual = null;
  if (b.status === "agendado" || b.retorno_agendado) {
    const atual = unwrap(await req.db.from("atendimento").select("acompanhamento_id, atendente_id").eq("id", req.valid.params.id).maybeSingle());
    const acompanhamentoId = atual?.acompanhamento_id;
    if (!acompanhamentoId) throw conflict("Não foi possível identificar o acompanhamento deste agendamento.", "ACOMPANHAMENTO_AUSENTE");
    responsavelAtual = await responsavelDoAcompanhamento(req, acompanhamentoId);
    if (b.status === "agendado" && (b.atendente_id ?? atual.atendente_id) !== responsavelAtual)
      throw conflict("O profissional precisa ser o responsável atual pelo acompanhamento.", "RESPONSAVEL_INVALIDO");
  }
  if (b.retorno_agendado?.atendente_id && b.retorno_agendado.atendente_id !== responsavelAtual)
    throw conflict("O retorno precisa ser atribuído ao responsável atual pelo acompanhamento.", "RESPONSAVEL_INVALIDO");
  // mudar para falta/cancelado/etc. limpa o registro (o banco exige)
  const base = b.status && b.status !== "realizado" ? { ...NAO_REALIZADO, ...b } : b;
  const payload = montarPayload(base, req.user, responsavelAtual);
  const { error } = await req.db.rpc("registrar_atendimento", { p_id: req.valid.params.id, p_dados: payload });
  if (error) throw traduzir(error);
  res.status(204).end();
});

export default r;

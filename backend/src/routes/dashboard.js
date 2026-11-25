import { Router } from "express";
import { z } from "zod";
import { validate } from "../lib/validate.js";
import { unwrap } from "../lib/db.js";
import { auditar } from "../lib/audit.js";
import { uuid, dataISO } from "../lib/schemas.js";
import { acompanhamentosDoUsuario } from "../lib/escopo.js";

const r = Router();
const querySchema = z.object({
  de: dataISO.nullish(), ate: dataISO.nullish(), atendente_id: z.union([uuid, z.literal("todos")]).optional(),
}).strict().refine((v) => !v.de || !v.ate || v.de <= v.ate, { message: "Período inválido." });

async function todas(consultaBase) {
  const saida = [];
  for (let inicio = 0; ; inicio += 1000) {
    const linhas = unwrap(await consultaBase().range(inicio, inicio + 999));
    saida.push(...linhas);
    if (linhas.length < 1000) return saida;
  }
}

r.get("/", validate({ query: querySchema }), auditar("listar", "dashboard"), async (req, res) => {
  const q = req.valid.query;
  const ids = await acompanhamentosDoUsuario(req);
  const filtroAtendente = req.user.papel === "atendente" ? req.user.id : q.atendente_id;
  const limitarCasos = (consulta) => {
    if (ids !== null) return ids.length ? consulta.in("acompanhamento_id", ids) : consulta.in("acompanhamento_id", ["00000000-0000-0000-0000-000000000000"]);
    return consulta;
  };

  const atendimentos = await todas(() => {
    let consulta = req.db.from("vw_atendimentos_lista")
      .select("id, acompanhamento_id, inicio, status, atendente_id, atendente_nome, temas");
    consulta = limitarCasos(consulta);
    if (filtroAtendente && filtroAtendente !== "todos") consulta = consulta.eq("atendente_id", filtroAtendente);
    if (q.de) consulta = consulta.gte("inicio", `${q.de}T00:00:00-03:00`);
    if (q.ate) consulta = consulta.lt("inicio", `${q.ate}T23:59:59.999-03:00`);
    return consulta.order("inicio").order("id");
  });

  let solicitacaoQuery = req.db.from("solicitacao").select("id", { count: "exact", head: true }).eq("status", "pendente");
  if (q.de) solicitacaoQuery = solicitacaoQuery.gte("recebida_em", `${q.de}T00:00:00-03:00`);
  if (q.ate) solicitacaoQuery = solicitacaoQuery.lt("recebida_em", `${q.ate}T23:59:59.999-03:00`);
  const { count: solicitacoes, error: erroSolicitacoes } = await solicitacaoQuery;
  if (erroSolicitacoes) throw erroSolicitacoes;

  let acompanhamentosQuery = req.db.from("acompanhamento").select("id, responsavel_id").eq("status", "ativo");
  if (ids !== null) acompanhamentosQuery = ids.length ? acompanhamentosQuery.in("id", ids) : acompanhamentosQuery.in("id", ["00000000-0000-0000-0000-000000000000"]);
  else if (filtroAtendente && filtroAtendente !== "todos") acompanhamentosQuery = acompanhamentosQuery.eq("responsavel_id", filtroAtendente);
  const acompanhamentosAtivos = unwrap(await acompanhamentosQuery);

  let retornosQuery = req.db.from("vw_retornos_pendentes").select("acompanhamento_id, aluno_id, aluno_nome, aluno_nome_social, responsavel_id, responsavel_nome, ultimo_atendimento");
  if (ids !== null) retornosQuery = ids.length ? retornosQuery.in("acompanhamento_id", ids) : retornosQuery.in("acompanhamento_id", ["00000000-0000-0000-0000-000000000000"]);
  else if (filtroAtendente && filtroAtendente !== "todos") retornosQuery = retornosQuery.eq("responsavel_id", filtroAtendente);
  const retornos = unwrap(await retornosQuery.order("ultimo_atendimento"));

  const realizadosIds = atendimentos.filter((x) => x.status === "realizado").map((x) => x.id);
  let temas = [];
  if (realizadosIds.length) {
    const lotes = [];
    for (let i = 0; i < realizadosIds.length; i += 100) lotes.push(realizadosIds.slice(i, i + 100));
    const paginasRelacoes = await Promise.all(lotes.map((lote) => req.db.from("atendimento_tema")
      .select("atendimento_id, tema_id").in("atendimento_id", lote)));
    const relacoes = paginasRelacoes.flatMap((resultado) => unwrap(resultado));
    const idsTemas = [...new Set(relacoes.map((x) => x.tema_id))];
    if (idsTemas.length) {
      const catalogo = unwrap(await req.db.from("tema").select("id, nome").eq("ativo", true).in("id", idsTemas));
      const nomes = new Map(catalogo.map((x) => [x.id, x.nome]));
      const contagem = new Map();
      for (const rel of relacoes) if (nomes.has(rel.tema_id)) contagem.set(rel.tema_id, (contagem.get(rel.tema_id) ?? 0) + 1);
      temas = [...contagem].map(([id, quantidade]) => ({ id, nome: nomes.get(id), quantidade }))
        .sort((a, b) => b.quantidade - a.quantidade || a.nome.localeCompare(b.nome, "pt-BR")).slice(0, 4);
    }
  }

  res.json({ atendimentos, solicitacoes: solicitacoes ?? 0, acompanhamentosAtivos: acompanhamentosAtivos.length,
    retornos: retornos.map((x) => ({ acompanhamentoId: x.acompanhamento_id, alunoId: x.aluno_id,
      nome: x.aluno_nome_social || x.aluno_nome, ultimoAtendimento: x.ultimo_atendimento, responsavel: x.responsavel_nome })), temas });
});

export default r;

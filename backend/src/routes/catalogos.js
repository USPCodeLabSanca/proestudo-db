import { Router } from "express";
import { z } from "zod";
import { requireRole } from "../middleware/auth.js";
import { validate, parse } from "../lib/validate.js";
import { auditar } from "../lib/audit.js";
import { unwrap } from "../lib/db.js";
import { intId, textoObrig, texto } from "../lib/schemas.js";

// Listas de apoio vêm SEMPRE do banco. Novo tema/intervenção/material = uma linha nova aqui, sem mexer no código.
const DEFS = {
  polos: ["polo", { nome: textoObrig(120) }],
  "unidades-academicas": ["unidade_academica", { nome: textoObrig(200), instituicao: z.enum(["UFSCar", "USP", "Outra"]), sigla: textoObrig(30), campus: texto(100) }],
  cursos: ["curso", { nome: textoObrig(200), unidade_academica_id: intId, nivel: z.enum(["graduacao", "pos_graduacao", "outro"]) }],
  "formas-ingresso": ["forma_ingresso", { nome: textoObrig(120) }],
  "canais-divulgacao": ["canal_divulgacao", { nome: textoObrig(120) }],
  temas: ["tema", { nome: textoObrig(120), descricao: texto(1000) }],
  intervencoes: ["intervencao", { nome: textoObrig(160), descricao: texto(2000), tema_id: intId.nullish() }],
  materiais: ["material", { nome: textoObrig(160), tipo: z.enum(["ferramenta", "orientacao"]), link: z.string().url().regex(/^https?:\/\//i, "Use http(s)").nullish() }],
};
const defs = Object.fromEntries(
  Object.entries(DEFS).map(([chave, [tabela, forma]]) => [
    chave,
    { tabela, criar: z.object(forma).strict(), editar: z.object({ ...forma, ativo: z.boolean() }).partial().strict() },
  ]),
);
const nomeParam = z.object({ nome: z.enum(Object.keys(defs)) });
const nomeIdParam = nomeParam.extend({ id: intId });

const r = Router();

// Tudo que os selects do formulário precisam, numa chamada só (apenas itens ativos).
r.get("/", async (req, res) => {
  const ativos = (tabela, colunas = "*") => req.db.from(tabela).select(colunas).eq("ativo", true).order("nome");
  const [polos, unidades, cursos, formas, canais, temas, intervencoes, materiais] = (
    await Promise.all([
      ativos("polo"),
      ativos("unidade_academica"),
      ativos("curso", "id, nome, nivel, unidade_academica_id, unidade_academica(sigla, instituicao)"),
      ativos("forma_ingresso"),
      ativos("canal_divulgacao"),
      ativos("tema"),
      ativos("intervencao"),
      ativos("material"),
    ])
  ).map(unwrap);
  res.json({ polos, unidadesAcademicas: unidades, cursos, formasIngresso: formas, canaisDivulgacao: canais, temas, intervencoes, materiais });
});

// Manutenção das listas: só a administração (o RLS também exige). Sem DELETE: desative com { "ativo": false }.
r.use(requireRole("administrador"));

r.get("/:nome", validate({ params: nomeParam }), async (req, res) => {
  res.json(unwrap(await req.db.from(defs[req.valid.params.nome].tabela).select("*").order("nome")));
});

r.post("/:nome", validate({ params: nomeParam }), auditar("criar", "catalogo", "nome"), async (req, res) => {
  const d = defs[req.valid.params.nome];
  const corpo = parse(d.criar, req.body);
  res.status(201).json(unwrap(await req.db.from(d.tabela).insert(corpo).select().single()));
});

r.patch("/:nome/:id", validate({ params: nomeIdParam }), auditar("atualizar", "catalogo", "nome"), async (req, res) => {
  const { nome, id } = req.valid.params;
  const d = defs[nome];
  const corpo = parse(d.editar, req.body);
  res.json(unwrap(await req.db.from(d.tabela).update(corpo).eq("id", id).select().single()));
});

export default r;

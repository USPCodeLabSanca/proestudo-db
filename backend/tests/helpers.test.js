import { test } from "node:test";
import assert from "node:assert/strict";
import { traduzir } from "../src/lib/traduzir.js";
import { termoBusca, deslocarDia, inicioDoProximoMes } from "../src/lib/busca.js";
import { HttpError } from "../src/lib/errors.js";

test("traduz restrição de e-mail duplicado do aluno", () => {
  const e = traduzir({ code: "23505", message: 'duplicate key value violates unique constraint "aluno_email_unico"', details: "Key (email)=(a@b.com) already exists." });
  assert.equal(e.status, 409);
  assert.equal(e.codigo, "ALUNO_JA_EXISTE");
  assert.ok(!JSON.stringify(e).includes("a@b.com"), "não pode vazar o valor");
});

test("traduz horário duplicado e acompanhamento ativo único", () => {
  assert.equal(traduzir({ code: "23505", message: 'violates unique constraint "atendimento_horario_unico"' }).codigo, "HORARIO_OCUPADO");
  assert.equal(traduzir({ code: "23505", message: 'violates unique constraint "acompanhamento_um_ativo_por_aluno"' }).codigo, "ACOMPANHAMENTO_ATIVO_EXISTE");
});

test("RLS (42501) vira 403 e linha inexistente vira 404", () => {
  assert.equal(traduzir({ code: "42501", message: "new row violates row-level security policy" }).status, 403);
  assert.equal(traduzir({ code: "PGRST116", message: "0 rows" }).status, 404);
});

test("mensagem de gatilho (check_violation) é repassada; a genérica não", () => {
  const g = traduzir({ code: "23514", message: "Só é possível registrar temas em atendimento com status realizado." });
  assert.match(g.message, /Só é possível registrar temas/);
  const c = traduzir({ code: "23514", message: 'new row for relation "x" violates check constraint "y"' });
  assert.equal(c.message, "Algum valor não atende às regras do banco.");
});

test("tabela ausente avisa para aplicar as migrações; erro desconhecido vira 500 genérico", () => {
  assert.equal(traduzir({ code: "PGRST205" }).codigo, "BANCO_DESATUALIZADO");
  const e = traduzir({ code: "XX000", message: "segredo interno" });
  assert.equal(e.status, 500);
  assert.ok(!e.message.includes("segredo"));
});

test("HttpError passa direto", () => {
  const h = new HttpError(418, "x");
  assert.equal(traduzir(h), h);
});

test("termoBusca remove acento e caracteres do filtro", () => {
  assert.equal(termoBusca("  Natália, (Souza)*%  "), "natalia souza");
  assert.equal(termoBusca(undefined), "");
});

test("datas em Brasília", () => {
  assert.equal(deslocarDia("2026-03-01", -1), "2026-02-28");
  assert.equal(deslocarDia("2026-12-31", 1), "2027-01-01");
  assert.match(inicioDoProximoMes(), /^\d{4}-\d{2}-01T00:00:00-03:00$/);
});

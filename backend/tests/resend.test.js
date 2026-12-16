import { test } from "node:test";
import assert from "node:assert/strict";
import { enviarEmailConfirmacao, montarEmailConfirmacao } from "../src/lib/resend.js";
import { processarUm } from "../src/lib/outboxProcessor.js";
import { solicitarReenvioConfirmacao } from "../src/lib/confirmacaoEmail.js";

const evento = {
  id: "outbox-uuid-1",
  atendimento_id: "atendimento-uuid-1",
  confirmacao_versao: 3,
  destinatario_email: "atendente@example.edu.br",
  destinatario_nome: "Profissional",
  inicio: "2026-12-15T15:30:00.000Z",
  modalidade: "remoto",
  tentativas: 1,
  aluno_nome: "Nome confidencial do aluno",
};

const configResend = {
  apiKey: "re_test_secret_123456789",
  senderEmail: "agenda@example.edu.br",
  senderName: "Pró-Estudo",
  frontUrl: "https://proestudo.example",
};

test("monta aviso mínimo com destinatário correto e um único botão para a Agenda", () => {
  const email = montarEmailConfirmacao(evento, configResend);
  assert.equal(email.to[0], evento.destinatario_email);
  assert.equal(email.from, "Pró-Estudo <agenda@example.edu.br>");
  assert.equal(email.link, "https://proestudo.example/agenda?confirmar=atendimento-uuid-1");
  assert.match(email.text, /15 de dezembro de 2026/);
  assert.match(email.text, /12:30/);
  assert.match(email.text, /Remoto/);
  assert.equal((email.html.match(/<a\s/g) ?? []).length, 1);
  assert.match(email.html, />Acessar minha agenda<\/a>/);
  assert.doesNotMatch(email.html, />\s*(Aceitar|Recusar)\s*</i);
  assert.doesNotMatch(email.html, /Nome confidencial do aluno/);
  assert.doesNotMatch(email.link, /Nome confidencial do aluno/);
});

test("escapa modalidade e não aceita URL de agenda fora de HTTP(S)", () => {
  const email = montarEmailConfirmacao({ ...evento, modalidade: "<script>alert(1)</script>" }, configResend);
  assert.match(email.html, /&lt;script&gt;/);
  assert.doesNotMatch(email.html, /<script>/);
  assert.throws(
    () => montarEmailConfirmacao(evento, { ...configResend, frontUrl: "javascript:alert(1)" }),
    /HTTP ou HTTPS/,
  );
});

test("envia pela API oficial Resend e guarda o ID retornado", async () => {
  let chamada;
  const id = await enviarEmailConfirmacao(evento, configResend, async (url, options) => {
    chamada = { url, options };
    return { ok: true, status: 200, json: async () => ({ id: "resend-email-id" }) };
  });

  assert.equal(id, "resend-email-id");
  assert.equal(chamada.url, "https://api.resend.com/emails");
  assert.equal(chamada.options.method, "POST");
  assert.equal(chamada.options.headers.Authorization, `Bearer ${configResend.apiKey}`);
  const payload = JSON.parse(chamada.options.body);
  assert.equal(payload.to[0], evento.destinatario_email);
  assert.equal(payload.from, "Pró-Estudo <agenda@example.edu.br>");
  assert.match(payload.html, /Acessar minha agenda/);
  assert.equal("bcc" in payload, false);
});

test("traduz erros HTTP do Resend sem registrar chave ou e-mail", async () => {
  await assert.rejects(
    enviarEmailConfirmacao(evento, configResend, async () => ({
      ok: false,
      status: 403,
      json: async () => ({
        name: "validation_error",
        message: `Sender rejected for ${evento.destinatario_email}; Bearer ${configResend.apiKey}`,
      }),
    })),
    (erro) => {
      assert.match(erro.message, /Resend HTTP 403/);
      assert.match(erro.message, /validation_error/);
      assert.doesNotMatch(erro.message, /atendente@example.edu.br|re_test_secret/);
      return true;
    },
  );
});

test("trata timeout e resposta 2xx sem ID como falhas de envio", async () => {
  await assert.rejects(
    enviarEmailConfirmacao(evento, configResend, async () => {
      throw Object.assign(new Error("fetch timed out"), { name: "TimeoutError" });
    }),
    /timed out/,
  );
  await assert.rejects(
    enviarEmailConfirmacao(evento, configResend, async () => ({
      ok: true, status: 200, json: async () => ({}),
    })),
    /without an email ID/,
  );
});

function bancoFalso(respostas) {
  const chamadas = [];
  return {
    chamadas,
    db: {
      query: async (sql, parametros = []) => {
        chamadas.push({ sql, parametros });
        const resposta = respostas.shift();
        if (resposta instanceof Error) throw resposta;
        return resposta;
      },
    },
  };
}

test("outbox envia apenas evento vigente e marca-o como enviado", async () => {
  const falso = bancoFalso([
    { rows: [evento] },
    { rows: [{ vigente: true }] },
    { rows: [] },
  ]);
  let quantidadeEnvios = 0;
  const processado = await processarUm(falso.db, async () => {
    quantidadeEnvios += 1;
    return "resend-email-id";
  });

  assert.equal(processado, true);
  assert.equal(quantidadeEnvios, 1);
  assert.match(falso.chamadas[0].sql, /for update skip locked limit 1/i);
  assert.match(falso.chamadas[2].sql, /estado = 'enviado'/);
  assert.deepEqual(falso.chamadas[2].parametros, [evento.id, "resend-email-id"]);
});

test("outbox marca evento obsoleto sem chamar o provedor", async () => {
  const falso = bancoFalso([
    { rows: [evento] },
    { rows: [{ vigente: false }] },
    { rows: [] },
  ]);
  let enviou = false;
  await processarUm(falso.db, async () => { enviou = true; });

  assert.equal(enviou, false);
  assert.match(falso.chamadas[2].sql, /estado = 'obsoleto'/);
});

test("falha de envio preserva tentativas e agenda backoff sem guardar segredo", async () => {
  const falso = bancoFalso([
    { rows: [evento] },
    { rows: [{ vigente: true }] },
    { rows: [] },
  ]);
  await processarUm(falso.db, async () => {
    throw new Error(`Resend HTTP 401 Bearer ${configResend.apiKey}`);
  });

  const atualizacao = falso.chamadas[2];
  assert.match(atualizacao.sql, /estado = 'falhou'/);
  assert.deepEqual(atualizacao.parametros, [evento.id, 120, "Resend HTTP 401 Bearer [redigido]"]);
  assert.doesNotMatch(atualizacao.parametros[2], /re_test_secret/);
});

test("reenvio manual continua chamando a RPC existente com o atendimento correto", async () => {
  const chamadas = [];
  const estado = await solicitarReenvioConfirmacao({
    rpc: async (...args) => {
      chamadas.push(args);
      return { data: "pendente", error: null };
    },
  }, evento.atendimento_id);

  assert.equal(estado, "pendente");
  assert.deepEqual(chamadas, [[
    "reenviar_email_confirmacao_atendimento",
    { p_id: evento.atendimento_id },
  ]]);
});

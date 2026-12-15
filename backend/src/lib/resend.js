import { readFileSync } from "node:fs";

const API_URL = "https://api.resend.com/emails";
const TIME_ZONE = "America/Sao_Paulo";
const LOGO_CID = "proestudo-logo";
const LOGO_ANEXO = Object.freeze({
  filename: "logo-proestudo.png",
  content: readFileSync(new URL("../assets/logo-proestudo-email.png", import.meta.url)).toString("base64"),
  content_type: "image/png",
  content_id: LOGO_CID,
});

function escaparHtml(valor) {
  return String(valor ?? "").replace(/[&<>\"']/g, (caractere) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[caractere]);
}

function mensagemSegura(valor) {
  return String(valor ?? "")
    .replace(/\bBearer\s+\S+/gi, "Bearer [redigido]")
    .replace(/\bre_[A-Za-z0-9_-]{8,}\b/g, "[chave redigida]")
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[e-mail]")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 260);
}

function linkDaAgenda(frontUrl, atendimentoId) {
  let base;
  try {
    base = new URL(frontUrl);
  } catch {
    throw new Error("FRONT_URL inválida para o link da agenda.");
  }
  if (!['http:', 'https:'].includes(base.protocol)) {
    throw new Error("FRONT_URL precisa usar HTTP ou HTTPS.");
  }
  if (typeof atendimentoId !== "string" || !atendimentoId.trim()) {
    throw new Error("O evento não contém o identificador do atendimento.");
  }

  const url = new URL("/agenda", base);
  url.searchParams.set("confirmar", atendimentoId);
  return url.toString();
}

function montarHtmlConfirmacao({ data, horario, modalidade, link }) {
  return `<!doctype html>
<html lang="pt-BR">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
  <body style="margin:0;padding:0;background-color:#f0f5f2;font-family:Arial,Helvetica,sans-serif;color:#19352f">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Um novo horário foi reservado e aguarda sua confirmação.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f0f5f2">
      <tr><td align="center" style="padding:34px 16px">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden">
          <tr><td style="height:7px;background-color:#55d6b2;font-size:0;line-height:0">&nbsp;</td></tr>
          <tr><td align="center" style="padding:26px 28px;background-color:#075447">
            <img src="cid:${LOGO_CID}" width="156" alt="Pró-Estudo UFSCar" style="display:block;width:156px;max-width:100%;height:auto;border:0">
          </td></tr>
          <tr><td style="padding:34px 36px 12px">
            <p style="margin:0 0 12px;color:#087d65;font-size:12px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase">Agenda de atendimento</p>
            <h1 style="margin:0;color:#153d34;font-size:27px;line-height:1.25;font-weight:700">Novo agendamento aguardando você</h1>
            <p style="margin:16px 0 0;color:#52645e;font-size:16px;line-height:1.6">Uma solicitação foi adicionada à sua agenda. Confira o horário e responda pelo sistema Pró-Estudo.</p>
          </td></tr>
          <tr><td style="padding:20px 36px 8px">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f8f5;border:1px solid #dcebe3;border-radius:12px">
              <tr><td style="padding:19px 20px 15px;border-bottom:1px solid #dcebe3">
                <p style="margin:0 0 5px;color:#71827b;font-size:12px;font-weight:bold;letter-spacing:.7px;text-transform:uppercase">Data</p>
                <p style="margin:0;color:#19352f;font-size:17px;font-weight:bold;line-height:1.45">${escaparHtml(data)}</p>
              </td></tr>
              <tr><td style="padding:15px 20px;border-bottom:1px solid #dcebe3">
                <p style="margin:0 0 5px;color:#71827b;font-size:12px;font-weight:bold;letter-spacing:.7px;text-transform:uppercase">Horário</p>
                <p style="margin:0;color:#19352f;font-size:17px;font-weight:bold;line-height:1.45">${escaparHtml(horario)}</p>
              </td></tr>
              <tr><td style="padding:15px 20px 19px">
                <p style="margin:0 0 5px;color:#71827b;font-size:12px;font-weight:bold;letter-spacing:.7px;text-transform:uppercase">Modalidade</p>
                <p style="margin:0;color:#19352f;font-size:17px;font-weight:bold;line-height:1.45">${escaparHtml(modalidade)}</p>
              </td></tr>
            </table>
          </td></tr>
          <tr><td align="center" style="padding:24px 36px 12px">
            <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" bgcolor="#087d65" style="border-radius:8px">
              <a href="${escaparHtml(link)}" style="display:inline-block;padding:15px 25px;border:1px solid #087d65;border-radius:8px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">Abrir minha agenda</a>
            </td></tr></table>
            <p style="margin:18px 0 0;color:#66766f;font-size:13px;line-height:1.6">Entre na sua conta para consultar os detalhes e confirmar ou recusar a solicitação.</p>
          </td></tr>
          <tr><td style="padding:22px 36px 30px">
            <p style="margin:0;color:#86928d;font-size:12px;line-height:1.6">Se o botão não funcionar, copie este endereço para o navegador:<br><a href="${escaparHtml(link)}" style="color:#087d65;word-break:break-all">${escaparHtml(link)}</a></p>
          </td></tr>
          <tr><td style="padding:18px 28px;background-color:#f7faf8;border-top:1px solid #e5eee9;text-align:center">
            <p style="margin:0;color:#71827b;font-size:12px;line-height:1.6">Pró-Estudo · UFSCar<br>Mensagem automática da agenda de atendimentos.</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

/** Conteúdo mínimo: dados de horário e modalidade; os detalhes do aluno ficam na agenda autenticada. */
export function montarEmailConfirmacao(evento, configuracao) {
  const { senderEmail, senderName, frontUrl } = configuracao ?? {};
  if (!senderEmail || !senderName || !frontUrl) {
    throw new Error("Configure RESEND_SENDER_EMAIL, RESEND_SENDER_NAME e FRONT_URL.");
  }
  if (/[\r\n]/.test(senderName)) {
    throw new Error("RESEND_SENDER_NAME não pode conter quebras de linha.");
  }
  if (!evento?.destinatario_email || !evento?.inicio || !evento?.modalidade) {
    throw new Error("O evento da outbox não contém os dados necessários para o aviso.");
  }

  const instante = new Date(evento.inicio);
  if (!Number.isFinite(instante.getTime())) {
    throw new Error("O evento da outbox contém uma data inválida.");
  }
  const data = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long", timeZone: TIME_ZONE,
  }).format(instante);
  const horario = new Intl.DateTimeFormat("pt-BR", {
    timeStyle: "short", timeZone: TIME_ZONE,
  }).format(instante);
  const modalidade = ({ presencial: "Presencial", remoto: "Remoto" })[evento.modalidade] ?? evento.modalidade;
  const link = linkDaAgenda(frontUrl, evento.atendimento_id);
  const texto = [
    "Um novo agendamento está aguardando sua confirmação no Pró-Estudo.",
    `Data: ${data}`,
    `Horário: ${horario}`,
    `Modalidade: ${modalidade}`,
    "Acesse sua agenda para consultar os detalhes e confirmar ou recusar a solicitação:",
    link,
  ].join("\n\n");
  const html = montarHtmlConfirmacao({ data, horario, modalidade, link });

  return {
    from: `${senderName.trim()} <${senderEmail}>`,
    to: [evento.destinatario_email],
    subject: "Novo agendamento aguardando sua confirmação | Pró-Estudo",
    html,
    text: texto,
    link,
  };
}

/** Envia pelo endpoint oficial REST do Resend; o módulo não registra tokens nem corpos de erro. */
export async function enviarEmailConfirmacao(evento, configuracao, fetchImpl = globalThis.fetch) {
  const { apiKey } = configuracao ?? {};
  if (!apiKey) throw new Error("Configure RESEND_API_KEY.");
  if (typeof fetchImpl !== "function") throw new Error("A API fetch não está disponível neste Node.js.");

  const email = montarEmailConfirmacao(evento, configuracao);
  const payload = {
    from: email.from,
    to: email.to,
    subject: email.subject,
    html: email.html,
    text: email.text,
    attachments: [LOGO_ANEXO],
  };
  let resposta;
  try {
    resposta = await fetchImpl(API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (erro) {
    const mensagem = erro?.name === "TimeoutError" || erro?.name === "AbortError"
      ? "Resend request timed out after 15 seconds."
      : `Resend network error: ${mensagemSegura(erro?.message) || "falha de conexão"}`;
    throw new Error(mensagem);
  }

  const corpo = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const nome = typeof corpo?.name === "string" ? mensagemSegura(corpo.name) : "";
    const detalhe = typeof corpo?.message === "string" ? mensagemSegura(corpo.message) : "";
    const diagnostico = [nome, detalhe].filter(Boolean).join(": ");
    throw new Error(`Resend HTTP ${resposta.status}${diagnostico ? ` — ${diagnostico}` : ""}`);
  }
  if (typeof corpo?.id !== "string" || !corpo.id.trim()) {
    throw new Error("Resend returned a successful response without an email ID.");
  }
  return corpo.id;
}

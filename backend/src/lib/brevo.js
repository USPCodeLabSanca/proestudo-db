import { config } from "../config.js";

function escapar(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export async function enviarEmailConfirmacao(evento) {
  if (!config.BREVO_API_KEY || !config.BREVO_SENDER_EMAIL || !config.BREVO_SENDER_NAME || !config.FRONT_URL)
    throw new Error("Configuração da Brevo ou FRONT_URL ausente.");

  const data = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long", timeStyle: "short", timeZone: "America/Sao_Paulo",
  }).format(new Date(evento.inicio));
  const modalidade = ({ presencial: "Presencial", remoto: "Remoto" })[evento.modalidade] ?? evento.modalidade;
  const link = new URL(`/agenda?confirmar=${encodeURIComponent(evento.atendimento_id)}`, config.FRONT_URL).toString();
  const nome = escapar(evento.destinatario_nome);
  const texto = `Olá, ${evento.destinatario_nome}. Você recebeu uma solicitação de confirmação de atendimento para ${data}, modalidade ${modalidade}. Acesse o ProEstudo para aceitar ou recusar: ${link}`;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f6fb;font-family:Arial,sans-serif;color:#202638"><main style="max-width:560px;margin:32px auto;padding:32px;background:#fff;border-radius:12px"><h1 style="font-size:22px;color:#263b73">ProEstudo</h1><p>Olá, ${nome}.</p><p>Você recebeu uma solicitação de confirmação de atendimento.</p><p><strong>Data e horário:</strong> ${escapar(data)}<br><strong>Modalidade:</strong> ${escapar(modalidade)}</p><p style="margin:28px 0"><a href="${escapar(link)}" style="background:#3156a5;color:#fff;padding:13px 20px;border-radius:7px;text-decoration:none">Acessar solicitação</a></p><p style="font-size:13px;color:#586174">Entre no ProEstudo com sua conta para aceitar ou recusar.</p></main></body></html>`;

  const resposta = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": config.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: config.BREVO_SENDER_EMAIL, name: config.BREVO_SENDER_NAME },
      to: [{ email: evento.destinatario_email, name: evento.destinatario_nome }],
      subject: "Confirmação de agendamento — ProEstudo", htmlContent: html, textContent: texto,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const payload = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(`Brevo HTTP ${resposta.status}`);
  return payload.messageId ?? null;
}

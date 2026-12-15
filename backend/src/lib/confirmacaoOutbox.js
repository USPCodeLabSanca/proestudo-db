import pg from "pg";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";
import { enviarEmailConfirmacao } from "./brevo.js";

const { Pool } = pg;
const certificadoRaiz = fileURLToPath(new URL("../../certs/prod-ca-2021.crt", import.meta.url));
let pool;
let timer;
let executando = false;

function poolOutbox() {
  if (!config.OUTBOX_DATABASE_URL) throw new Error("OUTBOX_DATABASE_URL não configurada.");
  const connectionUrl = new URL(config.OUTBOX_DATABASE_URL);
  connectionUrl.searchParams.set("sslmode", "verify-full");
  connectionUrl.searchParams.set("sslrootcert", certificadoRaiz);
  pool ??= new Pool({ connectionString: connectionUrl.toString(), max: 2 });
  return pool;
}

async function processarUm() {
  const db = poolOutbox();
  const claim = await db.query(`
    with proximo as (
      select id from private.confirmacao_email_outbox
      where (estado in ('pendente', 'falhou') and disponivel_em <= now())
         or (estado = 'processando' and bloqueado_em < now() - interval '2 minutes')
      order by disponivel_em, criado_em
      for update skip locked limit 1
    )
    update private.confirmacao_email_outbox o
       set estado = 'processando', bloqueado_em = now(), tentativas = tentativas + 1
      from proximo where o.id = proximo.id
    returning o.id, o.atendimento_id, o.confirmacao_versao, o.destinatario_email,
      o.destinatario_nome, o.inicio, o.modalidade, o.tentativas
  `);
  const evento = claim.rows[0];
  if (!evento) return false;

  try {
    const vigente = await db.query("select private.confirmacao_email_evento_vigente($1, $2) as vigente", [evento.id, evento.confirmacao_versao]);
    if (!vigente.rows[0]?.vigente) {
      await db.query("update private.confirmacao_email_outbox set estado = 'obsoleto', bloqueado_em = null where id = $1 and estado = 'processando'", [evento.id]);
      return true;
    }
    const messageId = await enviarEmailConfirmacao(evento);
    await db.query(`update private.confirmacao_email_outbox
      set estado = 'enviado', enviado_em = now(), bloqueado_em = null,
          message_id = $2, ultimo_erro = null
      where id = $1 and estado = 'processando'`, [evento.id, messageId]);
  } catch (erro) {
    const atrasoSegundos = Math.min(21_600, 60 * (2 ** Math.min(evento.tentativas, 8)));
    // Nunca persistir destinatário, chave, corpo da resposta nem stack no campo de erro.
    const resumo = String(erro?.message ?? "Falha ao enviar").replace(/\s+/g, " ").slice(0, 400);
    await db.query(`update private.confirmacao_email_outbox
      set estado = 'falhou', bloqueado_em = null,
          disponivel_em = now() + ($2::text || ' seconds')::interval, ultimo_erro = $3
      where id = $1 and estado = 'processando'`, [evento.id, atrasoSegundos, resumo]);
  }
  return true;
}

async function ciclo() {
  if (executando || !config.OUTBOX_DATABASE_URL) return;
  executando = true;
  try {
    while (await processarUm()) { /* drena eventos elegíveis; SKIP LOCKED protege réplicas */ }
  } catch (erro) {
    console.error("[CONFIRMACAO_OUTBOX_ERRO]", erro?.message ?? erro);
  } finally {
    executando = false;
  }
}

export function iniciarWorkerConfirmacoes() {
  if (!config.OUTBOX_DATABASE_URL || !config.BREVO_API_KEY || !config.BREVO_SENDER_EMAIL || !config.BREVO_SENDER_NAME || !config.FRONT_URL) {
    console.warn("[CONFIRMACAO_OUTBOX_DESATIVADA] Configure OUTBOX_DATABASE_URL, BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME e FRONT_URL.");
    return;
  }
  timer = setInterval(ciclo, 5_000);
  timer.unref();
  void ciclo();
}

export async function fecharWorkerConfirmacoes() {
  clearInterval(timer);
  if (pool) await pool.end();
}

import pg from "pg";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";
import { enviarEmailConfirmacao } from "./resend.js";
import { processarUm } from "./outboxProcessor.js";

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

async function ciclo() {
  if (executando || !config.OUTBOX_DATABASE_URL) return;
  executando = true;
  try {
    while (await processarUm(poolOutbox(), (evento) => enviarEmailConfirmacao(evento, {
      apiKey: config.RESEND_API_KEY,
      senderEmail: config.RESEND_SENDER_EMAIL,
      senderName: config.RESEND_SENDER_NAME,
      frontUrl: config.FRONT_URL,
    }))) { /* drena eventos elegíveis; SKIP LOCKED protege réplicas */ }
  } catch (erro) {
    console.error("[CONFIRMACAO_OUTBOX_ERRO]", erro?.message ?? erro);
  } finally {
    executando = false;
  }
}

export function iniciarWorkerConfirmacoes() {
  if (!config.OUTBOX_DATABASE_URL || !config.RESEND_API_KEY || !config.RESEND_SENDER_EMAIL || !config.RESEND_SENDER_NAME || !config.FRONT_URL) {
    console.warn("[CONFIRMACAO_OUTBOX_DESATIVADA] Configure OUTBOX_DATABASE_URL, RESEND_API_KEY, RESEND_SENDER_EMAIL, RESEND_SENDER_NAME e FRONT_URL.");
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

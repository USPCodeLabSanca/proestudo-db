import { traduzir } from "./traduzir.js";

/** Reenvio manual continua passando pela RPC que recria/reativa o evento da outbox. */
export async function solicitarReenvioConfirmacao(db, atendimentoId) {
  const { data, error } = await db.rpc("reenviar_email_confirmacao_atendimento", { p_id: atendimentoId });
  if (error) throw traduzir(error);
  return data;
}

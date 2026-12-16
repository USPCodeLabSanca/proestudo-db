/** Processa no máximo um evento já travado pela outbox; separado do worker para permitir teste sem banco real. */
function resumirErro(erro) {
  return String(erro?.message ?? "Falha ao enviar")
    .replace(/\bBearer\s+\S+/gi, "Bearer [redigido]")
    .replace(/\bre_[A-Za-z0-9_-]{8,}\b/g, "[chave redigida]")
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[e-mail]")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 400);
}

export async function processarUm(db, enviar) {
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
    const vigente = await db.query(
      "select private.confirmacao_email_evento_vigente($1, $2) as vigente",
      [evento.id, evento.confirmacao_versao],
    );
    if (!vigente.rows[0]?.vigente) {
      await db.query(
        "update private.confirmacao_email_outbox set estado = 'obsoleto', bloqueado_em = null where id = $1 and estado = 'processando'",
        [evento.id],
      );
      return true;
    }

    const messageId = await enviar(evento);
    await db.query(`update private.confirmacao_email_outbox
      set estado = 'enviado', enviado_em = now(), bloqueado_em = null,
          message_id = $2, ultimo_erro = null
      where id = $1 and estado = 'processando'`, [evento.id, messageId]);
  } catch (erro) {
    const atrasoSegundos = Math.min(21_600, 60 * (2 ** Math.min(evento.tentativas, 8)));
    // Nunca persistir destinatário, chave, corpo da resposta nem stack no campo de erro.
    const resumo = resumirErro(erro);
    await db.query(`update private.confirmacao_email_outbox
      set estado = 'falhou', bloqueado_em = null,
          disponivel_em = now() + ($2::text || ' seconds')::interval, ultimo_erro = $3
      where id = $1 and estado = 'processando'`, [evento.id, atrasoSegundos, resumo]);
  }
  return true;
}

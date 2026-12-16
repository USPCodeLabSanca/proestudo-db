import { conflict } from "./errors.js";
import { unwrap } from "./db.js";

/** Garante que o responsável escolhido possa receber confirmações de agendamento. */
export async function validarAtendenteResponsavel(req, responsavelId) {
  if (!responsavelId) {
    throw conflict("Selecione um atendente ativo como responsável.", "RESPONSAVEL_OBRIGATORIO");
  }

  const membro = unwrap(await req.db.from("membro_equipe")
    .select("id")
    .eq("id", responsavelId)
    .eq("papel", "atendente")
    .eq("ativo", true)
    .eq("conta_configurada", true)
    .maybeSingle());

  if (!membro) {
    throw conflict("O responsável precisa ser um atendente ativo e com conta configurada.", "RESPONSAVEL_INVALIDO");
  }

  return membro.id;
}

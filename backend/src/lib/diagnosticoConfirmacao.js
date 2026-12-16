import { traduzir } from "./traduzir.js";
import { unauthorized } from "./errors.js";

/**
 * Diagnóstico temporário sob o JWT do usuário. As consultas são somente leitura
 * e não chamam RPCs nem usam service_role.
 */
export async function diagnosticarConfirmacao(req, atendimentoId) {
  const [esquema, token] = (req.headers.authorization ?? "").split(/\s+/);
  if (esquema?.toLowerCase() !== "bearer" || !token) {
    throw unauthorized();
  }

  // Revalida o mesmo JWT encaminhado por req.db; user.id corresponde ao sub
  // autenticado que auth.uid() resolve no contexto da requisição.
  const { data: authData, error: authError } = await req.db.auth.getUser(token);
  if (authError) throw traduzir(authError);

  const authUser = authData?.user;
  if (!authUser?.id) {
    throw unauthorized("Sessão inválida ou expirada");
  }

  // Reconstrói a consulta de private.eu() usando req.db:
  // auth.uid() -> authUser.id; email confirmado; membro com email em minúsculas
  // e ativo. A função SQL exata não pode ser chamada pelo PostgREST neste app.
  let privateEuReconstruido = null;
  let erroReconstrucao = null;
  const emailConfirmado = authUser.email_confirmed_at != null;

  if (emailConfirmado && authUser.email) {
    const { data: membro, error: membroError } = await req.db
      .from("membro_equipe")
      .select("id, papel")
      .eq("email", authUser.email.toLowerCase())
      .eq("ativo", true)
      .maybeSingle();

    if (membroError) throw traduzir(membroError);
    privateEuReconstruido = membro;
  } else if (emailConfirmado && !authUser.email) {
    erroReconstrucao = "O usuário autenticado não possui e-mail para reproduzir a junção de private.eu().";
  }

  // private.membro_atual_id() é SELECT e.id FROM private.eu(); este valor é a
  // reconstrução acima, não uma chamada direta ao helper privado.
  const membroAtualIdReconstruido = privateEuReconstruido?.id ?? null;

  // Esta consulta roda com o JWT de atendente e, portanto, respeita a RLS de
  // authenticated. Sem linha visível, maybeSingle() retorna data null.
  const { data: atendimento, error: atendimentoError } = await req.db
    .from("atendimento")
    .select("atendente_id, status, confirmacao_status")
    .eq("id", atendimentoId)
    .maybeSingle();

  if (atendimentoError) throw traduzir(atendimentoError);

  return {
    auth_uid: authUser.id,
    private_eu_reconstrucao: {
      id: privateEuReconstruido?.id ?? null,
      papel: privateEuReconstruido?.papel ?? null,
      email_confirmado: emailConfirmado,
      membro_ativo_encontrado: privateEuReconstruido !== null,
      erro: erroReconstrucao,
      chamada_sql_direta: false,
    },
    private_membro_atual_id_reconstruido: membroAtualIdReconstruido,
    middleware_membro: {
      id: req.user?.id ?? null,
      papel: req.user?.papel ?? null,
      conta_configurada: req.user?.conta_configurada ?? null,
    },
    identidade: {
      id_reconstruido_igual_ao_middleware:
        privateEuReconstruido?.id != null && privateEuReconstruido.id === req.user?.id,
      papel_reconstruido_igual_ao_middleware:
        privateEuReconstruido?.papel != null && privateEuReconstruido.papel === req.user?.papel,
    },
    atendimento_id: atendimentoId,
    atendimento_visivel: Boolean(atendimento),
    atendimento: atendimento
      ? {
          atendente_id: atendimento.atendente_id,
          status: atendimento.status,
          confirmacao_status: atendimento.confirmacao_status,
        }
      : null,
  };
}

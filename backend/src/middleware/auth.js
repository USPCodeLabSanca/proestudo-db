import { clientePara } from "../lib/db.js";
import { traduzir } from "../lib/traduzir.js";
import { unauthorized, forbidden } from "../lib/errors.js";
import { iniciarAutenticacao, iniciarPosAutenticacao, medirEtapa } from "../lib/diagnosticoPerformance.js";

/**
 * O frontend faz login no Supabase Auth e manda o token em "Authorization: Bearer".
 * 1) o Supabase confirma que o token é válido;
 * 2) o usuário precisa existir ATIVO em membro_equipe (a ligação é pelo e-mail, como no RLS do banco).
 * req.db = cliente que age como o usuário; req.user = cadastro dele na equipe.
 */
export async function authenticate(req, _res, next) {
  iniciarAutenticacao(req);
  const [esquema, token] = (req.headers.authorization ?? "").split(" ");
  if (esquema?.toLowerCase() !== "bearer" || !token) throw unauthorized();

  const db = clientePara(token, req);
  const { data, error } = await medirEtapa(req, "auth_user_ms", () => db.auth.getUser(token));
  if (error || !data?.user?.email) throw unauthorized("Sessão inválida ou expirada");
  if (data.user.app_metadata?.password_configured === false) {
    throw forbidden("Defina sua senha para concluir a configuração da conta.");
  }

  const { data: membro, error: erroMembro } = await medirEtapa(req, "member_lookup_ms", () => db
    .from("membro_equipe")
    .select("id, nome, email, papel, polo_id, vinculo, conta_configurada")
    .eq("email", data.user.email.toLowerCase())
    .eq("ativo", true)
    .eq("conta_configurada", true)
    .maybeSingle());
  if (erroMembro) throw traduzir(erroMembro);
  if (!membro) throw forbidden("Seu usuário não está ativo na equipe do ProEstudo.");

  req.db = db;
  req.user = membro;
  iniciarPosAutenticacao(req);
  next();
}

export const requireRole = (...papeis) => (req, _res, next) =>
  papeis.includes(req.user.papel) ? next() : next(forbidden());

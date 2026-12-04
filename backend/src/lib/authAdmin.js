import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";
import { HttpError } from "./errors.js";

/**
 * Único uso da service_role no projeto: criar/remover a CONTA DE LOGIN de um membro da equipe
 * (Supabase Auth). Ela nunca lê nem grava dados de alunos, acompanhamentos ou atendimentos,
 * e só é chamada a partir de rotas exclusivas da administração.
 */
let cliente;
function admin() {
  if (!config.SUPABASE_SERVICE_ROLE_KEY)
    throw new HttpError(503, "A criação de contas de login não está configurada no servidor.", "AUTH_ADMIN_INDISPONIVEL");
  cliente ??= createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return cliente;
}

/** Cria a conta já confirmada, com senha provisória. Se o e-mail já tem conta, apenas informa (não altera a senha). */
export async function criarContaDeLogin(email, senha) {
  const { data, error } = await admin().auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (!error) return { id: data.user.id, jaExistia: false };
  if (error.code === "email_exists" || /already|registered|exists/i.test(error.message ?? "")) return { id: null, jaExistia: true };
  console.error("[AUTH_ADMIN_ERRO]", { status: error.status, code: error.code });
  if (error.code === "weak_password") throw new HttpError(422, "A senha provisória é fraca demais. Use ao menos 8 caracteres, com letras e números.", "SENHA_FRACA");
  throw new HttpError(500, "Não foi possível criar a conta de login.", "AUTH_ADMIN_FALHA");
}

export async function removerContaDeLogin(id) {
  const { error } = await admin().auth.admin.deleteUser(id);
  if (error) console.error("[AUTH_ADMIN_ERRO_REMOVER]", { status: error.status, code: error.code });
}
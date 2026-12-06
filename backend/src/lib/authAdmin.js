import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";

/**
 * ÚNICO lugar do back-end que usa a service_role, e só para a API de administração do Auth
 * (convidar e excluir contas de login). Nunca é usada para ler ou gravar dados de alunos:
 * isso continua sendo feito com o cliente "como o usuário" de db.js, com RLS.
 */
export const supabaseAdmin = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

/**
 * Convida o e-mail: cria a conta no Auth e envia o e-mail com o link para a pessoa definir a senha.
 * Devolve "enviado", ou "conta_existente" se o e-mail já tinha conta (ex.: criada à mão no painel).
 * Qualquer outro erro é lançado.
 */
export async function convidarUsuario(email) {
  const { data, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${config.FRONT_URL}/definir-senha`,
  });
  if (!error) {
    // app_metadata só pode ser alterado por código confiável. O frontend usa este
    // marcador para distinguir uma sessão de convite de uma conta pronta.
    const { error: erroMarcador } = await supabaseAdmin.auth.admin.updateUserById(data.user.id, {
      app_metadata: { ...data.user.app_metadata, password_configured: false },
    });
    if (erroMarcador) throw erroMarcador;
    return "enviado";
  }
  if (error.code === "email_exists" || /already (been )?registered/i.test(error.message ?? "")) return "conta_existente";
  throw error;
}

/** Marca a conta como configurada após o usuário definir a senha com Auth.updateUser. */
export async function concluirConfiguracaoSenha(userId) {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error) throw error;
  const { error: erroMembro } = await supabaseAdmin.from("membro_equipe")
    .update({ conta_configurada: true })
    .eq("email", data.user.email.toLowerCase());
  if (erroMembro) throw erroMembro;
  const { error: erroAtualizacao } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    app_metadata: { ...data.user.app_metadata, password_configured: true },
  });
  if (erroAtualizacao) throw erroAtualizacao;
}

/**
 * Exclui do Auth a conta com este e-mail. Devolve true se excluiu, false se não havia conta.
 * O supabase-js não busca usuário por e-mail, então percorre a lista (suficiente para uma equipe pequena).
 */
export async function excluirUsuarioPorEmail(email) {
  const alvo = email.toLowerCase();
  const porPagina = 200;
  for (let pagina = 1; ; pagina += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page: pagina, perPage: porPagina });
    if (error) throw error;
    const achado = data.users.find((u) => u.email?.toLowerCase() === alvo);
    if (achado) {
      const { error: erroExclusao } = await supabaseAdmin.auth.admin.deleteUser(achado.id);
      if (erroExclusao) throw erroExclusao;
      return true;
    }
    if (data.users.length < porPagina) return false;
  }
}

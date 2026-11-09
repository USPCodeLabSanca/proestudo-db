import { supabase } from "../lib/supabase";

export async function solicitarRecuperacaoSenha(email) {
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/redefinir-senha`,
  });

  if (error) throw error;

  return data;
}

export async function atualizarSenha(novaSenha) {
  const { data, error } = await supabase.auth.updateUser({
    password: novaSenha,
  });

  if (error) throw error;

  return data;
}
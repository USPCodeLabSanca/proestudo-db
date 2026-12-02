import { supabase } from "../lib/supabase";

export async function buscarMeuPerfil() {
  // Descobre quem está autenticado
  const { data: { user }, error: authError } =
    await supabase.auth.getUser();

  if (authError) {
    throw authError;
  }

  if (!user) {
    throw new Error("Nenhum usuário autenticado.");
  }

  

  // Busca o perfil correspondente à conta autenticada
  const { data, error } = await supabase
    .from("membro_equipe")
    .select("id, nome, email, papel, polo_id")
    .eq("auth_user_id", user.id)
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export async function listarAtendentes() {
  const { data, error } = await supabase
    .from("membro_equipe")
    .select("id, nome")
    .eq("papel", "atendente")
    .order("nome");

  if (error) {
    throw error;
  }

  return data;
}

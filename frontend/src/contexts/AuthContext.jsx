
import { useEffect, useRef, useState } from "react";
import { AuthContext } from "./authContextObject.js";
import { supabase } from "../lib/supabase";
import { buscarMeuPerfil } from "../services/membroService";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [perfil, setPerfil] = useState(null);

  const [loading, setLoading] = useState(true);
  const perfilCarregadoDe = useRef(null); // id de quem já tem perfil carregado
  const [recoveryMode, setRecoveryMode] = useState(false);
  const needsPasswordSetup = user?.app_metadata?.password_configured === false;

  function finalizarRecuperacao() {
  setRecoveryMode(false);
}

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // Ao voltar para a aba, o Supabase reemite a sessão com um objeto `user` novo, mesmo sendo a mesma
      // pessoa. Mantemos o objeto anterior quando nada relevante mudou, para não recarregar o perfil
      // nem desmontar a tela (o que apagaria formulários e modais abertos).
      setUser((anterior) => {
        const novo = session?.user ?? null;
        if (anterior && novo
          && anterior.id === novo.id
          && anterior.app_metadata?.password_configured === novo.app_metadata?.password_configured) {
          return anterior;
        }
        return novo;
      });

      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
      }

      if (event === "SIGNED_OUT" || !session) {
        setRecoveryMode(false);
        setPerfil(null);
        setLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let ativo = true;

    async function carregarPerfil() {
      if (!user || recoveryMode || needsPasswordSetup) {
        perfilCarregadoDe.current = null;
        setPerfil(null);
        setLoading(false);
        return;
      }

      // Só mostra "Carregando…" na primeira carga de cada pessoa; recargas seguintes são silenciosas.
      if (perfilCarregadoDe.current !== user.id) setLoading(true);

      try {
        const dados = await buscarMeuPerfil();

        if (ativo) {
          perfilCarregadoDe.current = user.id;
          setPerfil(dados);
        }
      } catch (error) {
        console.error("Erro ao carregar perfil:", error);

        if (ativo) {
          perfilCarregadoDe.current = null;
          setPerfil(null);
        }
      } finally {
        if (ativo) {
          setLoading(false);
        }
      }
    }

    carregarPerfil();

    return () => {
      ativo = false;
    };
  }, [user, recoveryMode, needsPasswordSetup]);  // `user` só muda de referência quando a pessoa ou o marcador de senha mudam

  return (
    <AuthContext.Provider
      value={{ user, perfil, loading, recoveryMode, needsPasswordSetup, finalizarRecuperacao, }}
    >
      {children}
    </AuthContext.Provider>
  );
}

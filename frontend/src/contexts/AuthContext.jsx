
import { useEffect, useState } from "react";
import { AuthContext } from "./authContextObject.js";
import { supabase } from "../lib/supabase";
import { buscarMeuPerfil } from "../services/membroService";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [perfil, setPerfil] = useState(null);

  const [loading, setLoading] = useState(true);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const needsPasswordSetup = user?.app_metadata?.password_configured === false;

  function finalizarRecuperacao() {
  setRecoveryMode(false);
}

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);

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
        setPerfil(null);
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const dados = await buscarMeuPerfil();

        if (ativo) {
          setPerfil(dados);
        }
      } catch (error) {
        console.error("Erro ao carregar perfil:", error);

        if (ativo) {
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
  }, [user, recoveryMode, needsPasswordSetup]);

  return (
    <AuthContext.Provider
      value={{ user, perfil, loading, recoveryMode, needsPasswordSetup, finalizarRecuperacao, }}
    >
      {children}
    </AuthContext.Provider>
  );
}


import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { buscarMeuPerfil } from "../services/membroService";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);

      if (!session) {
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
      if (!user) {
        setPerfil(null);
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
  }, [user]);

  return (
    <AuthContext.Provider value={{ user, perfil, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

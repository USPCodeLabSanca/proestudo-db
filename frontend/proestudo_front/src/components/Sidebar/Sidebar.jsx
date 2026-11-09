
import { useState } from "react";
import logo from "../../assets/images/logo-proestudo.png";
import { useAuth } from "../../contexts/AuthContext";
import { supabase } from "../../lib/supabase";
import "./Sidebar.css";

function Sidebar() {
  const [paginaAtiva, setPaginaAtiva] = useState("Visão geral");

  const { perfil } = useAuth();

  const paginas = [
    "Visão geral",
    "Alunos",
    "Atendimentos",
    "Novo atendimento",
    "Agenda",
    "Relatórios",
  ];

  // Gera as iniciais do nome para o avatar
  const iniciais = perfil?.nome
    ? perfil.nome
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((parte) => parte[0])
        .join("")
        .toUpperCase()
    : "US";

  // Formata o papel cadastrado no banco
  const papel = perfil?.papel
    ? perfil.papel.charAt(0).toUpperCase() + perfil.papel.slice(1)
    : "Membro da equipe";

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Erro ao sair:", error);
    }
  }

  return (
    <aside className="sidebar">

      <div className="sidebar-logo">
        <img src={logo} alt="Logo Pró-Estudo" />
      </div>

      <nav className="sidebar-navigation">
        {paginas.map((pagina) => (
          <button
            key={pagina}
            className={`sidebar-item ${
              paginaAtiva === pagina ? "active" : ""
            }`}
            onClick={() => setPaginaAtiva(pagina)}
          >
            {pagina}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">

        <div className="sidebar-user">

          <div className="user-avatar">
            {iniciais}
          </div>

          <div className="user-info">
            <strong>{perfil?.nome || "Carregando..."}</strong>
            <span>{papel}</span>
          </div>

        </div>

        <button
          type="button"
          className="sidebar-logout"
          onClick={handleLogout}
        >
          Sair
        </button>

      </div>

    </aside>
  );
}

export default Sidebar;

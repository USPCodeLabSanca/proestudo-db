import { NavLink } from "react-router-dom";
import logo from "../../assets/images/logo-proestudo.png";
import { useAuth } from "../../contexts/useAuth";
import { supabase } from "../../lib/supabase";
import Icon from "../ui/Icon";
import "./Sidebar.css";

function Sidebar() {
  const { perfil } = useAuth();

  const paginas = [
    { nome: "Visão geral", to: "/visaogeral", icone: "home" },
    { nome: "Alunos", to: "/alunos", icone: "users" },
    { nome: "Atendimentos", to: "/atendimentos", icone: "check" },
    { nome: "Agenda", to: "/agenda", icone: "calendar" },
    { nome: "Relatórios", to: "/relatorios", icone: "bars" },
    ...(perfil?.papel === "administrador" ? [{ nome: "Equipe", to: "/equipe", icone: "user" }] : []),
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
          <NavLink
            key={pagina.to}
            to={pagina.to}
            end={pagina.end}
            className={({ isActive }) => `sidebar-item ${isActive ? "active" : ""}`}
          >
            <span className="sidebar-icon"><Icon nome={pagina.icone} tamanho={20} espessura={2.2} /></span>
            <span>{pagina.nome}</span>
          </NavLink>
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
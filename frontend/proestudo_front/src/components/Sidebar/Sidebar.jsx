
import { useState } from "react"
import logo from "../../assets/images/logo-proestudo.png"
import "./Sidebar.css"

function Sidebar() {

  const [paginaAtiva, setPaginaAtiva] = useState("Visão geral")

  const paginas = [
    "Visão geral",
    "Alunos",
    "Atendimentos",
    "Novo atendimento",
    "Agenda",
    "Relatórios"
  ]

  return (
    <aside className="sidebar">

      {/* Logo */}
      <div className="sidebar-logo">
        <img src={logo} alt="Logo Pró-Estudo" />
      </div>

      {/* Navegação */}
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

      {/* Área do usuário */}
      <div className="sidebar-footer">

        <div className="sidebar-user">

          <div className="user-avatar">
            AF
          </div>

          <div className="user-info">
            <strong>Atendente</strong>
            <span>Equipe Pró-Estudo</span>
          </div>

        </div>

        <button
          className="sidebar-logout"
          onClick={() => console.log("Solicitação de logout")}
        >
          Sair
        </button>

      </div>

    </aside>
  )
}

export default Sidebar

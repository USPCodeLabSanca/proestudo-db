import {
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import Login from "./pages/Login/Login";
import RecuperarSenha from "./pages/RecuperarSenha/RecuperarSenha";
import AppLayout from "./components/Layout/AppLayout";
import Alunos from "./pages/Alunos/Alunos";
import AlunoDetalhe from "./pages/AlunoDetalhe/AlunoDetalhe";
import Atendimentos from "./pages/Atendimentos/Atendimentos";
import NovoAtendimento from "./pages/NovoAtendimento/NovoAtendimento";
import { useAuth } from "./contexts/useAuth";
import RedefinirSenha from "./pages/RedefinirSenha/RedefinirSenha";
import VisaoGeral from "./pages/VisaoGeral/VisaoGeral";
import Agenda from "./pages/Agenda/Agenda";
import Relatorios from "./pages/Relatorios/Relatorios";
import Equipe from "./pages/Equipe/Equipe";
import DefinirSenha from "./pages/DefinirSenha/DefinirSenha";

function RotaProtegida({ children }) {
  const location = useLocation();
  const { user, perfil, loading, needsPasswordSetup } = useAuth();

  if (loading) return <p>Carregando...</p>;

  if (!user) return <Navigate to="/" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />;

  if (needsPasswordSetup) return <Navigate to="/definir-senha" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />;

  if (!perfil) {
    return <p>Não foi possível carregar seu perfil.</p>;
  }

  return children;
}

function RotaLogin() {
  const location = useLocation();
  const { user, loading, needsPasswordSetup } = useAuth();

  if (loading) return <p>Carregando...</p>;

  if (user) return <Navigate to={needsPasswordSetup ? "/definir-senha" : location.state?.from || "/visaogeral"} replace />;

  return <Login />;
}


function App() {
  return (
    <Routes>
      <Route path="/" element={<RotaLogin />} />

      <Route
        path="/recuperar-senha"
        element={<RecuperarSenha />}
      />
      
      <Route
        path="/redefinir-senha"
      element={<RedefinirSenha />}
      />
      <Route path="/definir-senha" element={<DefinirSenha />} />

      <Route
        element={
          <RotaProtegida>
            <AppLayout />
          </RotaProtegida>
        }
      >
        <Route path="/visaogeral" element={<VisaoGeral />} />
        <Route path="/alunos" element={<Alunos />} />
        <Route path="/alunos/:id" element={<AlunoDetalhe />} />
        <Route path="/atendimentos" element={<Atendimentos />} />
        <Route path="/atendimentos/novo" element={<NovoAtendimento />} />
        <Route path="/atendimentos/:id/editar" element={<NovoAtendimento />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/relatorios" element={<Relatorios />} />
        <Route path="/equipe" element={<Equipe />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;

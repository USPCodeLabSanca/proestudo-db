import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/Login/Login";
import RecuperarSenha from "./pages/RecuperarSenha/RecuperarSenha";
import Sidebar from "./components/Sidebar/Sidebar";
import { useAuth } from "./contexts/useAuth";
import RedefinirSenha from "./pages/RedefinirSenha/RedefinirSenha";

function RotaProtegida({ children }) {
  const { user, perfil, loading } = useAuth();

  if (loading) return <p>Carregando...</p>;

  if (!user) return <Navigate to="/" replace />;

  if (!perfil) {
    return <p>Não foi possível carregar seu perfil.</p>;
  }

  return children;
}

function RotaLogin() {
  const { user, loading } = useAuth();

  if (loading) return <p>Carregando...</p>;

  if (user) return <Navigate to="/dashboard" replace />;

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

      <Route
        path="/dashboard"
        element={
          <RotaProtegida>
            <div style={{ display: "flex", minHeight: "100vh" }}>
              <Sidebar />
            </div>
          </RotaProtegida>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
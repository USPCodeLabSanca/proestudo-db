
import Login from "./pages/Login/Login";
import Sidebar from "./components/Sidebar/Sidebar";
import { useAuth } from "./contexts/AuthContext";

function App() {
  const { user, perfil, loading } = useAuth();

  // Enquanto verifica a sessão ou carrega o perfil
  if (loading) {
    return <p>Carregando...</p>;
  }

  // Se não estiver autenticado, mostra o login
  if (!user) {
    return <Login />;
  }

  // Se estiver autenticado, mas não tiver perfil
  if (!perfil) {
    return <p>Não foi possível carregar seu perfil.</p>;
  }

  // Usuário autenticado: mostra a área interna
  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <Sidebar />
    </div>
  );
}

export default App;

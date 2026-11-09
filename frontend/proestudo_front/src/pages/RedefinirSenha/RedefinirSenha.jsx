
import { useState } from "react";
import { Link } from "react-router-dom";
import "../Login/Login.css";
import logo from "../../assets/images/logo-proestudo.png";
import { atualizarSenha } from "../../services/authService";
import { useAuth } from "../../contexts/useAuth";

function RedefinirSenha() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const {recoveryMode,loading: authLoading,finalizarRecuperacao,} = useAuth();

  async function handleSubmit(event) {
    event.preventDefault();

    setErrorMessage("");

    if (password !== confirmPassword) {
      setErrorMessage("As senhas informadas não coincidem.");
      return;
    }

    setLoading(true);

    try {
      await atualizarSenha(password);
      finalizarRecuperacao();
      setSuccess(true);
    } catch (error) {
      console.error("Erro ao atualizar senha:", error);
      setErrorMessage(
        "Não foi possível atualizar sua senha. O link pode ter expirado. Tente solicitar uma nova recuperação."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-presentation">
        <img
          src={logo}
          alt="Logo ProEstudo UFSCar"
          className="login-logo"
        />

        <div className="login-text">
          <h1>Apoio para sua jornada acadêmica.</h1>

          <p>
            Orientações e atividades para aprimorar seus estudos.
          </p>

          <span>
            Programa de Capacitação Discente para o Estudo
          </span>
        </div>
      </section>

      <section className="login-form-container">
        <div className="login-form">
          <h2>Redefinir senha</h2>

          {authLoading ? (
            <p>Verificando sua sessão...</p>
          ) : !recoveryMode ? (
            <>
              <p>
                Para redefinir sua senha, solicite um novo link de
                recuperação.
              </p>

              <Link
                to="/recuperar-senha"
                className="login-button"
              >
                Recuperar senha
              </Link>
            </>
          ) : success ? (
            <>
              <p role="status" className="login-success">
                Sua senha foi atualizada com sucesso!
              </p>

              <Link to="/dashboard" className="login-button">
                Ir para o sistema
              </Link>
            </>
          ) : (
            <>
              <p>
                Escolha uma nova senha para acessar sua conta.
              </p>

              <form onSubmit={handleSubmit}>
                <label htmlFor="password">Nova senha</label>

                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Mínimo de 6 caracteres"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  minLength={6}
                  required
                />

                <label htmlFor="confirmPassword">
                  Confirmar nova senha
                </label>

                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Digite a senha novamente"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  minLength={6}
                  required
                />

                {errorMessage && (
                  <p className="login-error" role="alert">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  className="login-button"
                  disabled={loading}
                >
                  {loading
                    ? "Atualizando..."
                    : "Salvar nova senha"}
                </button>
              </form>
            </>
          )}
        </div>
      </section>

      <footer className="login-footer">
        <span>ProEstudo • UFSCar</span>

        <a
          href="https://www.proestudo.ufscar.br/pt-br"
          target="_blank"
          rel="noreferrer"
        >
          Sobre nós
        </a>
      </footer>
    </main>
  );
}

export default RedefinirSenha;

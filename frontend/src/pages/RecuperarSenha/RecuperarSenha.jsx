import { useState } from "react";
import { Link } from "react-router-dom";
import "../Login/Login.css";
import logo from "../../assets/images/logo-proestudo.png";
import { solicitarRecuperacaoSenha } from "../../services/authService";

function RecuperarSenha() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setLoading(true);
    setErrorMessage("");
    setSuccess(false);

    try {
      await solicitarRecuperacaoSenha(email);
      setSuccess(true);
    } catch (error) {
      console.error("Erro ao solicitar recuperação:", error);
      setErrorMessage(
        "Não foi possível processar sua solicitação. Tente novamente mais tarde."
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
          <h2>Recuperar senha</h2>

          <p>
            Informe seu e-mail para receber as instruções de
            recuperação de acesso.
          </p>

          {success ? (
            <>
              <p role="status">
                Se o endereço informado estiver cadastrado, você
                receberá um e-mail com as instruções para redefinir
                sua senha. Verifique também sua caixa de spam.
              </p>

              <Link to="/" className="forgot-password">
                Voltar para o login
              </Link>
            </>
          ) : (
            <form onSubmit={handleSubmit}>
              <label htmlFor="email">E-mail</label>

              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="seu.email@ufscar.br"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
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
                {loading ? "Enviando..." : "Enviar instruções"}
              </button>

              <Link to="/" className="forgot-password">
                Voltar para o login
              </Link>
            </form>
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

export default RecuperarSenha;
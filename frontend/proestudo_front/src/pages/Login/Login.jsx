import { useState } from "react";
import "./Login.css";
import logo from "../../assets/images/logo-proestudo.png";

function Login() {
  const [showPassword, setShowPassword] = useState(false);
  return (
    <main className="login-page">

      <section className="login-presentation">
        <img
          src={logo}
          alt="Logo ProEstudo UFSCar"
          className="login-logo"
        />

        <div className="login-text">
          <h1>
            Apoio para sua jornada acadêmica.
          </h1>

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
          <h2>Acesse sua conta</h2>

          <p>Bem-vindo ao ProEstudo</p>

          <form>
            <label htmlFor="email">E-mail</label>

            <input
              id="email"
              name="email"
              autoComplete="username"
              type="email"
              placeholder="seu.email@ufscar.br"
            />

            <label htmlFor="password">Senha</label>

            <div className="password-field">
              <input
                id="password"
                name="password"
                autoComplete="current-password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
              />
              <button
                type="button"
                className="password-toggle"
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={showPassword}
                aria-controls="password"
                onClick={() => setShowPassword((visible) => !visible)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                  {showPassword && <path d="m3 3 18 18" />}
                </svg>
              </button>
            </div>

            <a href="#" className="forgot-password">
              Esqueceu sua senha?
            </a>

            <button type="submit" className="login-button">
              Entrar
            </button>
          </form>

        </div>

      </section>


      <footer className="login-footer">
        <span>ProEstudo • UFSCar</span>
        <a href="https://www.proestudo.ufscar.br/pt-br">Sobre nós</a>
      </footer>

    </main>
  );
}

export default Login;
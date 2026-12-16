import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { api } from "../../lib/api";
import logo from "../../assets/images/logo-proestudo.png";
import "../Login/Login.css";

const MIN_SENHA = 8;

function DefinirSenha() {
  const navigate = useNavigate();
  const location = useLocation();
  const [estado, setEstado] = useState("verificando");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;
    async function verificarConvite() {
      const parametros = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.slice(1));
      if (parametros.has("error") || hash.has("error")) {
        if (ativo) setEstado("invalido");
        return;
      }

      const { data, error } = await supabase.auth.getSession();
      if (!ativo) return;
      if (error || !data.session) setEstado("invalido");
      else if (data.session.user.app_metadata?.password_configured === false) setEstado("pronto");
      else setEstado("concluido");
    }
    verificarConvite();
    return () => { ativo = false; };
  }, []);

  async function enviar(event) {
    event.preventDefault();
    if (salvando) return;
    setErro("");
    if (senha.length < MIN_SENHA) {
      setErro(`A senha precisa ter pelo menos ${MIN_SENHA} caracteres.`);
      return;
    }
    if (senha !== confirmacao) {
      setErro("As senhas não conferem.");
      return;
    }

    setSalvando(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: senha });
      if (error) throw error;

      // Só libera as rotas depois de o Auth confirmar a senha e o backend
      // atualizar o app_metadata que controla o acesso.
      await api.post("/auth/configurar-senha");
      await supabase.auth.refreshSession();
      navigate(location.state?.from || "/visaogeral", { replace: true });
    } catch (error) {
      setErro(error?.code === "same_password" || /different from the old/i.test(error?.message ?? "")
        ? "A nova senha precisa ser diferente da atual."
        : "Não foi possível concluir a configuração. Confira sua conexão ou solicite um novo convite.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-presentation">
        <img src={logo} alt="Logo ProEstudo UFSCar" className="login-logo" />
        <div className="login-text">
          <h1>Apoio para sua jornada acadêmica.</h1>
          <p>Orientações e atividades para aprimorar seus estudos.</p>
          <span>Programa de Capacitação Discente para o Estudo</span>
        </div>
      </section>

      <section className="login-form-container">
        <div className="login-form">
          <h2>Definir senha</h2>
          {estado === "verificando" ? <p>Verificando o convite…</p> : null}
          {estado === "invalido" && (
            <>
              <p className="login-error" role="alert">Este convite é inválido, expirou ou já foi utilizado.</p>
              <p>Peça ao administrador da equipe que envie um novo convite.</p>
              <Link to="/" className="login-button">Ir para o login</Link>
            </>
          )}
          {estado === "concluido" && (
            <>
              <p role="status">A configuração da sua conta já foi concluída.</p>
              <Link to="/visaogeral" className="login-button">Ir para o sistema</Link>
            </>
          )}
          {estado === "pronto" && (
            <>
              <p>Escolha e confirme uma senha para concluir a configuração da sua conta.</p>
              <form onSubmit={enviar}>
                <label htmlFor="senha">Nova senha</label>
                <input id="senha" type="password" autoComplete="new-password" minLength={MIN_SENHA} value={senha} onChange={(event) => setSenha(event.target.value)} required />
                <label htmlFor="confirmacao">Confirmar senha</label>
                <input id="confirmacao" type="password" autoComplete="new-password" minLength={MIN_SENHA} value={confirmacao} onChange={(event) => setConfirmacao(event.target.value)} required />
                {erro && <p className="login-error" role="alert">{erro}</p>}
                <button type="submit" className="login-button" disabled={salvando}>{salvando ? "Salvando…" : "Definir senha e entrar"}</button>
              </form>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

export default DefinirSenha;

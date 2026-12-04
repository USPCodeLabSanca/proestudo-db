import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Aviso, Field } from "../../components/ui/Ui";
import { supabase } from "../../lib/supabase"; // ajuste ao arquivo que cria o cliente do Supabase no front

const MIN_SENHA = 8;

// Abre pelo link do e-mail de convite. O supabase-js lê o token da URL e cria a sessão sozinho;
// aqui só falta a pessoa escolher a senha.
function DefinirSenha() {
  const navigate = useNavigate();
  const [estado, setEstado] = useState("verificando"); // verificando | pronto | invalido
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;
    // getSession espera o supabase-js terminar de processar o link; sem sessão, o link é inválido ou expirou.
    supabase.auth.getSession().then(({ data }) => {
      if (ativo) setEstado(data.session ? "pronto" : "invalido");
    });
    return () => { ativo = false; };
  }, []);

  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    if (senha.length < MIN_SENHA) return setErro(`A senha precisa ter pelo menos ${MIN_SENHA} caracteres.`);
    if (senha !== confirmacao) return setErro("As senhas não conferem.");
    setSalvando(true);
    setErro("");
    const { error } = await supabase.auth.updateUser({ password: senha });
    if (error) {
      setErro(/different from the old/i.test(error.message) ? "A nova senha precisa ser diferente da atual." : "Não foi possível definir a senha. Tente novamente.");
      setSalvando(false);
      return undefined;
    }
    return navigate("/visaogeral", { replace: true });
  }

  return (
    <main style={{ maxWidth: 420, margin: "10vh auto", padding: "0 16px" }}>
      <section className="card">
        <h1>Definir senha</h1>
        {estado === "verificando" && <p>Verificando o link…</p>}
        {estado === "invalido" && (
          <Aviso>O link é inválido ou expirou. Peça um novo convite ao administrador.</Aviso>
        )}
        {estado === "pronto" && (
          <form onSubmit={enviar} className="form-grid">
            <div className="col-2"><p>Escolha a senha que você vai usar para entrar no sistema.</p></div>
            <Field rotulo="Nova senha" obrigatorio className="col-2">
              <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={MIN_SENHA} autoComplete="new-password" />
            </Field>
            <Field rotulo="Confirmar senha" obrigatorio className="col-2">
              <input type="password" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} required minLength={MIN_SENHA} autoComplete="new-password" />
            </Field>
            <div className="col-2"><Aviso>{erro}</Aviso></div>
            <div className="modal-acoes col-2">
              <button type="submit" className="btn btn-primario" disabled={salvando}>{salvando ? "Salvando…" : "Definir senha e entrar"}</button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}

export default DefinirSenha;
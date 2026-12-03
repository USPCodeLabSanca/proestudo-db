import { useState } from "react";
import { Modal, Field, Aviso } from "../../components/ui/Ui";
import { atualizarAluno } from "../../services/alunoService";
import { mensagemErro } from "../../lib/erros";

function EditarAlunoModal({ aluno, onClose, onSalvo }) {
  const [form, setForm] = useState({
    nome: aluno.nome ?? "", nome_social: aluno.nome_social ?? "", email: aluno.email ?? "", data_nascimento: aluno.data_nascimento ?? "",
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const set = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setErro("");
    try {
      await atualizarAluno(aluno.id, form);
      onSalvo();
    } catch (err) {
      setErro(err?.codigo === "DUPLICADO" ? "Já existe outro aluno com este e-mail." : mensagemErro(err));
      setSalvando(false);
    }
  }

  return (
    <Modal titulo="Editar dados do aluno" onClose={onClose}>
      <form onSubmit={enviar} className="form-grid">
        <Field rotulo="Nome completo" obrigatorio className="col-2">
          <input value={form.nome} onChange={set("nome")} required maxLength={200} autoComplete="off" />
        </Field>
        <Field rotulo="Nome social">
          <input value={form.nome_social} onChange={set("nome_social")} maxLength={200} autoComplete="off" />
        </Field>
        <Field rotulo="Data de nascimento">
          <input type="date" value={form.data_nascimento} onChange={set("data_nascimento")} min="1920-01-01" max={new Date().toISOString().slice(0, 10)} />
        </Field>
        <Field rotulo="E-mail" obrigatorio className="col-2">
          <input type="email" value={form.email} onChange={set("email")} required maxLength={254} autoComplete="off" />
        </Field>
        <div className="col-2"><Aviso>{erro}</Aviso></div>
        <div className="modal-acoes col-2">
          <button type="button" className="btn btn-secundario" onClick={onClose} disabled={salvando}>Cancelar</button>
          <button type="submit" className="btn btn-primario" disabled={salvando}>{salvando ? "Salvando…" : "Salvar alterações"}</button>
        </div>
      </form>
    </Modal>
  );
}

export default EditarAlunoModal;
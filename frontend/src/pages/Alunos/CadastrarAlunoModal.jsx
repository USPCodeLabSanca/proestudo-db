import { useState } from "react";
import { Link } from "react-router-dom";
import { Modal, Field, Aviso } from "../../components/ui/Ui";
import { cadastrarAluno, listarFormasIngresso } from "../../services/alunoService";
import { useAsync } from "../../lib/useAsync";
import { mensagemErro } from "../../lib/erros";

const VAZIO = {
  nome: "", nome_social: "", email: "", data_nascimento: "",
  curso_id: "", matricula: "", ano_ingresso: "", forma_ingresso_id: "",
};

function CadastrarAlunoModal({ cursos, onClose, onCriado }) {
  const [form, setForm] = useState(VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [existenteId, setExistenteId] = useState(null);
  const formas = useAsync(listarFormasIngresso, "formas").dados ?? [];

  const set = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  async function enviar(e) {
    e.preventDefault();
    setSalvando(true);
    setErro("");
    setExistenteId(null);
    try {
      const { nome, nome_social, email, data_nascimento, ...vinculo } = form;
      await cadastrarAluno({ aluno: { nome, nome_social, email, data_nascimento }, vinculo });
      onCriado();
    } catch (err) {
      setErro(mensagemErro(err));
      setExistenteId(err?.codigo === "ALUNO_JA_EXISTE" ? err.detalhes?.aluno_id ?? null : null);
      setSalvando(false);
    }
  }

  return (
    <Modal titulo="Cadastrar aluno" onClose={onClose}>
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
        <Field rotulo="Curso" obrigatorio className="col-2">
          <select value={form.curso_id} onChange={set("curso_id")} required>
            <option value="">Selecione…</option>
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>{c.nome} — {c.unidade_academica?.sigla}</option>
            ))}
          </select>
        </Field>
        <Field rotulo="Matrícula">
          <input value={form.matricula} onChange={set("matricula")} maxLength={50} autoComplete="off" />
        </Field>
        <Field rotulo="Ano de ingresso">
          <input type="number" value={form.ano_ingresso} onChange={set("ano_ingresso")} min="1970" max={new Date().getFullYear() + 1} />
        </Field>
        <Field rotulo="Forma de ingresso" className="col-2">
          <select value={form.forma_ingresso_id} onChange={set("forma_ingresso_id")}>
            <option value="">Não informado</option>
            {formas.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </Field>
        <div className="col-2">
          <Aviso>{erro}</Aviso>
          {existenteId && <Link to={`/alunos/${existenteId}`}>Abrir o cadastro existente</Link>}
        </div>
        <div className="modal-acoes col-2">
          <button type="button" className="btn btn-secundario" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primario" disabled={salvando}>{salvando ? "Salvando…" : "Cadastrar"}</button>
        </div>
      </form>
    </Modal>
  );
}

export default CadastrarAlunoModal;

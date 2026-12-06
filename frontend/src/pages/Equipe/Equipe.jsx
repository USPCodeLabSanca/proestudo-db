import { useState } from "react";
import { Navigate } from "react-router-dom";
import { PageHeader, Badge, Aviso, Modal, Field, Confirmar } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import { useAuth } from "../../contexts/useAuth";
import { useAsync } from "../../lib/useAsync";
import { mensagemErro } from "../../lib/erros";
import { PAPEL, VINCULO_EQUIPE } from "../../lib/rotulos";
import { carregarOpcoes } from "../../services/atendimentoService";
import { listarEquipeCompleta, criarMembro, atualizarMembro, excluirMembro } from "../../services/membroService";

const VAZIO = { nome: "", email: "", papel: "atendente", vinculo: "", polo_id: "" };
function MembroModal({ membro, polos, onClose, onSalvo }) {
  const editando = Boolean(membro);
  const [form, setForm] = useState(editando
    ? { nome: membro.nome, email: membro.email, papel: membro.papel, vinculo: membro.vinculo ?? "", polo_id: membro.polo_id ? String(membro.polo_id) : "" }
    : VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const set = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setErro("");
    const dados = { nome: form.nome, papel: form.papel, vinculo: form.vinculo || null, polo_id: form.polo_id ? Number(form.polo_id) : null };
    try {
      if (editando) await atualizarMembro(membro.id, dados);
      else await criarMembro({ ...dados, email: form.email });
      onSalvo();
    } catch (err) {
      setErro(err?.codigo === "DUPLICADO" ? "Já existe um membro com este e-mail." : mensagemErro(err));
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={editando ? "Editar membro da equipe" : "Novo membro da equipe"} onClose={onClose}>
      <form onSubmit={enviar} className="form-grid">
        <Field rotulo="Nome completo" obrigatorio className="col-2">
          <input value={form.nome} onChange={set("nome")} required maxLength={200} autoComplete="off" />
        </Field>
        <Field rotulo="E-mail de login" obrigatorio className="col-2">
          <input type="email" value={form.email} onChange={set("email")} required maxLength={254} autoComplete="off" disabled={editando} />
        </Field>
        <Field rotulo="Papel" obrigatorio>
          <select value={form.papel} onChange={set("papel")}>
            {Object.entries(PAPEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </Field>
        <Field rotulo="Vínculo">
          <select value={form.vinculo} onChange={set("vinculo")}>
            <option value="">Não informado</option>
            {Object.entries(VINCULO_EQUIPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field rotulo="Polo" className="col-2">
          <select value={form.polo_id} onChange={set("polo_id")}>
            <option value="">Sem polo</option>
            {polos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
        {!editando && <div className="col-2"><Aviso tipo="info">Ao cadastrar, enviamos um convite para este e-mail. O membro cria a própria senha pelo link e o acesso é liberado.</Aviso></div>}
        <div className="col-2"><Aviso>{erro}</Aviso></div>
        <div className="modal-acoes col-2">
          <button type="button" className="btn btn-secundario" onClick={onClose} disabled={salvando}>Cancelar</button>
          <button type="submit" className="btn btn-primario" disabled={salvando}>{salvando ? "Salvando…" : editando ? "Salvar alterações" : "Cadastrar"}</button>
        </div>
      </form>
    </Modal>
  );
}

function Equipe() {
  const { perfil } = useAuth();
  const [versao, setVersao] = useState(0);
  const [modal, setModal] = useState(null); // { tipo: "novo" | "editar" | "excluir", membro? }
  const [ocupado, setOcupado] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const [verArquivados, setVerArquivados] = useState(false);
  const [aviso, setAviso] = useState("");
  const lista = useAsync(() => listarEquipeCompleta({ arquivados: verArquivados }), `equipe:${verArquivados}:${versao}`);
  const polos = useAsync(carregarOpcoes, "opcoes").dados?.polos ?? [];

  if (perfil.papel !== "administrador") return <Navigate to="/visaogeral" replace />;

  const nomePolo = (id) => polos.find((p) => p.id === id)?.nome ?? "—";
  const recarregar = () => { setModal(null); setVersao((v) => v + 1); };
  const fechar = () => { if (!ocupado) { setModal(null); setErroAcao(""); } };

  async function alternarAtivo(m) {
    setErroAcao("");
    setAviso("");
    try {
      await atualizarMembro(m.id, { ativo: !m.ativo });
      setVersao((v) => v + 1);
    } catch (e) {
      setErroAcao(mensagemErro(e));
    }
  }

  async function excluir() {
    if (ocupado) return;
    setOcupado(true);
    setErroAcao("");
    try {
      const { resultado } = await excluirMembro(modal.membro.id);
      const nome = modal.membro.nome;
      setModal(null);
      setAviso(resultado === "arquivado"
        ? `${nome} já tem registros no sistema, então foi arquivado em vez de excluído. Para ver ou restaurar, use "Ver arquivados".`
        : `${nome} foi excluído.`);
      setVersao((v) => v + 1);
    } catch (e) {
      setErroAcao(mensagemErro(e));
    } finally {
      setOcupado(false);
    }
  }

  const membros = lista.dados ?? [];
  return (
    <>
      <PageHeader caminho={["Equipe"]} titulo="Equipe" subtitulo="Cadastre e gerencie atendentes e administradores."
        acao={
          <div className="acoes-atendimento">
            <button type="button" className="btn btn-secundario" onClick={() => { setVerArquivados((v) => !v); setAviso(""); setErroAcao(""); }}>
              {verArquivados ? "Voltar para a equipe" : "Ver arquivados"}
            </button>
            <button type="button" className="btn btn-primario" onClick={() => setModal({ tipo: "novo" })}><Icon nome="plus" tamanho={18} /> Novo membro</button>
          </div>
        } />
      <Aviso>{lista.erro && mensagemErro(lista.erro)}</Aviso>
      {!modal && <Aviso>{erroAcao}</Aviso>}
      {aviso && <Aviso tipo="info">{aviso}</Aviso>}
      {verArquivados && <Aviso tipo="info">Membros arquivados não aparecem na plataforma e não conseguem entrar, mas seus registros continuam no banco. Reativar devolve o acesso.</Aviso>}
      <section className="card">
        <div className="tabela-scroll">
          <table className="tabela">
            <thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Vínculo</th><th>Polo</th><th>Situação</th><th>Ações</th></tr></thead>
            <tbody className={lista.carregando ? "carregando" : ""}>
              {membros.map((m) => (
                <tr key={m.id}>
                  <td>{m.nome}</td>
                  <td>{m.email}</td>
                  <td>{PAPEL[m.papel]}</td>
                  <td>{VINCULO_EQUIPE[m.vinculo] ?? "—"}</td>
                  <td>{m.polo_id ? nomePolo(m.polo_id) : "—"}</td>
                  <td><Badge tom={m.ativo ? "verde" : "cinza"}>{m.ativo ? "Ativo" : "Arquivado"}</Badge></td>
                  <td>
                    <div className="acoes-linha">
                      <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setModal({ tipo: "editar", membro: m })}>Editar</button>
                      {m.id !== perfil.id && (
                        <>
                          <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => alternarAtivo(m)}>{m.ativo ? "Arquivar" : "Reativar"}</button>
                          {m.ativo && <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => { setErroAcao(""); setAviso(""); setModal({ tipo: "excluir", membro: m }); }}>Excluir</button>}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!lista.carregando && !membros.length && !lista.erro && <tr><td colSpan={7} className="vazio">{verArquivados ? "Nenhum membro arquivado." : "Nenhum membro cadastrado."}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {modal?.tipo === "novo" && <MembroModal polos={polos} onClose={fechar} onSalvo={recarregar} />}
      {modal?.tipo === "editar" && <MembroModal membro={modal.membro} polos={polos} onClose={fechar} onSalvo={recarregar} />}
      {modal?.tipo === "excluir" && (
        <Confirmar titulo="Excluir membro" rotuloConfirmar="Excluir" perigo ocupado={ocupado} erro={erroAcao} onClose={fechar} onConfirmar={excluir}>
          <p>Excluir <strong>{modal.membro.nome}</strong>? Se essa pessoa não tiver nenhum registro, o cadastro é removido.</p>
          <Aviso tipo="info">Se já tiver atividade, ela é arquivada em vez de excluída: perde o acesso, mas o histórico fica guardado e dá para restaurar em “Ver arquivados”.</Aviso>
        </Confirmar>
      )}
    </>
  );
}

export default Equipe;

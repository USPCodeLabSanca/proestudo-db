import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PageHeader, Card, Badge, Aviso, Confirmar, Field } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import EditarAlunoModal from "./EditarAlunoModal";
import { useAuth } from "../../contexts/useAuth";
import { buscarAlunoDetalhe, encerrarAcompanhamento, reabrirAcompanhamento, excluirAluno } from "../../services/alunoService";
import { useAsync } from "../../lib/useAsync";
import { fmtData, fmtHora, fmtDataISO } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { STATUS_ATENDIMENTO, MODALIDADE, MOTIVO_ENCERRAMENTO } from "../../lib/rotulos";

function AlunoDetalhe() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const [versao, setVersao] = useState(0);
  const [modal, setModal] = useState(null); // { tipo: "editar" | "encerrar" | "reabrir" | "excluir", acompanhamentoId? }
  const [motivo, setMotivo] = useState("desistencia");
  const [ocupado, setOcupado] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const { dados, erro, carregando } = useAsync(() => buscarAlunoDetalhe(id), `${id}:${versao}`);
  const podeSupervisionar = perfil.papel === "supervisor" || perfil.papel === "administrador";
  const ehAdmin = perfil.papel === "administrador";

  const fechar = () => { if (!ocupado) { setModal(null); setErroAcao(""); } };
  async function executar(acao, aoConcluir) {
    if (ocupado) return;
    setOcupado(true);
    setErroAcao("");
    try {
      await acao();
      setModal(null);
      aoConcluir();
    } catch (e) {
      setErroAcao(mensagemErro(e));
    } finally {
      setOcupado(false);
    }
  }

  if (carregando) return <p>Carregando…</p>;
  if (erro) return <Aviso>{mensagemErro(erro)}</Aviso>;
  if (!dados) {
    return (
      <>
        <PageHeader caminho={["Alunos"]} titulo="Aluno não encontrado" />
        <Link to="/alunos">Voltar para a lista</Link>
      </>
    );
  }

  const { aluno, vinculos, acompanhamentos } = dados;
  return (
    <>
      <PageHeader
        caminho={["Alunos", aluno.nome_social || aluno.nome]}
        titulo={aluno.nome_social || aluno.nome}
        subtitulo={aluno.nome_social ? `Nome civil: ${aluno.nome}` : "Prontuário do aluno"}
        acao={
          <div className="acoes-atendimento">
            <button type="button" className="btn btn-secundario" onClick={() => setModal({ tipo: "editar" })}>Editar dados</button>
            {ehAdmin && <button type="button" className="btn btn-secundario" onClick={() => setModal({ tipo: "excluir" })}>Excluir aluno</button>}
            <button type="button" className="btn btn-primario" onClick={() => navigate(`/atendimentos/novo?aluno=${aluno.id}`)}>
              <Icon nome="plus" tamanho={18} /> Novo atendimento
            </button>
          </div>
        }
      />

      <div className="duas-colunas">
        <Card titulo="Dados do aluno">
          <dl className="lista-dados">
            <dt>E-mail</dt><dd>{aluno.email}</dd>
            <dt>Data de nascimento</dt><dd>{fmtDataISO(aluno.data_nascimento)}</dd>
            <dt>Cadastrado em</dt><dd>{fmtData(aluno.criado_em)}</dd>
          </dl>
        </Card>
        <Card titulo="Vínculos acadêmicos">
          {!vinculos.length && <p className="muted">Nenhum vínculo cadastrado.</p>}
          {vinculos.map((v) => (
            <dl className="lista-dados bloco" key={v.id}>
              <dt>Curso</dt><dd>{v.curso?.nome} — {v.curso?.unidade_academica?.sigla}</dd>
              <dt>Matrícula</dt><dd>{v.matricula ?? "—"}</dd>
              <dt>Ingresso</dt><dd>{v.ano_ingresso ?? "—"}{v.forma_ingresso ? ` · ${v.forma_ingresso.nome}` : ""}</dd>
            </dl>
          ))}
        </Card>
      </div>

      <Card titulo="Histórico de acompanhamentos">
        {!acompanhamentos.length && <p className="muted">Este aluno ainda não tem acompanhamentos.</p>}
        {acompanhamentos.map((a) => (
          <article className="acompanhamento" key={a.id}>
            <header>
              <strong>Início em {fmtDataISO(a.data_inicio)}</strong>
              <Badge tom={a.status === "ativo" ? "verde" : "roxo"}>{a.status === "ativo" ? "Ativo" : "Encerrado"}</Badge>
              <span className="muted">
                {a.polo?.nome}{a.responsavel?.nome ? ` · Responsável: ${a.responsavel.nome}` : ""}
                {a.status === "encerrado" && ` · ${fmtDataISO(a.data_encerramento)} (${MOTIVO_ENCERRAMENTO[a.motivo_encerramento] ?? "—"})`}
              </span>
            </header>
            {a.status === "ativo" && (
              <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => { setMotivo("desistencia"); setModal({ tipo: "encerrar", acompanhamentoId: a.id }); }}>
                Finalizar acompanhamento
              </button>
            )}
            {a.status === "encerrado" && podeSupervisionar && (
              <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setModal({ tipo: "reabrir", acompanhamentoId: a.id })}>
                Reabrir acompanhamento
              </button>
            )}
            {a.queixa_principal && <p className="queixa">{a.queixa_principal}</p>}
            <ul className="linha-tempo">
              {a.atendimento.map((t) => {
                const st = STATUS_ATENDIMENTO[t.status];
                return (
                  <li key={t.id}>
                    {fmtData(t.inicio)} às {fmtHora(t.inicio)} · {MODALIDADE[t.modalidade]}
                    {t.duracao_minutos ? ` · ${t.duracao_minutos} min` : ""} <Badge tom={st.tom}>{st.rotulo}</Badge>
                  </li>
                );
              })}
              {!a.atendimento.length && <li className="muted">Sem atendimentos.</li>}
            </ul>
          </article>
        ))}
      </Card>

      {modal?.tipo === "editar" && <EditarAlunoModal aluno={aluno} onClose={fechar} onSalvo={() => { setModal(null); setVersao((v) => v + 1); }} />}

      {modal?.tipo === "encerrar" && (
        <Confirmar titulo="Finalizar acompanhamento" rotuloConfirmar="Finalizar" ocupado={ocupado} erro={erroAcao} onClose={fechar}
          onConfirmar={() => executar(() => encerrarAcompanhamento(modal.acompanhamentoId, motivo), () => setVersao((v) => v + 1))}>
          <p>Use quando o acompanhamento termina sem um atendimento que o conclua (por exemplo, o aluno deixou de comparecer). O aluno passará a constar como <strong>finalizado</strong>.</p>
          <Field rotulo="Motivo" obrigatorio>
            <select value={motivo} onChange={(e) => setMotivo(e.target.value)}>
              {Object.entries(MOTIVO_ENCERRAMENTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </Confirmar>
      )}

      {modal?.tipo === "reabrir" && (
        <Confirmar titulo="Reabrir acompanhamento" rotuloConfirmar="Reabrir" ocupado={ocupado} erro={erroAcao} onClose={fechar}
          onConfirmar={() => executar(() => reabrirAcompanhamento(modal.acompanhamentoId), () => setVersao((v) => v + 1))}>
          <p>O acompanhamento volta a ficar ativo. Só é possível se o aluno não tiver outro acompanhamento ativo.</p>
        </Confirmar>
      )}

      {modal?.tipo === "excluir" && (
        <Confirmar titulo="Excluir aluno" rotuloConfirmar="Excluir definitivamente" perigo ocupado={ocupado} erro={erroAcao} onClose={fechar}
          onConfirmar={() => executar(() => excluirAluno(aluno.id), () => navigate("/alunos"))}>
          <p>Esta ação não pode ser desfeita. Só é possível excluir alunos sem acompanhamentos nem solicitações; quem já tem histórico fica preservado.</p>
        </Confirmar>
      )}
    </>
  );
}

export default AlunoDetalhe;
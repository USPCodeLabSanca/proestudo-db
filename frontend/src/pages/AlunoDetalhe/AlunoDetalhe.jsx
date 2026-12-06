import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { PageHeader, Card, Badge, Aviso, Confirmar, Field } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import EditarAlunoModal from "./EditarAlunoModal";
import { useAuth } from "../../contexts/useAuth";
import { buscarAlunoDetalhe, encerrarAcompanhamento, reabrirAcompanhamento, excluirAluno, restaurarAluno } from "../../services/alunoService";
import { useAsync } from "../../lib/useAsync";
import { fmtData, fmtHora, fmtDataISO } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { STATUS_ATENDIMENTO, MODALIDADE, MOTIVO_ENCERRAMENTO } from "../../lib/rotulos";

function CampoAtendimento({ rotulo, children, destaque = false }) {
  if (children == null || (typeof children === "string" && !children.trim())) return null;
  return <div className={destaque ? "detalhe-atendimento-bloco destaque" : "detalhe-atendimento-bloco"}><strong>{rotulo}</strong><div>{children}</div></div>;
}

const RESULTADO_INTERVENCAO = {
  nao_fez: "Não fez",
  fez_parcialmente: "Fez parcialmente",
  fez_completamente: "Fez completamente",
  desenvolveu_sozinho: "Desenvolveu sozinho",
};

function DetalhesAtendimento({ atendimento }) {
  const temas = (atendimento.temas ?? []).map((x) => x.tema?.nome).filter(Boolean);
  const intervencoes = atendimento.intervencoes ?? [];
  const avaliacoes = atendimento.avaliacoes ?? [];
  const materiais = atendimento.materiais ?? [];
  const encaminhamentos = atendimento.encaminhamentos ?? [];
  return (
    <div className="detalhes-atendimento">
      <div className="detalhes-atendimento-grade">
        <CampoAtendimento rotulo="Data e horário de início">{fmtData(atendimento.inicio)} às {fmtHora(atendimento.inicio)}</CampoAtendimento>
        <CampoAtendimento rotulo="Atendente">{atendimento.atendente?.nome ?? "Não informado"}</CampoAtendimento>
        <CampoAtendimento rotulo="Modalidade">{MODALIDADE[atendimento.modalidade] ?? "Não informada"}</CampoAtendimento>
        <CampoAtendimento rotulo="Duração">{atendimento.duracao_minutos ? `${atendimento.duracao_minutos} min` : "Não informada"}</CampoAtendimento>
        <CampoAtendimento rotulo="Status">{STATUS_ATENDIMENTO[atendimento.status]?.rotulo ?? "Não informado"}</CampoAtendimento>
        <CampoAtendimento rotulo="Retorno">{atendimento.solicitou_retorno == null ? "Não informado" : atendimento.solicitou_retorno ? "Solicitado" : "Não solicitado"}</CampoAtendimento>
      </div>

      <div className="detalhes-atendimento-grade">
        <CampoAtendimento rotulo="Temas">{temas.length ? temas.join(", ") : <span className="muted">Nenhum tema associado.</span>}</CampoAtendimento>
        <CampoAtendimento rotulo="Demanda específica">{atendimento.demanda_especifica}</CampoAtendimento>
        <CampoAtendimento rotulo="Outras demandas">{atendimento.outras_demandas}</CampoAtendimento>
      </div>

      <CampoAtendimento rotulo="Resumo" destaque>{atendimento.resumo}</CampoAtendimento>
      <CampoAtendimento rotulo="Observações" destaque>{atendimento.observacoes}</CampoAtendimento>

      {intervencoes.length > 0 && <CampoAtendimento rotulo="Intervenções">
        <ul>{intervencoes.map((x, i) => <li key={`${x.intervencao?.nome ?? "intervencao"}-${i}`}>{x.intervencao?.nome ?? "Intervenção"}{x.descricao ? `: ${x.descricao}` : ""}</li>)}</ul>
      </CampoAtendimento>}
      {avaliacoes.length > 0 && <CampoAtendimento rotulo="Resultados das intervenções">
        <ul>{avaliacoes.map((x, i) => <li key={`${x.intervencao?.nome ?? "avaliacao"}-${i}`}>
          {x.intervencao?.nome ?? "Intervenção"}: {RESULTADO_INTERVENCAO[x.resultado] ?? x.resultado}{x.observacao ? ` — ${x.observacao}` : ""}
        </li>)}</ul>
      </CampoAtendimento>}
      {materiais.length > 0 && <CampoAtendimento rotulo="Materiais">
        <ul>{materiais.map((x, i) => <li key={`${x.material?.nome ?? "material"}-${i}`}>{x.material?.nome ?? "Material"}{x.forma_uso ? ` · ${x.forma_uso === "aplicado_na_sessao" ? "Aplicado na sessão" : "Enviado ao aluno"}` : ""}</li>)}</ul>
      </CampoAtendimento>}
      {encaminhamentos.length > 0 && <CampoAtendimento rotulo="Encaminhamentos">
        <ul>{encaminhamentos.map((x) => <li key={x.id}>{x.destino}{x.motivo ? `: ${x.motivo}` : ""}</li>)}</ul>
      </CampoAtendimento>}
    </div>
  );
}

function AlunoDetalhe() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const atendimentoId = searchParams.get("atendimentoId");
  const { perfil } = useAuth();
  const [versao, setVersao] = useState(0);
  const [modal, setModal] = useState(null); // { tipo: "editar" | "encerrar" | "reabrir" | "excluir", acompanhamentoId? }
  const [motivo, setMotivo] = useState("desistencia");
  const [ocupado, setOcupado] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const { dados, erro, carregando } = useAsync(() => buscarAlunoDetalhe(id), `${id}:${versao}`);
  const [expansaoManual, setExpansaoManual] = useState({ atendimentoId: null, id: null });
  const podeSupervisionar = perfil.papel === "supervisor" || perfil.papel === "administrador";
  const ehAdmin = perfil.papel === "administrador";
  const urlAtendimentoDisponivel = atendimentoId && dados?.acompanhamentos?.some((a) => a.atendimento?.some((t) => t.id === atendimentoId));
  const atendimentoExpandidoId = expansaoManual.atendimentoId === atendimentoId
    ? expansaoManual.id
    : urlAtendimentoDisponivel ? atendimentoId : null;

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
            {ehAdmin && aluno.arquivado_em && <button type="button" className="btn btn-secundario" onClick={() => executar(() => restaurarAluno(aluno.id), () => setVersao((v) => v + 1))} disabled={ocupado}>Restaurar aluno</button>}
            {ehAdmin && !aluno.arquivado_em && <button type="button" className="btn btn-secundario" onClick={() => setModal({ tipo: "excluir" })}>Excluir / arquivar aluno</button>}
            {!aluno.arquivado_em && (
              <button type="button" className="btn btn-primario" onClick={() => navigate(`/atendimentos/novo?aluno=${aluno.id}`)}>
                <Icon nome="plus" tamanho={18} /> Novo atendimento
              </button>
            )}
          </div>
        }
      />

      {aluno.arquivado_em && <Aviso tipo="info">Este aluno está arquivado: não aparece na lista de alunos, mas o histórico continua preservado. Use “Restaurar aluno” para devolvê-lo à lista.</Aviso>}
      {erroAcao && !modal && <Aviso>{erroAcao}</Aviso>}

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
                const expandido = atendimentoExpandidoId === t.id;
                const painelId = `detalhes-atendimento-${t.id}`;
                return (
                  <li key={t.id} className={`linha-tempo-item${expandido ? " expandido" : ""}`}>
                    <button type="button" className="linha-tempo-botao" aria-expanded={expandido} aria-controls={painelId}
                      onClick={() => setExpansaoManual({ atendimentoId, id: atendimentoExpandidoId === t.id ? null : t.id })}>
                      <span>{fmtData(t.inicio)} às {fmtHora(t.inicio)} · {MODALIDADE[t.modalidade]}
                        {t.duracao_minutos ? ` · ${t.duracao_minutos} min` : ""}</span>
                      <Badge tom={st.tom}>{st.rotulo}</Badge>
                      <Icon nome={expandido ? "chevronUp" : "chevronDown"} tamanho={18} />
                    </button>
                    <div id={painelId} className={`painel-atendimento-expandido${expandido ? " aberto" : ""}`} aria-hidden={!expandido}>
                      <div className="painel-atendimento-conteudo"><DetalhesAtendimento atendimento={t} /></div>
                    </div>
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
        <Confirmar titulo="Excluir ou arquivar aluno" rotuloConfirmar="Confirmar" perigo ocupado={ocupado} erro={erroAcao} onClose={fechar}
          onConfirmar={() => executar(() => excluirAluno(aluno.id), () => navigate("/alunos"))}>
          <p>Excluir <strong>{aluno.nome_social || aluno.nome}</strong>? Se não houver acompanhamento nem solicitação, o cadastro é removido e isso não pode ser desfeito.</p>
          <Aviso tipo="info">Se já houver histórico, o aluno é arquivado em vez de excluído: sai das listas, mas o registro fica guardado e dá para restaurar em “Ver arquivados”. Para arquivar, não pode haver acompanhamento ativo.</Aviso>
        </Confirmar>
      )}
    </>
  );
}

export default AlunoDetalhe;

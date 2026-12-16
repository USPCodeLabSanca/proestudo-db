import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PageHeader, StatCard, Badge, Rodape, Aviso } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import { listarAtendimentos, resumoAtendimentos, listarEquipe, listarRetornosPendentes } from "../../services/atendimentoService";
import { useAsync } from "../../lib/useAsync";
import { fmtData, fmtHora, iniciais } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { STATUS_ATENDIMENTO, STATUS_CONFIRMACAO, MODALIDADE } from "../../lib/rotulos";
import { formatarDuracaoMinutos } from "../../lib/horario";

const LIMITE = 8;

function Atendimentos() {
  const navigate = useNavigate();
  const sucesso = useLocation().state?.sucesso;
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [f, setF] = useState({ de: "", ate: "", atendenteId: "", modalidade: "", status: "" });
  const [pagina, setPagina] = useState(1);
  const [selecionadoId, setSelecionadoId] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setBuscaAplicada(busca);
      setPagina(1);
    }, 350);
    return () => clearTimeout(t);
  }, [busca]);

  const mudar = (campo) => (e) => {
    setF((x) => ({ ...x, [campo]: e.target.value }));
    setPagina(1);
  };

  const consulta = { busca: buscaAplicada, ...f, pagina, limite: LIMITE };
  const lista = useAsync(() => listarAtendimentos(consulta), JSON.stringify(consulta));
  const resumo = useAsync(resumoAtendimentos, "resumo").dados;
  const retornosPendentes = useAsync(listarRetornosPendentes, "retornos-pendentes").dados?.length ?? 0;
  const equipe = useAsync(listarEquipe, "equipe").dados ?? [];

  const dados = lista.dados?.dados ?? [];
  const total = lista.dados?.total ?? 0;
  const sel = dados.find((a) => a.id === selecionadoId) ?? dados[0];

  return (
    <>
      <PageHeader
        caminho={["Atendimentos"]}
        titulo="Atendimentos"
        subtitulo="Consulte os agendamentos e o histórico de consultas do programa."
        acao={
          <div className="acoes-atendimento">
            <button type="button" className="btn btn-secundario" onClick={() => navigate("/atendimentos/novo?tipo=agendar")}><Icon nome="clock" tamanho={18} /> Agendar atendimento</button>
            <button type="button" className="btn btn-primario" onClick={() => navigate("/atendimentos/novo?tipo=registrar")}><Icon nome="plus" tamanho={18} /> Registrar atendimento</button>
          </div>
        }
      />
      {sucesso && <Aviso tipo="sucesso">{sucesso === "agendar" ? "Atendimento agendado com sucesso." : sucesso === "completar" ? "Atendimento atualizado com sucesso." : "Atendimento registrado com sucesso."}</Aviso>}

      <div className="stats">
        <StatCard icone="users" rotulo="Total de atendimentos" valor={resumo?.total} />
        <StatCard icone="check" rotulo="Realizados" valor={resumo?.realizados} />
        <StatCard icone="clock" rotulo="Agendados" valor={resumo?.agendados} tom="ambar" />
        <StatCard icone="clock" rotulo="Retornos pendentes" valor={retornosPendentes} tom="ambar" />
      </div>

      <div className="toolbar">
        <div className="busca">
          <Icon nome="search" tamanho={18} />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por aluno, responsável ou tema…" aria-label="Buscar atendimentos" maxLength={100} />
        </div>
        <label className="filtro-data">De <input type="date" value={f.de} onChange={mudar("de")} max={f.ate || undefined} /></label>
        <label className="filtro-data">Até <input type="date" value={f.ate} onChange={mudar("ate")} min={f.de || undefined} /></label>
        <select value={f.atendenteId} onChange={mudar("atendenteId")} aria-label="Filtrar por atendente">
          <option value="">Atendente</option>
          {equipe.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
        <select value={f.modalidade} onChange={mudar("modalidade")} aria-label="Filtrar por modalidade">
          <option value="">Modalidade</option>
          {Object.entries(MODALIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={f.status} onChange={mudar("status")} aria-label="Filtrar por status">
          <option value="">Status</option>
          {Object.entries(STATUS_ATENDIMENTO).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
        </select>
      </div>

      <div className="com-painel">
        <section className="card">
          <h2 className="card-titulo">Últimos atendimentos</h2>
          <Aviso>{lista.erro && mensagemErro(lista.erro)}</Aviso>
          <div className="tabela-scroll">
            <table className="tabela">
              <thead>
                <tr><th>Aluno</th><th>Data</th><th>Responsável</th><th>Modalidade</th><th>Tema</th><th>Status</th><th>Confirmação</th><th>Ações</th></tr>
              </thead>
              <tbody className={lista.carregando ? "carregando" : ""}>
                {dados.map((a) => {
                  const st = STATUS_ATENDIMENTO[a.status];
                  return (
                    <tr key={a.id} className={a.id === sel?.id ? "linha-selecionada" : ""}>
                      <td>{a.aluno_nome}</td>
                      <td>{fmtData(a.inicio)}</td>
                      <td>{a.atendente_nome}</td>
                      <td>{MODALIDADE[a.modalidade]}</td>
                      <td>{a.status === "agendado" ? <span className="muted">Ainda não realizado</span> : a.temas || "—"}</td>
                      <td><Badge tom={st.tom}>{st.rotulo}</Badge></td>
                      <td><Badge tom={STATUS_CONFIRMACAO[a.confirmacao_status]?.tom ?? "cinza"}>{STATUS_CONFIRMACAO[a.confirmacao_status]?.rotulo ?? "—"}</Badge></td>
                      <td>
                        <div className="acoes-linha">
                          <button type="button" className="btn-icone" onClick={() => setSelecionadoId(a.id)} aria-label={`Ver detalhes do atendimento de ${a.aluno_nome}`}>
                            <Icon nome="eye" tamanho={18} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-secundario btn-pequeno"
                            onClick={() => navigate(`/atendimentos/${a.id}/editar`)}
                            aria-label={`Editar atendimento de ${a.aluno_nome}`}
                          >
                            Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!lista.carregando && !dados.length && !lista.erro && (
                  <tr><td colSpan={8} className="vazio">Nenhum atendimento encontrado.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <Rodape pagina={pagina} total={total} limite={LIMITE} onChange={setPagina} item="atendimentos" />
        </section>

        <aside className="card painel-detalhes">
          <h2 className="card-titulo">Detalhes do atendimento</h2>
          {sel ? (
            <>
              <div className="aluno-destaque">
                <span className="avatar">{iniciais(sel.aluno_nome)}</span>
                <div>
                  <strong>{sel.aluno_nome}</strong>
                  <small>{sel.matricula ? `Matrícula: ${sel.matricula}` : "Sem matrícula"}{sel.curso ? ` · ${sel.curso}` : ""}</small>
                </div>
              </div>
              <dl className="lista-dados">
                <dt>Data e horário</dt><dd>{fmtData(sel.inicio)} · {fmtHora(sel.inicio).replace(":", "h")}</dd>
                <dt>{sel.status === "agendado" ? "Profissional responsável" : "Profissional que realizou"}</dt><dd>{sel.atendente_nome}</dd>
                <dt>Modalidade</dt><dd>{MODALIDADE[sel.modalidade]}</dd>
                {sel.status === "realizado" && <><dt>Duração</dt><dd>{formatarDuracaoMinutos(sel.duracao_minutos)}</dd><dt>Temas</dt><dd>{sel.temas || "—"}</dd></>}
                <dt>Status</dt><dd><Badge tom={STATUS_ATENDIMENTO[sel.status].tom}>{STATUS_ATENDIMENTO[sel.status].rotulo}</Badge></dd>
                <dt>Confirmação</dt><dd><Badge tom={STATUS_CONFIRMACAO[sel.confirmacao_status]?.tom ?? "cinza"}>{STATUS_CONFIRMACAO[sel.confirmacao_status]?.rotulo ?? "—"}</Badge></dd>
                {sel.retorno_status && <><dt>Retorno</dt><dd>{sel.retorno_status === "pendente" ? "Agendamento com retorno, mas sem data confirmada" : sel.retorno_status === "agendado" ? "Consulta de retorno agendada" : "Encerrado"}</dd></>}
              </dl>
              <button
                type="button"
                className="btn btn-primario largo"
                onClick={() => navigate(`/atendimentos/${sel.id}/editar`)}
              >
                Editar atendimento
              </button>
              <button type="button" className="btn btn-secundario largo" onClick={() => navigate(`/alunos/${sel.aluno_id}`)}>
                Ver prontuário do aluno
              </button>
              <button type="button" className="btn btn-secundario largo" onClick={() => navigate(`/alunos/${sel.aluno_id}?atendimentoId=${sel.id}`)}>
                Detalhes do atendimento
              </button>
            </>
          ) : (
            <p className="muted">Selecione um atendimento na lista.</p>
          )}
        </aside>
      </div>
    </>
  );
}

export default Atendimentos;

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader, StatCard, Badge, Rodape, Aviso } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import CadastrarAlunoModal from "./CadastrarAlunoModal";
import { listarAlunos, resumoAlunos, listarCursos, listarAlunosArquivados, restaurarAluno } from "../../services/alunoService";
import { useAuth } from "../../contexts/useAuth";
import { useAsync } from "../../lib/useAsync";
import { fmtData } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { SITUACAO_ALUNO } from "../../lib/rotulos";

const LIMITE = 10;

// Alunos arquivados (só administração): saíram da lista, mas o histórico continua no banco.
function AlunosArquivados({ navigate }) {
  const [pagina, setPagina] = useState(1);
  const [versao, setVersao] = useState(0);
  const [erroAcao, setErroAcao] = useState("");
  const lista = useAsync(() => listarAlunosArquivados({ pagina, limite: LIMITE }), `arquivados:${pagina}:${versao}`);
  const dados = lista.dados?.dados ?? [];

  async function restaurar(a) {
    setErroAcao("");
    try {
      await restaurarAluno(a.id);
      setVersao((v) => v + 1);
    } catch (e) {
      setErroAcao(mensagemErro(e));
    }
  }

  return (
    <section className="card">
      <h2 className="card-titulo">Alunos arquivados</h2>
      <Aviso tipo="info">Alunos arquivados não aparecem na lista, na busca nem nos retornos pendentes, mas o histórico deles continua no banco. Restaurar devolve o aluno à lista.</Aviso>
      <Aviso>{(lista.erro && mensagemErro(lista.erro)) || erroAcao}</Aviso>
      <div className="tabela-scroll">
        <table className="tabela">
          <thead><tr><th>Nome</th><th>E-mail</th><th>Arquivado em</th><th>Ações</th></tr></thead>
          <tbody className={lista.carregando ? "carregando" : ""}>
            {dados.map((a) => (
              <tr key={a.id}>
                <td>{a.nome_social ? <>{a.nome_social} <small className="muted">({a.nome})</small></> : a.nome}</td>
                <td>{a.email ?? "—"}</td>
                <td>{fmtData(a.arquivado_em)}</td>
                <td>
                  <div className="acoes-linha">
                    <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => navigate(`/alunos/${a.id}`)}>Abrir prontuário</button>
                    <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => restaurar(a)}>Restaurar</button>
                  </div>
                </td>
              </tr>
            ))}
            {!lista.carregando && !dados.length && !lista.erro && <tr><td colSpan={4} className="vazio">Nenhum aluno arquivado.</td></tr>}
          </tbody>
        </table>
      </div>
      <Rodape pagina={pagina} total={lista.dados?.total ?? 0} limite={LIMITE} onChange={setPagina} item="alunos" />
    </section>
  );
}

function Alunos() {
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const ehAdmin = perfil.papel === "administrador";
  const [verArquivados, setVerArquivados] = useState(false);
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [filtros, setFiltros] = useState({ situacao: "", curso: "", periodo: "" });
  const [pagina, setPagina] = useState(1);
  const [versao, setVersao] = useState(0);
  const [modalAberto, setModalAberto] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setBuscaAplicada(busca);
      setPagina(1);
    }, 350);
    return () => clearTimeout(t);
  }, [busca]);

  const mudar = (campo) => (e) => {
    setFiltros((f) => ({ ...f, [campo]: e.target.value }));
    setPagina(1);
  };

  const consulta = { busca: buscaAplicada, ...filtros, pagina, limite: LIMITE };
  const lista = useAsync(() => listarAlunos(consulta), JSON.stringify([consulta, versao]));
  const resumo = useAsync(resumoAlunos, `resumo${versao}`).dados;
  const cursos = useAsync(listarCursos, "cursos").dados ?? [];
  const nomesCursos = [...new Set(cursos.map((c) => c.nome))];

  const dados = lista.dados?.dados ?? [];
  const total = lista.dados?.total ?? 0;

  return (
    <>
      <PageHeader
        caminho={["Alunos"]}
        titulo="Alunos"
        subtitulo="Consulte e gerencie os alunos acompanhados pelo programa."
        acao={
          <div className="acoes-atendimento">
            {ehAdmin && (
              <button type="button" className="btn btn-secundario" onClick={() => setVerArquivados((v) => !v)}>
                {verArquivados ? "Voltar para a lista" : "Ver arquivados"}
              </button>
            )}
            <button type="button" className="btn btn-primario" onClick={() => setModalAberto(true)}>
              <Icon nome="plus" tamanho={18} /> Cadastrar aluno
            </button>
          </div>
        }
      />

      {verArquivados && ehAdmin ? <AlunosArquivados navigate={navigate} /> : <>

      <div className="toolbar">
        <div className="busca">
          <Icon nome="search" tamanho={18} />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, matrícula ou curso…"
            aria-label="Buscar alunos"
            maxLength={100}
          />
        </div>
        <select value={filtros.curso} onChange={mudar("curso")} aria-label="Filtrar por curso">
          <option value="">Curso</option>
          {nomesCursos.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <select value={filtros.situacao} onChange={mudar("situacao")} aria-label="Filtrar por situação">
          <option value="">Situação</option>
          {Object.entries(SITUACAO_ALUNO).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
        </select>
        <select value={filtros.periodo} onChange={mudar("periodo")} aria-label="Filtrar por último atendimento">
          <option value="">Último atendimento</option>
          <option value="30d">Últimos 30 dias</option>
          <option value="90d">Últimos 90 dias</option>
          <option value="ano">Este ano</option>
        </select>
      </div>

      <div className="stats">
        <StatCard icone="users" rotulo="Total de alunos" valor={resumo?.total} />
        <StatCard icone="check" rotulo="Consulta agendada" valor={resumo?.consultaAgendada} />
        <StatCard icone="clock" rotulo="Aguardando agendamento" valor={resumo?.aguardandoAgendamento} />
        <StatCard icone="star" rotulo="Novos no mês" valor={resumo?.novosNoMes} tom="ambar" />
      </div>

      <section className="card">
        <h2 className="card-titulo">Lista de alunos</h2>
        <Aviso>{lista.erro && mensagemErro(lista.erro)}</Aviso>
        <div className="tabela-scroll">
          <table className="tabela">
            <thead>
              <tr><th>Nome</th><th>Matrícula</th><th>Curso</th><th>Situação</th><th>Último atendimento</th><th>Ações</th></tr>
            </thead>
            <tbody className={lista.carregando ? "carregando" : ""}>
              {dados.map((a) => {
                const sit = SITUACAO_ALUNO[a.situacao] ?? SITUACAO_ALUNO.sem_acompanhamento;
                return (
                  <tr key={a.id}>
                    <td>{a.nome_social ? <>{a.nome_social} <small className="muted">({a.nome})</small></> : a.nome}</td>
                    <td>{a.matricula ?? "—"}</td>
                    <td>{a.curso ?? "—"}</td>
                    <td><Badge tom={sit.tom}>{sit.rotulo}</Badge></td>
                    <td>{fmtData(a.ultimo_atendimento)}</td>
                    <td>
                      <button type="button" className="btn-icone" onClick={() => navigate(`/alunos/${a.id}`)} aria-label={`Abrir prontuário de ${a.nome}`}>
                        <Icon nome="eye" tamanho={18} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!lista.carregando && !dados.length && !lista.erro && (
                <tr><td colSpan={6} className="vazio">Nenhum aluno encontrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Rodape pagina={pagina} total={total} limite={LIMITE} onChange={setPagina} item="alunos" />
      </section>
      </>}

      {modalAberto && (
        <CadastrarAlunoModal
          cursos={cursos}
          onClose={() => setModalAberto(false)}
          onCriado={() => {
            setModalAberto(false);
            setVersao((v) => v + 1);
          }}
        />
      )}
    </>
  );
}

export default Alunos;
import { Link, useNavigate, useParams } from "react-router-dom";
import { PageHeader, Card, Badge, Aviso } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import { buscarAlunoDetalhe } from "../../services/alunoService";
import { useAsync } from "../../lib/useAsync";
import { fmtData, fmtHora, fmtDataISO } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { STATUS_ATENDIMENTO, MODALIDADE, MOTIVO_ENCERRAMENTO } from "../../lib/rotulos";

function AlunoDetalhe() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { dados, erro, carregando } = useAsync(() => buscarAlunoDetalhe(id), id);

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
          <button type="button" className="btn btn-primario" onClick={() => navigate(`/atendimentos/novo?aluno=${aluno.id}`)}>
            <Icon nome="plus" tamanho={18} /> Novo atendimento
          </button>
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
    </>
  );
}

export default AlunoDetalhe;

import { Link } from "react-router-dom";
import { fmtData } from "../../lib/format";
import "./RetornosPendentes.css";

function RetornosPendentes({ dados, mostrarResponsavel = false }) {
  const lista = dados?.slice(0, 3) ?? [];
  return (
    <>
      {!lista.length ? (
        <p className="visao-geral-vazio retorno-vazio">Não há alunos aguardando agendamento.</p>
      ) : (
        <ul className="retornos-lista">
          {lista.map((item) => (
            <li className="retornos-item" key={item.acompanhamentoId}>
              <div className="retornos-dados">
                <strong>{item.nome}</strong>
                <span>Último atendimento: {fmtData(item.ultimoAtendimento)}</span>
              </div>
              <Link className="retornos-agendar" to={`/atendimentos/novo?tipo=agendar&aluno=${item.alunoId}`}>Agendar retorno</Link>
              {mostrarResponsavel && item.responsavel && <span className="retornos-responsavel">{item.responsavel}</span>}
            </li>
          ))}
        </ul>
      )}
      <Link className="retornos-ver-todos" to="/alunos">Ver todos</Link>
    </>
  );
}

export default RetornosPendentes;

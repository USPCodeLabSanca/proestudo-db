import { Link } from "react-router-dom";
import { fmtData } from "../../lib/format";
import "./RetornosPendentes.css";

const DIAS_DE_ALERTA = 14;
const diasDesde = (iso) => Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);

function RetornosPendentes({ dados, mostrarResponsavel = false }) {
  const lista = dados?.slice(0, 3) ?? [];
  const atrasados = (dados ?? []).filter((x) => diasDesde(x.ultimoAtendimento) >= DIAS_DE_ALERTA).length;
  return (
    <>
      {atrasados > 0 && (
        <p className="retornos-alerta" role="status">
          {atrasados === 1 ? "1 aluno aguarda" : `${atrasados} alunos aguardam`} agendamento há mais de {DIAS_DE_ALERTA} dias.
        </p>
      )}
      {!lista.length ? (
        <p className="visao-geral-vazio retorno-vazio">Não há alunos aguardando agendamento.</p>
      ) : (
        <ul className="retornos-lista">
          {lista.map((item) => (
            <li className="retornos-item" key={item.acompanhamentoId}>
              <div className="retornos-dados">
                <strong>{item.nome}</strong>
                <span>Último atendimento: {fmtData(item.ultimoAtendimento)}{diasDesde(item.ultimoAtendimento) >= DIAS_DE_ALERTA && <strong className="retornos-atraso"> · há {diasDesde(item.ultimoAtendimento)} dias</strong>}</span>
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
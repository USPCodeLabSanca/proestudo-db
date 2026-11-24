import "./TemasChart.css";

function TemasChart({ dados }) {
  if (!dados?.length) return <p className="visao-geral-vazio">Não há temas associados aos atendimentos realizados neste período.</p>;
  const maior = Math.max(...dados.map((tema) => tema.quantidade), 1);

  return (
    <ul className="temas-chart-lista">
      {dados.map((tema, indice) => (
        <li className="temas-chart-item" key={tema.id}>
          <span className="temas-chart-nome" title={tema.nome}>{tema.nome}</span>
          <span className="temas-chart-trilho" aria-hidden="true">
            <span className={`temas-chart-barra ${indice === 0 ? "mais-frequente" : ""}`} style={{ width: `${(tema.quantidade / maior) * 100}%` }} />
          </span>
          <strong className="temas-chart-quantidade">{tema.quantidade}</strong>
        </li>
      ))}
    </ul>
  );
}

export default TemasChart;


import "./EvolucaoChart.css";

function EvolucaoChart({ dados }) {
  if (!dados || dados.length === 0) {
    return <p>Não há dados disponíveis para o período.</p>;
  }

  const largura = 700;
  const altura = 280;

  const margem = {
    superior: 20,
    inferior: 40,
    esquerda: 45,
    direita: 20,
  };

  const areaLargura = largura - margem.esquerda - margem.direita;
  const areaAltura = altura - margem.superior - margem.inferior;

  const maiorValor = Math.max(
    1,
    ...dados.flatMap((item) => [item.realizados, item.agendados])
  );

  const limiteY = Math.ceil(maiorValor / 5) * 5 || 5;

  const calcularX = (indice) =>
    margem.esquerda +
    (indice / Math.max(dados.length - 1, 1)) * areaLargura;

  const calcularY = (valor) =>
    margem.superior + areaAltura - (valor / limiteY) * areaAltura;

  const criarLinha = (chave) =>
    dados
      .map((item, indice) => {
        const x = calcularX(indice);
        const y = calcularY(item[chave]);
        return `${indice === 0 ? "M" : "L"} ${x} ${y}`;
      })
      .join(" ");

  const criarArea = (chave) => {
    const linha = criarLinha(chave);
    const primeiroX = calcularX(0);
    const ultimoX = calcularX(dados.length - 1);
    const baseY = calcularY(0);

    return `${linha} L ${ultimoX} ${baseY} L ${primeiroX} ${baseY} Z`;
  };

  return (
    <div className="evolucao-chart">

      <svg
        viewBox={`0 0 ${largura} ${altura}`}
        className="evolucao-chart-svg"
        role="img"
        aria-label="Evolução mensal dos atendimentos realizados e agendados"
      >
        {[0, 1, 2, 3, 4].map((indice) => {
          const valor = (limiteY / 4) * indice;
          const y = calcularY(valor);

          return (
            <g key={indice}>
              <line
                x1={margem.esquerda}
                y1={y}
                x2={largura - margem.direita}
                y2={y}
                className="evolucao-chart-grade"
              />
              <text
                x={margem.esquerda - 12}
                y={y + 4}
                textAnchor="end"
                className="evolucao-chart-eixo"
              >
                {Math.round(valor)}
              </text>
            </g>
          );
        })}

        <path
          d={criarArea("realizados")}
          className="evolucao-chart-area"
        />

        <path
          d={criarArea("agendados")}
          className="evolucao-chart-area"
        />

        <path
          d={criarLinha("realizados")}
          className="evolucao-chart-linha realizados"
        />

        <path
          d={criarLinha("agendados")}
          className="evolucao-chart-linha agendados"
        />

        {dados.map((item, indice) => (
          <text
            key={indice}
            x={calcularX(indice)}
            y={altura - 12}
            textAnchor="middle"
            className="evolucao-chart-eixo"
          >
            {item.periodo}
          </text>
        ))}
      </svg>
    </div>
  );
}

export default EvolucaoChart;

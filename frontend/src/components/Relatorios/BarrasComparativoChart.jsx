import "./BarrasComparativoChart.css";

// Cores e fonte em hex/valores reais (não var(--*)): assim o SVG é idêntico na tela
// e quando exportado como PNG, onde o CSS da página não existe.
export const CORES_BARRAS = {
  principal: "#16734d",
  secundaria: "#55ad83",
  grade: "#edf2ef",
  eixo: "#5f706a",
  texto: "#1c2b27",
  fonte: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
};

const LARGURA = 700;
const ALTURA = 300;
const MARGEM = { superior: 28, inferior: 40, esquerda: 45, direita: 20 };

/**
 * Gráfico de barras verticais comparando poucos valores.
 * dados: [{ rotulo, valor, cor? }]. Desenha só (não busca nem calcula nada).
 */
function BarrasComparativoChart({ dados, ariaLabel, mensagemVazia, svgRef }) {
  const lista = dados ?? [];
  const areaLargura = LARGURA - MARGEM.esquerda - MARGEM.direita;
  const areaAltura = ALTURA - MARGEM.superior - MARGEM.inferior;
  const maior = Math.max(0, ...lista.map((item) => item.valor));
  const limiteY = Math.ceil(maior / 4) * 4 || 4;
  const vazio = maior === 0;

  const calcularY = (valor) => MARGEM.superior + areaAltura - (valor / limiteY) * areaAltura;
  const faixa = areaLargura / Math.max(lista.length, 1);
  const larguraBarra = Math.min(120, faixa * 0.5);

  return (
    <div className="barras-chart">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
        className="barras-chart-svg"
        role="img"
        aria-label={ariaLabel}
        fontFamily={CORES_BARRAS.fonte}
      >
        {[0, 1, 2, 3, 4].map((indice) => {
          const valor = (limiteY / 4) * indice;
          const y = calcularY(valor);
          return (
            <g key={indice}>
              <line x1={MARGEM.esquerda} y1={y} x2={LARGURA - MARGEM.direita} y2={y} stroke={CORES_BARRAS.grade} strokeWidth="1" />
              <text x={MARGEM.esquerda - 12} y={y + 4} textAnchor="end" fontSize="11" fill={CORES_BARRAS.eixo}>
                {valor}
              </text>
            </g>
          );
        })}

        {lista.map((item, indice) => {
          const centro = MARGEM.esquerda + faixa * indice + faixa / 2;
          const topo = calcularY(item.valor);
          return (
            <g key={item.rotulo}>
              <rect
                x={centro - larguraBarra / 2}
                y={topo}
                width={larguraBarra}
                height={calcularY(0) - topo}
                rx="6"
                fill={item.cor ?? CORES_BARRAS.principal}
              />
              <text x={centro} y={topo - 8} textAnchor="middle" fontSize="14" fontWeight="600" fill={CORES_BARRAS.texto}>
                {item.valor.toLocaleString("pt-BR")}
              </text>
              <text x={centro} y={ALTURA - 14} textAnchor="middle" fontSize="12" fill={CORES_BARRAS.eixo}>
                {item.rotulo}
              </text>
            </g>
          );
        })}
      </svg>
      {vazio && <p className="visao-geral-vazio">{mensagemVazia}</p>}
    </div>
  );
}

export default BarrasComparativoChart;

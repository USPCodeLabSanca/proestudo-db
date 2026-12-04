import { CORES_BARRAS } from "./coresRelatorio";
import "./BarrasComparativoChart.css";

// Proporções medidas nos gráficos do relatório 2025 (área total ~1,67:1, área do gráfico ~1,75:1).
const LARGURA = 820;
const ALTURA = 490;
const MARGEM = { superior: 65, inferior: 73, esquerda: 128, direita: 76 };
const FRACAO_BARRA = 0.63;
const PASSOS = [1, 2, 5, 10, 20, 25, 50];
const MAX_MARCAS = 6;

/** Escolhe um passo "redondo" (5 em 5, 10 em 10...) e o topo da escala, sempre a partir do 0. */
function escalaY(maior) {
  for (let magnitude = 1; ; magnitude *= 10) {
    const base = PASSOS.find((candidato) => candidato * magnitude >= 5 && Math.ceil(maior / (candidato * magnitude)) <= MAX_MARCAS);
    if (base) {
      const passo = base * magnitude;
      const marcas = Math.max(Math.ceil(maior / passo), 1);
      return { passo, topo: marcas * passo, marcas };
    }
  }
}

/**
 * Gráfico de barras verticais no padrão do relatório 2025.
 * dados: [{ rotulo, valor, cor? }]. Desenha só (não busca nem calcula nada).
 * legenda: texto opcional exibido em itálico abaixo do gráfico (fora do SVG, não vai pro PNG).
 */
function BarrasComparativoChart({ dados, ariaLabel, mensagemVazia, svgRef, legenda, tituloY = "Quantidade", tituloX = "Indicador" }) {
  const lista = dados ?? [];
  const areaLargura = LARGURA - MARGEM.esquerda - MARGEM.direita;
  const areaAltura = ALTURA - MARGEM.superior - MARGEM.inferior;
  const maior = Math.max(0, ...lista.map((item) => item.valor));
  const { passo, topo: limiteY, marcas } = escalaY(maior);
  const vazio = maior === 0;

  const calcularY = (valor) => MARGEM.superior + areaAltura - (valor / limiteY) * areaAltura;
  const faixa = areaLargura / Math.max(lista.length, 1);
  const larguraBarra = faixa * FRACAO_BARRA;
  const yBase = calcularY(0);
  const xFim = LARGURA - MARGEM.direita;

  return (
    <div className="barras-chart">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
        className="barras-chart-svg"
        role="img"
        aria-label={ariaLabel}
        fontFamily={CORES_BARRAS.fonte}
        fontSize="13"
        fill={CORES_BARRAS.texto}
      >
        <rect x="0" y="0" width={LARGURA} height={ALTURA} fill={CORES_BARRAS.fundo} />

        {Array.from({ length: marcas + 1 }, (_, indice) => {
          const valor = passo * indice;
          const y = calcularY(valor);
          return (
            <g key={indice}>
              {indice > 0 && <line x1={MARGEM.esquerda} y1={y} x2={xFim} y2={y} stroke={CORES_BARRAS.grade} strokeWidth="1" />}
              <text x={MARGEM.esquerda - 28} y={y + 4.5} textAnchor="end">{valor}</text>
            </g>
          );
        })}

        {lista.map((item, indice) => {
          const centro = MARGEM.esquerda + faixa * indice + faixa / 2;
          const topo = calcularY(item.valor);
          return (
            <g key={item.rotulo}>
              <rect x={centro - larguraBarra / 2} y={topo} width={larguraBarra} height={yBase - topo} fill={item.cor ?? CORES_BARRAS.principal} />
              <text x={centro} y={topo - 14} textAnchor="middle">{item.valor.toLocaleString("pt-BR")}</text>
              <text x={centro} y={yBase + 20} textAnchor="middle">{item.rotulo}</text>
            </g>
          );
        })}

        <line x1={MARGEM.esquerda} y1={yBase} x2={xFim} y2={yBase} stroke={CORES_BARRAS.eixo} strokeWidth="1.5" />

        <text
          transform={`translate(45 ${MARGEM.superior + areaAltura / 2}) rotate(-90)`}
          textAnchor="middle"
        >
          {tituloY}
        </text>
        <text x={MARGEM.esquerda + areaLargura / 2} y={yBase + 56} textAnchor="middle">{tituloX}</text>
      </svg>
      {legenda && <p className="barras-chart-legenda">{legenda}</p>}
      {vazio && <p className="visao-geral-vazio">{mensagemVazia}</p>}
    </div>
  );
}

export default BarrasComparativoChart;

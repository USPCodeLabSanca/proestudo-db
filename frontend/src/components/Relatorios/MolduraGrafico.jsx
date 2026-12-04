import { CORES_BARRAS } from "./coresRelatorio";
import { ALTURA_LINHA, MARGEM, criarCalcularY } from "./layoutGrafico";
import "./GraficoRelatorio.css";

/**
 * Tudo que é comum aos gráficos de barras do relatório (padrão 2025): fundo branco, grade
 * horizontal cinza com os números do eixo Y, linha do zero preta e títulos dos eixos.
 * As barras entram como children, desenhadas antes da linha do zero.
 * legenda: texto opcional exibido em itálico abaixo do gráfico (fora do SVG, não vai pro PNG).
 */
function MolduraGrafico({ layout, escala, svgRef, ariaLabel, tituloX, tituloY, legenda, vazio, mensagemVazia, children }) {
  const { largura, altura, largo, margem, areaLargura, areaAltura } = layout;
  const calcularY = criarCalcularY(layout, escala);
  const yBase = calcularY(0);
  const xFim = largura - margem.direita;

  const svg = (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${largura} ${altura}`}
      className="barras-chart-svg"
      role="img"
      aria-label={ariaLabel}
      fontFamily={CORES_BARRAS.fonte}
      fontSize="13"
      fill={CORES_BARRAS.texto}
      style={largo ? { width: largura } : undefined}
    >
      <rect x="0" y="0" width={largura} height={altura} fill={CORES_BARRAS.fundo} />

      {Array.from({ length: escala.marcas + 1 }, (_, indice) => {
        const valor = escala.passo * indice;
        const y = calcularY(valor);
        return (
          <g key={indice}>
            {indice > 0 && <line x1={margem.esquerda} y1={y} x2={xFim} y2={y} stroke={CORES_BARRAS.grade} strokeWidth="1" />}
            <text x={margem.esquerda - 28} y={y + 4.5} textAnchor="end">{valor}</text>
          </g>
        );
      })}

      {children}

      <line x1={margem.esquerda} y1={yBase} x2={xFim} y2={yBase} stroke={CORES_BARRAS.eixo} strokeWidth="1.5" />

      <text
        transform={`translate(${45 + margem.esquerda - MARGEM.esquerda} ${margem.superior + areaAltura / 2}) rotate(-90)`}
        textAnchor="middle"
      >
        {tituloY}
      </text>
      <text x={margem.esquerda + areaLargura / 2} y={yBase + 56 + layout.rotulos.extraInferior} textAnchor="middle">{tituloX}</text>
    </svg>
  );

  return (
    <div className="barras-chart">
      {largo ? <div className="barras-chart-rolagem">{svg}</div> : svg}
      {legenda && <p className="barras-chart-legenda">{legenda}</p>}
      {vazio && <p className="visao-geral-vazio">{mensagemVazia}</p>}
    </div>
  );
}

/** Rótulo de uma categoria no eixo X, no modo escolhido pelo layout (linhas ou inclinado). */
export function RotuloEixoX({ layout, indice, centro, yBase }) {
  const { modo, linhas } = layout.rotulos;
  const partes = linhas[indice];
  if (modo === "inclinado") {
    return <text transform={`translate(${centro + 4} ${yBase + 14}) rotate(-45)`} textAnchor="end">{partes[0]}</text>;
  }
  if (partes.length === 1) return <text x={centro} y={yBase + 20} textAnchor="middle">{partes[0]}</text>;
  return (
    <text x={centro} y={yBase + 20} textAnchor="middle">
      {partes.map((parte, linha) => <tspan key={linha} x={centro} dy={linha === 0 ? 0 : ALTURA_LINHA}>{parte}</tspan>)}
    </text>
  );
}

export default MolduraGrafico;

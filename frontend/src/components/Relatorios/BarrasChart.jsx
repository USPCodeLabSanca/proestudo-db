import { CORES_BARRAS } from "./coresRelatorio";
import { FRACAO_BARRA, calcularLayout, criarCalcularY, escalaY } from "./layoutGrafico";
import MolduraGrafico, { RotuloEixoX } from "./MolduraGrafico";

// Barra mais estreita que ainda deixa o valor legível em cima dela.
const LARGURA_MINIMA_BARRA = 22;

/**
 * Gráfico de barras verticais no padrão do relatório 2025.
 * dados: [{ rotulo, valor, cor?, chave? }]. Desenha só (não busca nem calcula nada).
 * legenda: texto opcional exibido em itálico abaixo do gráfico (fora do SVG, não vai pro PNG).
 */
function BarrasChart({ dados, ariaLabel, mensagemVazia, svgRef, legenda, tituloY = "Quantidade", tituloX = "Indicador" }) {
  const lista = dados ?? [];
  const maior = Math.max(0, ...lista.map((item) => item.valor));
  const escala = escalaY(maior);
  const vazio = maior === 0;

  const layout = calcularLayout({ rotulos: lista.map((item) => item.rotulo), larguraMinimaFaixa: LARGURA_MINIMA_BARRA / FRACAO_BARRA });
  const calcularY = criarCalcularY(layout, escala);
  const { faixa, margem } = layout;
  const larguraBarra = faixa * FRACAO_BARRA;
  const yBase = calcularY(0);

  return (
    <MolduraGrafico
      layout={layout}
      escala={escala}
      svgRef={svgRef}
      ariaLabel={ariaLabel}
      tituloX={tituloX}
      tituloY={tituloY}
      legenda={legenda}
      vazio={vazio}
      mensagemVazia={mensagemVazia}
    >
      {lista.map((item, indice) => {
        const centro = margem.esquerda + faixa * indice + faixa / 2;
        const topo = calcularY(item.valor);
        return (
          <g key={item.chave ?? item.rotulo}>
            <rect x={centro - larguraBarra / 2} y={topo} width={larguraBarra} height={yBase - topo} fill={item.cor ?? CORES_BARRAS.principal} />
            <text x={centro} y={topo - 14} textAnchor="middle">{item.valor.toLocaleString("pt-BR")}</text>
            <RotuloEixoX layout={layout} indice={indice} centro={centro} yBase={yBase} />
          </g>
        );
      })}
    </MolduraGrafico>
  );
}

export default BarrasChart;

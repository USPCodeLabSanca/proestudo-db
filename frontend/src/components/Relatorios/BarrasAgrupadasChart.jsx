import { CORES_SERIES } from "./coresRelatorio";
import { FRACAO_BARRA, calcularLayout, criarCalcularY, escalaY, medirTexto } from "./layoutGrafico";
import MolduraGrafico, { RotuloEixoX } from "./MolduraGrafico";

const LARGURA_MINIMA_BARRA = 18;
const TONS = [CORES_SERIES.preto, CORES_SERIES.cinza, CORES_SERIES.cinzaClaro];
const QUADRADO = 12;
const ESPACO_TEXTO = 6;
const ESPACO_ITENS = 24;
const Y_CHAVE = 18;

/**
 * Barras agrupadas no padrão do relatório 2025: um grupo por categoria, uma barra por série,
 * valor acima de cada barra. A chave das séries (quadrado + nome, em preto e cinzas) fica
 * dentro do SVG, no alto, e vai junto no PNG.
 * categorias: ["rótulo", ...]; series: [{ nome, valores: [número por categoria], cor? }].
 */
function BarrasAgrupadasChart({ categorias, series, ariaLabel, mensagemVazia, svgRef, legenda, tituloY = "Quantidade", tituloX = "Categoria" }) {
  const listaCategorias = categorias ?? [];
  const listaSeries = (series ?? []).map((serie, indice) => ({ ...serie, cor: serie.cor ?? TONS[indice % TONS.length] }));
  const quantidadeSeries = Math.max(listaSeries.length, 1);
  const maior = Math.max(0, ...listaSeries.flatMap((serie) => serie.valores));
  const escala = escalaY(maior);
  const vazio = maior === 0;

  const layout = calcularLayout({ rotulos: listaCategorias, larguraMinimaFaixa: (quantidadeSeries * LARGURA_MINIMA_BARRA) / FRACAO_BARRA });
  const calcularY = criarCalcularY(layout, escala);
  const { faixa, margem, areaLargura } = layout;
  const larguraBarra = (faixa * FRACAO_BARRA) / quantidadeSeries;
  const yBase = calcularY(0);

  // Chave no alto, centralizada se o gráfico cabe em 820; nos gráficos largos (com rolagem),
  // alinhada ao início da área do gráfico para aparecer sem rolar.
  const largurasChave = listaSeries.map((serie) => QUADRADO + ESPACO_TEXTO + medirTexto(serie.nome));
  const larguraChave = largurasChave.reduce((soma, largura) => soma + largura, 0) + ESPACO_ITENS * Math.max(largurasChave.length - 1, 0);
  const inicioChave = layout.largo ? margem.esquerda : margem.esquerda + areaLargura / 2 - larguraChave / 2;
  const itensChave = listaSeries.map((serie, indice) => ({
    ...serie,
    x: inicioChave + largurasChave.slice(0, indice).reduce((soma, largura) => soma + largura + ESPACO_ITENS, 0),
  }));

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
      {listaCategorias.map((categoria, indice) => {
        const centro = margem.esquerda + faixa * indice + faixa / 2;
        const inicioGrupo = centro - (larguraBarra * quantidadeSeries) / 2;
        return (
          <g key={`${indice}-${categoria}`}>
            {listaSeries.map((serie, posicao) => {
              const valor = serie.valores[indice] ?? 0;
              const topo = calcularY(valor);
              const x = inicioGrupo + larguraBarra * posicao;
              return (
                <g key={serie.nome}>
                  <rect x={x} y={topo} width={larguraBarra} height={yBase - topo} fill={serie.cor} />
                  <text x={x + larguraBarra / 2} y={topo - 14} textAnchor="middle">{valor.toLocaleString("pt-BR")}</text>
                </g>
              );
            })}
            <RotuloEixoX layout={layout} indice={indice} centro={centro} yBase={yBase} />
          </g>
        );
      })}

      {itensChave.map((item) => (
        <g key={`chave-${item.nome}`}>
          <rect x={item.x} y={Y_CHAVE - QUADRADO / 2} width={QUADRADO} height={QUADRADO} fill={item.cor} />
          <text x={item.x + QUADRADO + ESPACO_TEXTO} y={Y_CHAVE + 4.5}>{item.nome}</text>
        </g>
      ))}
    </MolduraGrafico>
  );
}

export default BarrasAgrupadasChart;

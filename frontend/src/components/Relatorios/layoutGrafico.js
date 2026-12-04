import { CORES_BARRAS } from "./coresRelatorio";

// Proporções medidas nos gráficos do relatório 2025 (área total ~1,67:1, área do gráfico ~1,75:1).
export const LARGURA = 820;
export const ALTURA = 490;
export const MARGEM = { superior: 65, inferior: 73, esquerda: 128, direita: 76 };
export const FRACAO_BARRA = 0.63;
const PASSOS = [1, 2, 5, 10, 20, 25, 50];
const MAX_MARCAS = 6;

const TAMANHO_FONTE = 13;
export const ALTURA_LINHA = 15;
const MAX_LINHAS = 3;
const FOLGA_ROTULO = 6;
const SENO_45 = Math.SQRT1_2;

/** Escolhe um passo "redondo" (5 em 5, 10 em 10...) e o topo da escala, sempre a partir do 0. */
export function escalaY(maior) {
  for (let magnitude = 1; ; magnitude *= 10) {
    const base = PASSOS.find((candidato) => candidato * magnitude >= 5 && Math.ceil(maior / (candidato * magnitude)) <= MAX_MARCAS);
    if (base) {
      const passo = base * magnitude;
      const marcas = Math.max(Math.ceil(maior / passo), 1);
      return { passo, topo: marcas * passo, marcas };
    }
  }
}

let contexto = null;

/** Largura do texto em Arial 13px. Fora do navegador, uma estimativa. */
export function medirTexto(texto) {
  if (!contexto && typeof document !== "undefined") contexto = document.createElement("canvas").getContext("2d");
  if (contexto) {
    contexto.font = `${TAMANHO_FONTE}px ${CORES_BARRAS.fonte}`;
    return contexto.measureText(texto).width;
  }
  return String(texto).length * TAMANHO_FONTE * 0.56;
}

/** Quebra o texto por palavra, sem passar de larguraMax por linha (palavra maior que isso fica sozinha). */
function quebrar(texto, larguraMax) {
  if (medirTexto(texto) <= larguraMax) return [texto];
  const linhas = [];
  for (const palavra of String(texto).split(/\s+/).filter(Boolean)) {
    const ultima = linhas.length ? linhas[linhas.length - 1] : null;
    if (ultima !== null && medirTexto(`${ultima} ${palavra}`) <= larguraMax) linhas[linhas.length - 1] = `${ultima} ${palavra}`;
    else linhas.push(palavra);
  }
  return linhas.length ? linhas : [texto];
}

/**
 * Decide como escrever os rótulos do eixo X:
 *   • "linhas": cada rótulo em até 3 linhas, centralizado embaixo da barra;
 *   • "inclinado": quando alguma palavra não cabe na faixa, todos os rótulos ficam a 45°.
 */
function planejarRotulos(rotulos, faixa, esquerda) {
  const larguraMax = faixa - FOLGA_ROTULO;
  const quebrados = rotulos.map((rotulo) => quebrar(rotulo, larguraMax));
  const cabem = quebrados.every((linhas) => linhas.length <= MAX_LINHAS && linhas.every((linha) => medirTexto(linha) <= larguraMax));
  if (cabem) {
    const maxLinhas = Math.max(1, ...quebrados.map((linhas) => linhas.length));
    return { modo: "linhas", linhas: quebrados, extraInferior: (maxLinhas - 1) * ALTURA_LINHA, extraEsquerda: 0 };
  }

  const larguras = rotulos.map((rotulo) => medirTexto(rotulo));
  const extraInferior = Math.max(0, Math.ceil(Math.max(...larguras) * SENO_45));
  // O texto inclinado desce para a esquerda: se o primeiro rótulo sair do SVG, a margem esquerda cresce.
  const extraEsquerda = Math.max(0, ...larguras.map((largura, indice) => {
    const pontaEsquerda = esquerda + faixa * indice + faixa / 2 + 4 - largura * SENO_45 - 7;
    return Math.ceil(8 - pontaEsquerda);
  }));
  return { modo: "inclinado", linhas: rotulos.map((rotulo) => [rotulo]), extraInferior, extraEsquerda };
}

/**
 * Medidas do gráfico. Com poucos rótulos curtos dá exatamente o layout de 820 × 490.
 * Com muitas barras a faixa não fica menor que larguraMinimaFaixa (o valor acima da barra
 * precisa caber): nesse caso o SVG fica mais largo que 820.
 */
export function calcularLayout({ rotulos, larguraMinimaFaixa }) {
  const quantidade = Math.max(rotulos.length, 1);
  const areaBase = LARGURA - MARGEM.esquerda - MARGEM.direita;
  const cabe = areaBase / quantidade >= larguraMinimaFaixa;
  const areaLargura = cabe ? areaBase : larguraMinimaFaixa * quantidade;
  const faixa = areaLargura / quantidade;
  const planoRotulos = planejarRotulos(rotulos, faixa, MARGEM.esquerda);

  const margem = { ...MARGEM, esquerda: MARGEM.esquerda + planoRotulos.extraEsquerda };
  const areaAltura = ALTURA - MARGEM.superior - MARGEM.inferior;
  const largura = margem.esquerda + areaLargura + margem.direita;
  return {
    largura,
    altura: ALTURA + planoRotulos.extraInferior,
    largo: largura > LARGURA,
    margem,
    faixa,
    areaLargura,
    areaAltura,
    rotulos: planoRotulos,
  };
}

/** Converte um valor na coordenada y do SVG. */
export function criarCalcularY(layout, escala) {
  return (valor) => layout.margem.superior + layout.areaAltura - (valor / escala.topo) * layout.areaAltura;
}

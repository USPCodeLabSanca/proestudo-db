const ESCALA = 2;
const FUNDO = "#ffffff";
const COR_TITULO = "#1c2b27";
const FONTE = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const ALTURA_TITULO = 48;

/**
 * Baixa um <svg> como PNG, com fundo branco e título.
 * O SVG precisa trazer cores reais (hex) em atributos: var(--*) e CSS da página
 * não existem dentro de um SVG isolado.
 */
export function baixarSvgComoPng(svg, { titulo, nomeArquivo }) {
  return new Promise((resolve, reject) => {
    const [, , largura, altura] = svg.getAttribute("viewBox").split(/\s+/).map(Number);
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", largura);
    clone.setAttribute("height", altura);

    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" }));
    const imagem = new Image();
    imagem.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = largura * ESCALA;
      canvas.height = (altura + ALTURA_TITULO) * ESCALA;
      const ctx = canvas.getContext("2d");
      ctx.scale(ESCALA, ESCALA);
      ctx.fillStyle = FUNDO;
      ctx.fillRect(0, 0, largura, altura + ALTURA_TITULO);
      ctx.fillStyle = COR_TITULO;
      ctx.font = `600 18px ${FONTE}`;
      ctx.fillText(titulo, 20, 30);
      ctx.drawImage(imagem, 0, ALTURA_TITULO, largura, altura);
      URL.revokeObjectURL(url);
      canvas.toBlob((png) => {
        if (!png) return reject(new Error("Falha ao gerar o PNG."));
        const link = document.createElement("a");
        link.href = URL.createObjectURL(png);
        link.download = nomeArquivo;
        link.click();
        URL.revokeObjectURL(link.href);
        resolve();
      }, "image/png");
    };
    imagem.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Falha ao renderizar o gráfico.")); };
    imagem.src = url;
  });
}

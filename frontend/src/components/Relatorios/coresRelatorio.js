// Cores e fonte em valores reais (hex), não var(--*): assim o SVG fica idêntico na tela
// e quando exportado como PNG, onde o CSS da página não existe.
// Padrão visual do relatório 2025 do ProEstudo: barras pretas, grade cinza clara.
export const CORES_BARRAS = {
  principal: "#000000",
  secundaria: "#000000",
  grade: "#cccccc",
  eixo: "#000000",
  texto: "#000000",
  fundo: "#ffffff",
  fonte: "Arial, Helvetica, sans-serif",
};

// Tons das séries nos gráficos de barras agrupadas (preto e cinzas, como no relatório).
export const CORES_SERIES = {
  preto: "#000000",
  cinza: "#7f7f7f",
  cinzaClaro: "#bfbfbf",
};

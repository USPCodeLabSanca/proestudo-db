import BarrasChart from "./BarrasChart";
import BarrasAgrupadasChart from "./BarrasAgrupadasChart";

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function formatarPeriodo(iso, granularidade, variosAnos) {
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  if (granularidade === "semana") return `${dia}/${mes}`;
  const nome = MESES[Number(mes) - 1] ?? iso;
  return variosAnos ? `${nome}/${ano.slice(2)}` : nome;
}

/**
 * Barras por período (mês ou semana) no padrão do relatório 2025.
 * periodos: datas ISO (YYYY-MM-DD) do início de cada mês ou semana (semana começa na segunda).
 * Uma série: valores [número por período]. Várias séries: series [{ nome, valores, cor? }].
 * Rótulos: "Jan", "Fev"... (com "/aa" se os meses forem de anos diferentes) ou "dd/mm" da segunda-feira.
 */
function BarrasPeriodoChart({ granularidade = "mes", periodos, valores, series, tituloX, ...resto }) {
  const lista = periodos ?? [];
  const variosAnos = new Set(lista.map((periodo) => periodo.slice(0, 4))).size > 1;
  const rotulos = lista.map((periodo) => formatarPeriodo(periodo, granularidade, variosAnos));
  const titulo = tituloX ?? (granularidade === "semana" ? "Semana (início)" : "Mês");

  if (series) return <BarrasAgrupadasChart categorias={rotulos} series={series} tituloX={titulo} {...resto} />;
  const dados = lista.map((periodo, indice) => ({ chave: periodo, rotulo: rotulos[indice], valor: valores?.[indice] ?? 0 }));
  return <BarrasChart dados={dados} tituloX={titulo} {...resto} />;
}

export default BarrasPeriodoChart;


import "./StatusChart.css";

const categorias = [
  { chave: "realizados", rotulo: "Realizados", cor: "#16A36A" },
  { chave: "agendados", rotulo: "Agendados", cor: "#3987D6" },
  { chave: "faltas", rotulo: "Faltas", cor: "#E4A63B" },
];

function StatusChart({ dados }) {
  const total = categorias.reduce(
    (soma, categoria) => soma + (dados?.[categoria.chave] ?? 0),
    0
  );

  const raio = 42;
  const circunferencia = 2 * Math.PI * raio;

  const fatias = categorias.reduce(
    (resultado, categoria) => {
      const valor = dados?.[categoria.chave] ?? 0;
      const proporcao = total > 0 ? valor / total : 0;
      const comprimento = proporcao * circunferencia;

      resultado.fatias.push({
        ...categoria,
        valor,
        comprimento,
        deslocamento: resultado.acumulado,
      });

      return {
        fatias: resultado.fatias,
        acumulado: resultado.acumulado + comprimento,
      };
    },
    { fatias: [], acumulado: 0 }
  ).fatias;

  return (
    <div className="status-chart">
      <div className="status-chart-grafico">
        <svg viewBox="0 0 120 120">
          <circle
            className="status-chart-fundo"
            cx="60"
            cy="60"
            r={raio}
          />

          {total > 0 &&
            fatias.map((fatia) =>
              fatia.valor > 0 ? (
                <circle
                  key={fatia.chave}
                  cx="60"
                  cy="60"
                  r={raio}
                  fill="none"
                  stroke={fatia.cor}
                  strokeWidth="14"
                  strokeDasharray={`${fatia.comprimento} ${circunferencia}`}
                  strokeDashoffset={-fatia.deslocamento}
                  transform="rotate(-90 60 60)"
                />
              ) : null
            )}
        </svg>

        <div className="status-chart-centro">
          <strong>{total.toLocaleString("pt-BR")}</strong>
          <span>Atendimentos</span>
        </div>
      </div>

      <div className="status-chart-legenda">
        {fatias.map((fatia) => (
          <div className="status-chart-item" key={fatia.chave}>
            <span
              className="status-chart-cor"
              style={{ backgroundColor: fatia.cor }}
            />

            <span className="status-chart-rotulo">
              {fatia.rotulo}
            </span>

            <strong>{fatia.valor}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export default StatusChart;

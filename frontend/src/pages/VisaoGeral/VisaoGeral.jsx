
import { useState } from "react";
import { PageHeader, StatCard } from "../../components/ui/Ui";
import EvolucaoChart from "../../components/VisaoGeral/EvolucaoChart";
import StatusChart from "../../components/VisaoGeral/StatusChart";
import { useAsync } from "../../lib/useAsync";
import { listarAtendentes } from "../../services/membroService";
import { useAuth } from "../../contexts/useAuth";
import {
  resumoVisaoGeral,
  resumoStatusAtendimentos,
  resumoEvolucaoAtendimentos,
} from "../../services/atendimentoService";
import "./VisaoGeral.css";

function VisaoGeral() {
  const { perfil } = useAuth();

  const podeFiltrar =
    perfil?.papel === "administrador" ||
    perfil?.papel === "supervisor";

  const [atendenteSelecionado, setAtendenteSelecionado] = useState("todos");

  const { dados, erro, carregando } = useAsync(
    resumoVisaoGeral,
    "visao-geral"
  );

  const {
    dados: dadosStatus,
    erro: erroStatus,
    carregando: carregandoStatus,
  } = useAsync(resumoStatusAtendimentos, "status-atendimentos");

  const {
    dados: atendentes,
    erro: erroAtendentes,
    carregando: carregandoAtendentes,
  } = useAsync(listarAtendentes, "lista-atendentes");

  const {
    dados: dadosEvolucao,
    erro: erroEvolucao,
    carregando: carregandoEvolucao,
  } = useAsync(resumoEvolucaoAtendimentos, "evolucao-atendimentos");

  return (
    <div className="visao-geral">
      <PageHeader
        caminho={["Visão geral"]}
        titulo="Visão geral"
        subtitulo="Acompanhe os indicadores e atividades do Pró-Estudo."
        acao={
          podeFiltrar && (
            <div className="visao-geral-filtro">
              <label htmlFor="filtro-atendente">
                Visualizar atendente
              </label>

              <select
                id="filtro-atendente"
                value={atendenteSelecionado}
                onChange={(e) => setAtendenteSelecionado(e.target.value)}
                disabled={carregandoAtendentes}
              >
                <option value="todos">Todos os atendentes</option>

                {atendentes?.map((atendente) => (
                  <option key={atendente.id} value={atendente.id}>
                    {atendente.nome}
                  </option>
                ))}
              </select>

              {carregandoAtendentes && <p>Carregando atendentes...</p>}

              {erroAtendentes && (
                <p>Não foi possível carregar a lista de atendentes.</p>
              )}
            </div>
          )
        }
      />

      <section className="visao-geral-conteudo">
        {carregando && <p>Carregando indicadores...</p>}

        {erro && <p>Não foi possível carregar os indicadores.</p>}

        {dados && (
          <div className="visao-geral-indicadores">
            <StatCard
              icone="check-circle"
              rotulo="Atendimentos realizados"
              valor={dados.realizados}
            />

            <StatCard
              icone="calendar"
              rotulo="Atendimentos agendados"
              valor={dados.agendados}
              tom="azul"
            />

            <StatCard
              icone="clock"
              rotulo="Solicitações aguardando"
              valor={dados.solicitacoes}
              tom="amarelo"
            />

            <StatCard
              icone="users"
              rotulo="Casos ativos"
              valor={dados.acompanhamentosAtivos}
              tom="roxo"
            />

            <StatCard
              icone="rotate-ccw"
              rotulo="Retornos pendentes"
              valor={dados.retornosPendentes}
              tom="laranja"
            />
          </div>
        )}

        <div className="visao-geral-graficos">
          <div className="visao-geral-grafico">
            <div className="visao-geral-grafico-cabecalho">
            <h2>Evolução dos atendimentos</h2>

            <div className="evolucao-chart-legenda">
                <span>
                <i className="legenda-realizados" />
                Realizados
                </span>

                <span>
                <i className="legenda-agendados" />
                Agendados
                </span>
            </div>
            </div>

            {carregandoEvolucao && <p>Carregando evolução...</p>}

            {erroEvolucao && (
              <p>Não foi possível carregar a evolução dos atendimentos.</p>
            )}

            {dadosEvolucao && (
              <EvolucaoChart dados={dadosEvolucao} />
            )}
          </div>

          <div className="visao-geral-grafico">
            <h2>Atendimentos por status</h2>

            {carregandoStatus && <p>Carregando gráfico...</p>}

            {erroStatus && (
              <p>Não foi possível carregar o gráfico.</p>
            )}

            {dadosStatus && (
              <StatusChart dados={dadosStatus} />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export default VisaoGeral;

import { useState } from "react";
import { PageHeader, StatCard } from "../../components/ui/Ui";
import EvolucaoChart from "../../components/VisaoGeral/EvolucaoChart";
import StatusChart from "../../components/VisaoGeral/StatusChart";
import TemasChart from "../../components/VisaoGeral/TemasChart";
import RetornosPendentes from "../../components/VisaoGeral/RetornosPendentes";
import { useAsync } from "../../lib/useAsync";
import { listarAtendentes } from "../../services/membroService";
import { resolverPeriodo, resumoIndicadores, resumoStatusAtendimentos, resumoEvolucaoAtendimentos, temasMaisFrequentes, listarRetornosPendentes } from "../../services/visaoGeralService";
import { useAuth } from "../../contexts/useAuth";
import "./VisaoGeral.css";

function VisaoGeral() {
  const { user, perfil } = useAuth();
  const podeFiltrar = perfil?.papel === "administrador" || perfil?.papel === "supervisor";
  const [atendenteSelecionado, setAtendenteSelecionado] = useState("todos");
  const atendenteFiltroEfetivo = perfil?.papel === "atendente" ? perfil.id : atendenteSelecionado;
  const [filtroPeriodo, setFiltroPeriodo] = useState({ tipo: "ultimos-7-dias", dataInicio: "", dataFim: "" });
  const atualizarPeriodo = (campo, valor) => setFiltroPeriodo((atual) => ({ ...atual, [campo]: valor }));
  const periodo = resolverPeriodo(filtroPeriodo);
  const identidadeKey = JSON.stringify([user?.id ?? null, perfil?.id ?? null, perfil?.papel ?? null]);
  const filtrosKey = JSON.stringify([identidadeKey, filtroPeriodo, atendenteFiltroEfetivo]);
  const range = periodo.range;
  const indicadores = useAsync(() => range ? resumoIndicadores(range, atendenteFiltroEfetivo, atendenteFiltroEfetivo) : Promise.resolve(null), `indicadores-${filtrosKey}`);
  const status = useAsync(() => range ? resumoStatusAtendimentos(range, atendenteFiltroEfetivo) : Promise.resolve(null), `status-${filtrosKey}`);
  const evolucao = useAsync(() => range ? resumoEvolucaoAtendimentos(range, atendenteFiltroEfetivo) : Promise.resolve(null), `evolucao-${filtrosKey}`);
  const temas = useAsync(() => range ? temasMaisFrequentes(range, atendenteFiltroEfetivo) : Promise.resolve(null), `temas-${filtrosKey}`);
  const retornos = useAsync(() => listarRetornosPendentes(atendenteFiltroEfetivo), `retornos-${identidadeKey}-${atendenteFiltroEfetivo}`);
  const atendentes = useAsync(listarAtendentes, "lista-atendentes");

  return (
    <div className="visao-geral">
      <PageHeader
        caminho={["Visão geral"]}
        titulo="Visão geral"
        subtitulo="Acompanhe os indicadores e atividades do Pró-Estudo."
        acao={
          <div className="visao-geral-acoes">
            <div className="visao-geral-filtro">
              <label htmlFor="filtro-periodo">Período</label>
              <select id="filtro-periodo" value={filtroPeriodo.tipo} onChange={(e) => atualizarPeriodo("tipo", e.target.value)}>
                <option value="ultimos-7-dias">Últimos 7 dias</option>
                <option value="ultimo-mes">Último mês</option>
                <option value="ultimo-semestre">Último semestre</option>
                <option value="ultimo-ano">Último ano</option>
                <option value="todos-os-tempos">Todos os tempos</option>
                <option value="personalizado">Personalizado</option>
              </select>
              {filtroPeriodo.tipo === "personalizado" && (
                <div className="visao-geral-datas">
                  <label><span>De</span><input type="date" aria-label="Data inicial do período" value={filtroPeriodo.dataInicio} onChange={(e) => atualizarPeriodo("dataInicio", e.target.value)} /></label>
                  <label><span>Até</span><input type="date" aria-label="Data final do período" value={filtroPeriodo.dataFim} onChange={(e) => atualizarPeriodo("dataFim", e.target.value)} /></label>
                </div>
              )}
            </div>
            {podeFiltrar && (
              <div className="visao-geral-filtro visao-geral-filtro-atendente">
                <label htmlFor="filtro-atendente">Visualizar atendente</label>
                <select id="filtro-atendente" value={atendenteSelecionado} onChange={(e) => setAtendenteSelecionado(e.target.value)} disabled={atendentes.carregando}>
                  <option value="todos">Todos os atendentes</option>
                  {atendentes.dados?.map((atendente) => <option key={atendente.id} value={atendente.id}>{atendente.nome}</option>)}
                </select>
                {atendentes.carregando && <p>Carregando atendentes...</p>}
                {atendentes.erro && <p>Não foi possível carregar a lista de atendentes.</p>}
              </div>
            )}
          </div>
        }
      />

      <section className="visao-geral-conteudo">
        {periodo.erro && <p className="visao-geral-aviso" role="alert">{periodo.erro}</p>}
        <div className="visao-geral-indicadores">
          {indicadores.carregando ? <p className="visao-geral-status">Carregando indicadores...</p> : indicadores.erro ? <p className="visao-geral-status erro" role="alert">Não foi possível carregar os indicadores.</p> : indicadores.dados && <>
            <StatCard icone="checkCircle" rotulo="Atendimentos realizados" valor={indicadores.dados.realizados} />
            <StatCard icone="calendar" rotulo="Atendimentos agendados" valor={indicadores.dados.agendados} tom="azul" />
            <StatCard icone="clock" rotulo="Solicitações aguardando" valor={indicadores.dados.solicitacoes} tom="amarelo" />
            <StatCard icone="users" rotulo="Casos ativos" valor={indicadores.dados.acompanhamentosAtivos} tom="roxo" />
            <StatCard icone="rotateCcw" rotulo="Retornos pendentes" valor={indicadores.dados.retornosPendentes} tom="laranja" />
          </>}
        </div>

        <div className="visao-geral-graficos">
          <div className="visao-geral-grafico">
            <div className="visao-geral-grafico-cabecalho">
              <h2>Evolução dos atendimentos</h2>
              <div className="evolucao-chart-legenda">
                <span><i className="legenda-realizados" />Realizados</span>
                <span><i className="legenda-agendados" />Agendados</span>
              </div>
            </div>
            {evolucao.carregando ? <p>Carregando evolução...</p> : evolucao.erro ? <p role="alert">Não foi possível carregar a evolução dos atendimentos.</p> : evolucao.dados && <EvolucaoChart dados={evolucao.dados} />}
          </div>
          <div className="visao-geral-grafico">
            <h2>Atendimentos por status</h2>
            {status.carregando ? <p>Carregando gráfico...</p> : status.erro ? <p role="alert">Não foi possível carregar o gráfico.</p> : status.dados && <StatusChart dados={status.dados} />}
          </div>
        </div>

        <div className="visao-geral-secoes">
          <section className="visao-geral-grafico">
            <h2>Temas mais frequentes</h2>
            {temas.carregando ? <p>Carregando temas...</p> : temas.erro ? <p role="alert">Não foi possível carregar os temas.</p> : temas.dados && <TemasChart dados={temas.dados} />}
          </section>
          <section className="visao-geral-grafico">
            <h2>Alunos com retorno pendente</h2>
            {retornos.carregando ? <p>Carregando retornos pendentes...</p> : retornos.erro ? <p role="alert">Não foi possível carregar os retornos pendentes.</p> : <RetornosPendentes dados={retornos.dados} mostrarResponsavel={podeFiltrar} />}
          </section>
        </div>
      </section>
    </div>
  );
}

export default VisaoGeral;

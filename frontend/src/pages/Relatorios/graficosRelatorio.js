import { CORES_BARRAS } from "../../components/Relatorios/coresRelatorio";
import {
  estudantesAtendidosEAtendimentos,
  atendimentosPorMes,
  atendimentosPorStatus,
} from "../../services/relatorioService";

/**
 * Gráficos da tela de Relatórios, com a numeração da lista do relatório anual do ProEstudo
 * (é o N da legenda "Figura N.").
 *
 * Cada item:
 *   carregar(poloId, range) → Promise com os números agregados (relatorioService);
 *   montar(dados, contexto) → { tipo, props }: tipo "barras" | "agrupadas" | "periodo" escolhe o
 *     componente em components/Relatorios; contexto = { nomePolo, rotuloPeriodo, estagiarioId, nomeEstagiario };
 *   estagiarios(dados) (opcional) → [{ id, nome }]: liga o filtro "Estagiário" da tela.
 */
export const GRAFICOS = [
  {
    numero: 1,
    titulo: "Estudantes atendidos × atendimentos realizados",
    slug: "estudantes-atendimentos",
    carregar: estudantesAtendidosEAtendimentos,
    montar: (dados, { nomePolo, rotuloPeriodo }) => ({
      tipo: "barras",
      props: {
        legenda: `Figura 1. Estudantes atendidos e atendimentos realizados, ${nomePolo}, ${rotuloPeriodo}.`,
        dados: [
          { rotulo: "Estudantes atendidos", valor: dados.estudantes, cor: CORES_BARRAS.principal },
          { rotulo: "Atendimentos realizados", valor: dados.atendimentos, cor: CORES_BARRAS.secundaria },
        ],
        ariaLabel: "Estudantes atendidos e total de atendimentos realizados no período",
        mensagemVazia: "Nenhum atendimento realizado neste período.",
      },
    }),
  },
  {
    numero: 2,
    titulo: "Atendimentos realizados por mês",
    slug: "atendimentos-por-mes",
    carregar: atendimentosPorMes,
    montar: (dados, { nomePolo, rotuloPeriodo }) => ({
      tipo: "periodo",
      props: {
        legenda: `Figura 2. Atendimentos realizados por mês, ${nomePolo}, ${rotuloPeriodo}.`,
        granularidade: "mes",
        periodos: dados.map((linha) => linha.mes),
        valores: dados.map((linha) => linha.valor),
        tituloY: "Atendimentos realizados",
        tituloX: "Mês",
        ariaLabel: "Atendimentos realizados em cada mês do período",
        mensagemVazia: "Nenhum atendimento realizado neste período.",
      },
    }),
  },
  {
    numero: 5,
    titulo: "Atendimentos por status",
    slug: "atendimentos-por-status",
    carregar: atendimentosPorStatus,
    montar: (dados, { nomePolo, rotuloPeriodo }) => ({
      tipo: "barras",
      props: {
        legenda: `Figura 5. Atendimentos agendados, realizados, faltas, reagendados e cancelados, ${nomePolo}, ${rotuloPeriodo}.`,
        dados: [
          { rotulo: "Agendados", valor: dados.agendados },
          { rotulo: "Realizados", valor: dados.realizados },
          { rotulo: "Faltas", valor: dados.faltas },
          { rotulo: "Reagendados", valor: dados.reagendados },
          { rotulo: "Cancelados", valor: dados.cancelados },
        ],
        tituloY: "Atendimentos",
        tituloX: "Status do atendimento",
        ariaLabel: "Quantidade de atendimentos de cada status no período",
        mensagemVazia: "Nenhum atendimento neste período.",
      },
    }),
  },
].sort((a, b) => a.numero - b.numero);

import { CORES_BARRAS, CORES_SERIES } from "../../components/Relatorios/coresRelatorio";
import {
  estudantesAtendidosEAtendimentos,
  atendimentosPorMes,
  atendimentosPorStatus,
  agendadosRealizadosPorSemana,
  solicitacoesPorMes,
  estudantesPorQuantidadeDeAtendimentos,
  principaisTemas,
  perfilEstudantes,
  NAO_INFORMADO,
} from "../../services/relatorioService";

/** Gráfico 7: atendentes presentes nos dados, na ordem do relatório (por nome). */
function listarAtendentes(linhas) {
  const vistos = new Map();
  for (const linha of linhas) if (!vistos.has(linha.atendenteId)) vistos.set(linha.atendenteId, { id: linha.atendenteId, nome: linha.atendenteNome });
  return [...vistos.values()];
}

/** Gráfico 7: soma agendados e realizados por semana (de um atendente ou de todos). */
function somarPorSemana(linhas, atendenteId) {
  const porSemana = new Map();
  for (const linha of linhas) {
    if (atendenteId && linha.atendenteId !== atendenteId) continue;
    const total = porSemana.get(linha.semana) ?? { agendados: 0, realizados: 0 };
    porSemana.set(linha.semana, { agendados: total.agendados + linha.agendados, realizados: total.realizados + linha.realizados });
  }
  const semanas = [...porSemana.keys()].sort();
  return { semanas, agendados: semanas.map((semana) => porSemana.get(semana).agendados), realizados: semanas.map((semana) => porSemana.get(semana).realizados) };
}

/**
 * Perfil: ordem das categorias no gráfico. "Não informado" sempre por último (só se houver).
 *   ordem "frequencia": mais estudantes primeiro, empate em ordem alfabética;
 *   ordem "numerica": rótulos numéricos em ordem crescente (ex.: ano de ingresso);
 *   categorias [...]: ordem fixa; com mostrarZeros, as categorias sem estudante aparecem com 0.
 */
function ordenarPerfil(linhas, { ordem = "frequencia", categorias, mostrarZeros = false }) {
  const informadas = linhas.filter((linha) => linha.categoria !== NAO_INFORMADO && linha.estudantes > 0);
  const naoInformado = linhas.find((linha) => linha.categoria === NAO_INFORMADO);
  let lista;
  if (categorias) {
    const fixas = categorias
      .map((categoria) => informadas.find((linha) => linha.categoria === categoria) ?? { categoria, estudantes: 0 })
      .filter((linha) => mostrarZeros || linha.estudantes > 0);
    lista = [...fixas, ...informadas.filter((linha) => !categorias.includes(linha.categoria))];
  } else if (ordem === "numerica") {
    lista = [...informadas].sort((a, b) => Number(a.categoria) - Number(b.categoria));
  } else {
    lista = [...informadas].sort((a, b) => b.estudantes - a.estudantes || a.categoria.localeCompare(b.categoria, "pt-BR"));
  }
  return naoInformado?.estudantes > 0 ? [...lista, naoInformado] : lista;
}

/**
 * Monta a definição de um gráfico de perfil (estudantes distintos com atendimento realizado).
 * frase: início da legenda "Figura N. <frase>, <polo>, <período>."
 */
function graficoPerfil({ numero, titulo, slug, dimensao, frase, tituloX, ...ordenacao }) {
  return {
    numero,
    titulo,
    slug,
    carregar: (poloId, range) => perfilEstudantes(dimensao, poloId, range),
    montar: (dados, { nomePolo, rotuloPeriodo }) => ({
      tipo: "barras",
      props: {
        legenda: `Figura ${numero}. ${frase}, ${nomePolo}, ${rotuloPeriodo}.`,
        dados: ordenarPerfil(dados, ordenacao).map((linha) => ({ rotulo: linha.categoria, valor: linha.estudantes })),
        tituloY: "Estudantes",
        tituloX,
        ariaLabel: `${frase} (estudantes com atendimento realizado no período)`,
        mensagemVazia: "Nenhum estudante atendido neste período.",
      },
    }),
  };
}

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
    numero: 3,
    titulo: "Solicitações recebidas por mês",
    slug: "solicitacoes-por-mes",
    carregar: solicitacoesPorMes,
    montar: (dados, { nomePolo, rotuloPeriodo }) => ({
      tipo: "periodo",
      props: {
        legenda: `Figura 3. Solicitações de atendimento recebidas por mês, ${nomePolo}, ${rotuloPeriodo}.`,
        granularidade: "mes",
        periodos: dados.map((linha) => linha.mes),
        valores: dados.map((linha) => linha.valor),
        tituloY: "Solicitações recebidas",
        tituloX: "Mês",
        ariaLabel: "Solicitações recebidas em cada mês do período",
        mensagemVazia: "Nenhuma solicitação recebida neste período.",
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
  {
    numero: 7,
    titulo: "Agendados × realizados por semana, por estagiário",
    slug: "agendados-realizados-por-semana",
    carregar: agendadosRealizadosPorSemana,
    estagiarios: listarAtendentes,
    montar: (dados, { nomePolo, rotuloPeriodo, estagiarioId, nomeEstagiario }) => {
      const { semanas, agendados, realizados } = somarPorSemana(dados, estagiarioId);
      const quem = nomeEstagiario || "todos os estagiários";
      return {
        tipo: "periodo",
        props: {
          legenda: `Figura 7. Atendimentos agendados (todos os marcados na semana) e realizados por semana, ${quem}, ${nomePolo}, ${rotuloPeriodo}.`,
          granularidade: "semana",
          periodos: semanas,
          series: [
            { nome: "Agendados", valores: agendados, cor: CORES_SERIES.cinza },
            { nome: "Realizados", valores: realizados, cor: CORES_SERIES.preto },
          ],
          tituloY: "Atendimentos",
          tituloX: "Semana (início)",
          ariaLabel: `Atendimentos agendados e realizados por semana, ${quem}`,
          mensagemVazia: "Nenhum atendimento neste período.",
        },
      };
    },
  },
  {
    numero: 8,
    titulo: "Estudantes por quantidade de atendimentos realizados",
    slug: "estudantes-por-quantidade-de-atendimentos",
    carregar: estudantesPorQuantidadeDeAtendimentos,
    montar: (dados, { nomePolo, rotuloPeriodo }) => ({
      tipo: "barras",
      props: {
        legenda: `Figura 8. Número de estudantes por quantidade de atendimentos realizados no período, ${nomePolo}, ${rotuloPeriodo}.`,
        dados: dados.map((linha) => ({ chave: String(linha.atendimentos), rotulo: String(linha.atendimentos), valor: linha.estudantes })),
        tituloY: "Estudantes",
        tituloX: "Atendimentos realizados por estudante",
        ariaLabel: "Quantos estudantes tiveram 1, 2, 3 ou mais atendimentos realizados no período",
        mensagemVazia: "Nenhum atendimento realizado neste período.",
      },
    }),
  },
  {
    numero: 20,
    titulo: "Principais temas",
    slug: "principais-temas",
    carregar: principaisTemas,
    montar: (dados, { nomePolo, rotuloPeriodo }) => ({
      tipo: "barras",
      props: {
        legenda: `Figura 20. Principais temas trabalhados nos atendimentos realizados, ${nomePolo}, ${rotuloPeriodo}.`,
        dados: dados.map((linha) => ({ rotulo: linha.tema, valor: linha.atendimentos })),
        tituloY: "Atendimentos",
        tituloX: "Tema",
        ariaLabel: "Em quantos atendimentos realizados cada tema foi trabalhado, do mais frequente para o menos",
        mensagemVazia: "Nenhum tema registrado nos atendimentos deste período.",
      },
    }),
  },
  graficoPerfil({
    numero: 15,
    titulo: "Estudantes atendidos por centro/instituto",
    slug: "perfil-centro-instituto",
    dimensao: "unidade",
    frase: "Estudantes atendidos por centro/instituto",
    tituloX: "Centro/instituto",
  }),
  graficoPerfil({
    numero: 16,
    titulo: "Estudantes atendidos por ano de ingresso",
    slug: "perfil-ano-ingresso",
    dimensao: "anoIngresso",
    frase: "Estudantes atendidos por ano de ingresso",
    tituloX: "Ano de ingresso",
    ordem: "numerica",
  }),
  graficoPerfil({
    numero: 17,
    titulo: "Estudantes atendidos por forma de ingresso",
    slug: "perfil-forma-ingresso",
    dimensao: "formaIngresso",
    frase: "Estudantes atendidos por forma de ingresso",
    tituloX: "Forma de ingresso",
  }),
  graficoPerfil({
    numero: 19,
    titulo: "Como os estudantes atendidos conheceram o ProEstudo",
    slug: "perfil-como-conheceu",
    dimensao: "canal",
    frase: "Como os estudantes atendidos conheceram o ProEstudo",
    tituloX: "Como conheceu o ProEstudo",
  }),
  graficoPerfil({
    numero: 13,
    titulo: "Estudantes atendidos que cursaram outra graduação",
    slug: "perfil-outra-graduacao",
    dimensao: "outraGraduacao",
    frase: "Estudantes atendidos que cursaram ou não outra graduação",
    tituloX: "Cursou outra graduação",
    categorias: ["Sim", "Não"],
    mostrarZeros: true,
  }),
  graficoPerfil({
    numero: 14,
    titulo: "Estudantes atendidos que vieram de transferência",
    slug: "perfil-transferencia",
    dimensao: "transferencia",
    frase: "Estudantes atendidos que vieram ou não de transferência",
    tituloX: "Veio de transferência",
    categorias: ["Sim", "Não"],
    mostrarZeros: true,
  }),
  graficoPerfil({
    numero: 9,
    titulo: "Estudantes atendidos por nível do curso",
    slug: "perfil-nivel-curso",
    dimensao: "nivelCurso",
    frase: "Estudantes atendidos por nível do curso",
    tituloX: "Nível do curso",
    categorias: ["Graduação", "Pós-graduação", "Outro"],
  }),
].sort((a, b) => a.numero - b.numero);

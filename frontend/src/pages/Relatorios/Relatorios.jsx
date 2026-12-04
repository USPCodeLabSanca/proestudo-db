import { useRef, useState } from "react";
import { PageHeader } from "../../components/ui/Ui";
import BarrasComparativoChart from "../../components/Relatorios/BarrasComparativoChart";
import { CORES_BARRAS } from "../../components/Relatorios/coresRelatorio";
import { useAsync } from "../../lib/useAsync";
import { hojeISO } from "../../lib/format";
import { baixarSvgComoPng } from "../../lib/baixarPng";
import { useAuth } from "../../contexts/useAuth";
import { resolverPeriodo } from "../../services/visaoGeralService";
import { listarPolos, estudantesAtendidosEAtendimentos } from "../../services/relatorioService";
import "../VisaoGeral/VisaoGeral.css";

const anoAtual = Number(hojeISO().slice(0, 4));
const ANOS = Array.from({ length: 6 }, (_, i) => anoAtual - i);

function Relatorios() {
  const { user, perfil } = useAuth();
  const svgRef = useRef(null);
  const [baixando, setBaixando] = useState(false);
  const [erroPng, setErroPng] = useState(false);
  const polos = useAsync(listarPolos, "lista-polos");
  const [poloSelecionado, setPoloSelecionado] = useState("");
  const [filtro, setFiltro] = useState({ tipo: "ano-todo", ano: anoAtual });

  const poloId = poloSelecionado || String(perfil?.polo_id ?? polos.dados?.[0]?.id ?? "");
  const periodo = resolverPeriodo(filtro);
  const range = periodo.range;
  const chave = JSON.stringify([user?.id ?? null, poloId, filtro]);

  const grafico = useAsync(
    () => (range && poloId ? estudantesAtendidosEAtendimentos(poloId, range) : Promise.resolve(null)),
    `estudantes-atendimentos-${chave}`,
  );

  const dados = grafico.dados && [
    { rotulo: "Estudantes atendidos", valor: grafico.dados.estudantes, cor: CORES_BARRAS.principal },
    { rotulo: "Atendimentos realizados", valor: grafico.dados.atendimentos, cor: CORES_BARRAS.secundaria },
  ];

  const TITULO = "Estudantes atendidos × atendimentos realizados";
  const nomePolo = polos.dados?.find((polo) => String(polo.id) === poloId)?.nome ?? "polo";
  const rotuloPeriodo = filtro.tipo === "primeiro-semestre" ? `1º semestre ${filtro.ano}` : `ano todo ${filtro.ano}`;

  async function baixar() {
    setBaixando(true);
    setErroPng(false);
    try {
      await baixarSvgComoPng(svgRef.current, {
        nomeArquivo: `relatorio-estudantes-atendimentos-${nomePolo}-${filtro.tipo}-${filtro.ano}.png`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9.-]+/g, "-"),
      });
    } catch {
      setErroPng(true);
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div className="visao-geral">
      <PageHeader
        caminho={["Relatórios"]}
        titulo="Relatórios"
        subtitulo="Números do Pró-Estudo por polo e período."
        acao={
          <div className="visao-geral-acoes">
            <div className="visao-geral-filtro">
              <label htmlFor="relatorio-polo">Polo</label>
              <select id="relatorio-polo" value={poloId} onChange={(e) => setPoloSelecionado(e.target.value)} disabled={polos.carregando}>
                {polos.dados?.map((polo) => <option key={polo.id} value={polo.id}>{polo.nome}</option>)}
              </select>
            </div>
            <div className="visao-geral-filtro">
              <label htmlFor="relatorio-periodo">Período</label>
              <select id="relatorio-periodo" value={filtro.tipo} onChange={(e) => setFiltro((atual) => ({ ...atual, tipo: e.target.value }))}>
                <option value="primeiro-semestre">1º semestre</option>
                <option value="ano-todo">Ano todo</option>
              </select>
            </div>
            <div className="visao-geral-filtro">
              <label htmlFor="relatorio-ano">Ano</label>
              <select id="relatorio-ano" value={filtro.ano} onChange={(e) => setFiltro((atual) => ({ ...atual, ano: Number(e.target.value) }))}>
                {ANOS.map((ano) => <option key={ano} value={ano}>{ano}</option>)}
              </select>
            </div>
          </div>
        }
      />

      <section className="visao-geral-conteudo">
        {periodo.erro && <p className="visao-geral-aviso" role="alert">{periodo.erro}</p>}
        {polos.erro && <p className="visao-geral-status erro" role="alert">Não foi possível carregar a lista de polos.</p>}
        <div className="visao-geral-grafico">
          <div className="visao-geral-grafico-cabecalho">
            <h2>{TITULO}</h2>
            <button type="button" className="btn btn-secundario" onClick={baixar} disabled={!dados || baixando}>
              {baixando ? "Gerando..." : "Baixar PNG"}
            </button>
          </div>
          {erroPng && <p role="alert">Não foi possível gerar o PNG.</p>}
          {grafico.carregando ? <p>Carregando gráfico...</p>
            : grafico.erro ? <p role="alert">Não foi possível carregar o gráfico.</p>
            : dados ? <BarrasComparativoChart svgRef={svgRef} legenda={`Figura 1. Estudantes atendidos e atendimentos realizados, ${nomePolo}, ${rotuloPeriodo}.`} dados={dados} ariaLabel="Estudantes atendidos e total de atendimentos realizados no período" mensagemVazia="Nenhum atendimento realizado neste período." />
            : <p className="visao-geral-vazio">Selecione um polo e um período.</p>}
        </div>
      </section>
    </div>
  );
}

export default Relatorios;

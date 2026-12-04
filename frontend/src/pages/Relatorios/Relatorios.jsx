import { useRef, useState } from "react";
import { PageHeader } from "../../components/ui/Ui";
import BarrasChart from "../../components/Relatorios/BarrasChart";
import BarrasAgrupadasChart from "../../components/Relatorios/BarrasAgrupadasChart";
import BarrasPeriodoChart from "../../components/Relatorios/BarrasPeriodoChart";
import { useAsync } from "../../lib/useAsync";
import { hojeISO } from "../../lib/format";
import { baixarSvgComoPng } from "../../lib/baixarPng";
import { useAuth } from "../../contexts/useAuth";
import { resolverPeriodo } from "../../services/visaoGeralService";
import { listarPolos } from "../../services/relatorioService";
import { GRAFICOS } from "./graficosRelatorio";
import "../VisaoGeral/VisaoGeral.css";

const anoAtual = Number(hojeISO().slice(0, 4));
const ANOS = Array.from({ length: 6 }, (_, i) => anoAtual - i);

/** Desenha o gráfico montado pelo catálogo com o componente do tipo pedido. */
function GraficoMontado({ tipo, props, svgRef }) {
  if (tipo === "agrupadas") return <BarrasAgrupadasChart svgRef={svgRef} {...props} />;
  if (tipo === "periodo") return <BarrasPeriodoChart svgRef={svgRef} {...props} />;
  return <BarrasChart svgRef={svgRef} {...props} />;
}

const paraNomeArquivo = (texto) => texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9.-]+/g, "-");

function Relatorios() {
  const { user, perfil } = useAuth();
  const svgRef = useRef(null);
  const [baixando, setBaixando] = useState(false);
  const [erroPng, setErroPng] = useState(false);
  const polos = useAsync(listarPolos, "lista-polos");
  const [poloSelecionado, setPoloSelecionado] = useState("");
  const [filtro, setFiltro] = useState({ tipo: "ano-todo", ano: anoAtual });
  const [numeroGrafico, setNumeroGrafico] = useState(GRAFICOS[0].numero);
  const [estagiarioSelecionado, setEstagiarioSelecionado] = useState("");

  const definicao = GRAFICOS.find((item) => item.numero === numeroGrafico) ?? GRAFICOS[0];
  const poloId = poloSelecionado || String(perfil?.polo_id ?? polos.dados?.[0]?.id ?? "");
  const periodo = resolverPeriodo(filtro);
  const range = periodo.range;
  const chave = JSON.stringify([user?.id ?? null, poloId, filtro]);

  const grafico = useAsync(
    () => (range && poloId ? definicao.carregar(poloId, range) : Promise.resolve(null)),
    `${definicao.slug}-${chave}`,
  );
  // Enquanto carrega, o useAsync ainda guarda os dados do gráfico anterior (com outro formato).
  const dadosProntos = !grafico.carregando && !grafico.erro && grafico.dados ? grafico.dados : null;

  const estagiarios = definicao.estagiarios && dadosProntos ? definicao.estagiarios(dadosProntos) : [];
  const estagiario = estagiarios.find((item) => item.id === estagiarioSelecionado) ?? null;

  const nomePolo = polos.dados?.find((polo) => String(polo.id) === poloId)?.nome ?? "polo";
  const rotuloPeriodo = filtro.tipo === "primeiro-semestre" ? `1º semestre ${filtro.ano}` : `ano todo ${filtro.ano}`;
  const contexto = { nomePolo, rotuloPeriodo, estagiarioId: estagiario?.id ?? "", nomeEstagiario: estagiario?.nome ?? "" };
  const montado = dadosProntos ? definicao.montar(dadosProntos, contexto) : null;

  async function baixar() {
    setBaixando(true);
    setErroPng(false);
    try {
      const sufixo = definicao.estagiarios ? `-${estagiario?.nome ?? "todos"}` : "";
      await baixarSvgComoPng(svgRef.current, {
        nomeArquivo: paraNomeArquivo(`relatorio-${definicao.slug}${sufixo}-${nomePolo}-${filtro.tipo}-${filtro.ano}.png`),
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
        subtitulo="Números do ProEstudo por polo e período."
        acao={
          <div className="visao-geral-acoes">
            <div className="visao-geral-filtro">
              <label htmlFor="relatorio-grafico">Gráfico</label>
              <select id="relatorio-grafico" value={definicao.numero} onChange={(e) => { setNumeroGrafico(Number(e.target.value)); setErroPng(false); }}>
                {GRAFICOS.map((item) => <option key={item.numero} value={item.numero}>{`${item.numero}. ${item.titulo}`}</option>)}
              </select>
            </div>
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
            {definicao.estagiarios && (
              <div className="visao-geral-filtro">
                <label htmlFor="relatorio-estagiario">Estagiário</label>
                <select id="relatorio-estagiario" value={estagiario?.id ?? ""} onChange={(e) => setEstagiarioSelecionado(e.target.value)} disabled={!dadosProntos}>
                  <option value="">Todos os estagiários</option>
                  {estagiarios.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
                </select>
              </div>
            )}
          </div>
        }
      />

      <section className="visao-geral-conteudo">
        {periodo.erro && <p className="visao-geral-aviso" role="alert">{periodo.erro}</p>}
        {polos.erro && <p className="visao-geral-status erro" role="alert">Não foi possível carregar a lista de polos.</p>}
        <div className="visao-geral-grafico">
          <div className="visao-geral-grafico-cabecalho">
            <h2>{definicao.titulo}</h2>
            <button type="button" className="btn btn-secundario" onClick={baixar} disabled={!montado || baixando}>
              {baixando ? "Gerando..." : "Baixar PNG"}
            </button>
          </div>
          {erroPng && <p role="alert">Não foi possível gerar o PNG.</p>}
          {grafico.carregando ? <p>Carregando gráfico...</p>
            : grafico.erro ? <p role="alert">Não foi possível carregar o gráfico.</p>
            : montado ? <GraficoMontado tipo={montado.tipo} props={montado.props} svgRef={svgRef} />
            : <p className="visao-geral-vazio">Selecione um polo e um período.</p>}
        </div>
      </section>
    </div>
  );
}

export default Relatorios;

import { useEffect, useState } from "react";
import { PageHeader, Field, Aviso } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import "./Agenda.css";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAsync } from "../../lib/useAsync";
import { useAuth } from "../../contexts/useAuth";
import { mensagemErro } from "../../lib/erros";
import { listarCompromissosAgenda, listarProximosCompromissosAgenda } from "../../services/agendaService";
import { alterarResponsavelAcompanhamento, listarConfirmacoes, reagendarAtendimento, reenviarConfirmacao, responderConfirmacao } from "../../services/atendimentoService";
import { listarAtendentes } from "../../services/membroService";

const HORAS = Array.from({ length: 12 }, (_, indice) => indice + 7);
const DIAS_SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const SEM_CONFIRMACOES = [];

function inicioDaSemana(data) {
  const inicio = new Date(data.getFullYear(), data.getMonth(), data.getDate());
  inicio.setDate(inicio.getDate() - ((inicio.getDay() + 6) % 7));
  return inicio;
}

function mesmoDia(a, b) {
  return a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
}

function chaveData(data) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

function dataCurta(data) {
  return data.toLocaleDateString("pt-BR", { day: "numeric" });
}

function nomeMes(data) {
  return data.toLocaleDateString("pt-BR", { month: "long" });
}

function tituloSemana(inicio) {
  const fim = new Date(inicio);
  fim.setDate(fim.getDate() + 6);

  if (inicio.getFullYear() !== fim.getFullYear()) {
    return `${dataCurta(inicio)} de ${nomeMes(inicio)} de ${inicio.getFullYear()} – ${dataCurta(fim)} de ${nomeMes(fim)} de ${fim.getFullYear()}`;
  }
  if (inicio.getMonth() !== fim.getMonth()) {
    return `${dataCurta(inicio)} de ${nomeMes(inicio)} – ${dataCurta(fim)} de ${nomeMes(fim)} de ${fim.getFullYear()}`;
  }
  return `${dataCurta(inicio)} – ${dataCurta(fim)} de ${nomeMes(inicio)} de ${fim.getFullYear()}`;
}

function formatarDia(data, opcoes = { day: "numeric", month: "long", year: "numeric" }) {
  return data.toLocaleDateString("pt-BR", opcoes);
}

function IndicadorHoraAtual({ data, agora }) {
  if (!mesmoDia(data, agora)) return null;
  const minutos = (agora.getHours() - 7) * 60 + agora.getMinutes();
  const minutosVisiveis = 11 * 60;
  if (minutos < 0 || minutos >= minutosVisiveis) return null;

  return (
    <div
      className="agenda-linha-agora"
      style={{ top: `${(minutos / minutosVisiveis) * 100}%` }}
      aria-hidden="true"
    >
      <span />
    </div>
  );
}

function EventoCalendario({ compromisso }) {
  const inicioMinutos = Number(compromisso.inicio?.slice(0, 2)) * 60 + Number(compromisso.inicio?.slice(3, 5));
  const fimMinutos = Number(compromisso.fim?.slice(0, 2)) * 60 + Number(compromisso.fim?.slice(3, 5));
  const inicioVisivel = Math.max(7 * 60, inicioMinutos);
  const fimVisivel = Math.min(18 * 60, fimMinutos);
  if (!Number.isFinite(inicioMinutos) || !Number.isFinite(fimMinutos) || fimVisivel <= inicioVisivel) return null;

  return (
    <article
      className="agenda-evento"
      style={{
        top: `${((inicioVisivel - 7 * 60) / (11 * 60)) * 100}%`,
        height: `${((fimVisivel - inicioVisivel) / (11 * 60)) * 100}%`,
      }}
    >
      <strong>{compromisso.titulo}</strong>
      <span>{compromisso.detalhes}</span>
      {compromisso.confirmacaoStatus && compromisso.confirmacaoStatus !== "nao_requerida" && <small className={`agenda-confirmacao-status ${compromisso.confirmacaoStatus}`}>{({ pendente: "Aguardando confirmação", confirmado: "Confirmado", recusado: "Recusado" })[compromisso.confirmacaoStatus]}</small>}
    </article>
  );
}

function GradeHorario({ datas, agora, compromissos = [] }) {
  const soUmDia = datas.length === 1;
  return (
    <div className={`agenda-grade-scroll ${soUmDia ? "agenda-grade-scroll-dia" : ""}`}>
      <div className={`agenda-grade agenda-grade-${soUmDia ? "dia" : "semana"}`}>
        <div className="agenda-grade-cabecalho">
          <div className="agenda-canto-horario" />
          {datas.map((data) => (
            <div
              className={`agenda-dia-cabecalho ${mesmoDia(data, agora) ? "hoje" : ""}`}
              key={chaveData(data)}
            >
              {!soUmDia && <span>{DIAS_SEMANA[(data.getDay() + 6) % 7]}.</span>}
              <strong>{soUmDia ? formatarDia(data, { day: "numeric" }) : formatarDia(data, { day: "2-digit", month: "2-digit" })}</strong>
              {soUmDia && <span>{formatarDia(data, { weekday: "long", month: "long", year: "numeric" })}</span>}
            </div>
          ))}
        </div>

        <div className="agenda-grade-corpo">
          <div className="agenda-horas" aria-hidden="true">
            {HORAS.map((hora) => (
              <div
                className="agenda-hora"
                key={hora}
                style={{ top: `calc(${(hora - 7) * 72}px + ${hora === 7 ? 7 : -8}px)` }}
              >{`${String(hora).padStart(2, "0")}:00`}</div>
            ))}
          </div>
          <div className="agenda-colunas">
            {datas.map((data) => (
              <div
                className={`agenda-coluna ${mesmoDia(data, agora) ? "hoje" : ""}`}
                key={chaveData(data)}
                aria-label={formatarDia(data)}
              >
                {compromissos
                  .filter((compromisso) => mesmoDia(compromisso.data, data))
                  .map((compromisso) => <EventoCalendario key={compromisso.id} compromisso={compromisso} />)}
              </div>
            ))}
          </div>
          {datas.some((data) => mesmoDia(data, agora)) && (
            <IndicadorHoraAtual data={agora} agora={agora} />
          )}
        </div>
      </div>
    </div>
  );
}

function GradeMes({ data, hoje, compromissos = [], aoSelecionar }) {
  const primeiroDoMes = new Date(data.getFullYear(), data.getMonth(), 1);
  const inicio = inicioDaSemana(primeiroDoMes);
  const dias = Array.from({ length: 42 }, (_, indice) => {
    const dia = new Date(inicio);
    dia.setDate(inicio.getDate() + indice);
    return dia;
  });

  return (
    <div className="agenda-mes-scroll">
      <div className="agenda-mes">
        <div className="agenda-mes-cabecalho">
          {DIAS_SEMANA.map((dia) => <span key={dia}>{dia}</span>)}
        </div>
        <div className="agenda-mes-dias">
          {dias.map((dia) => {
            const doMes = dia.getMonth() === data.getMonth();
            const compromissosDoDia = compromissos.filter((compromisso) => mesmoDia(compromisso.data, dia));
            return (
              <button
                className={`agenda-mes-dia ${doMes ? "" : "fora-mes"} ${mesmoDia(dia, hoje) ? "hoje" : ""}`}
                key={chaveData(dia)}
                type="button"
                onClick={() => aoSelecionar(dia)}
                aria-label={`${formatarDia(dia)}${compromissosDoDia.length ? `, ${compromissosDoDia.length} compromissos agendados` : ""}`}
              >
                <span>{dataCurta(dia)}</span>
                <span className="agenda-eventos-dia">
                  {compromissosDoDia.slice(0, 2).map((compromisso) => (
                    <span className="agenda-mes-evento" key={compromisso.id}>{compromisso.rotuloMes}</span>
                  ))}
                  {compromissosDoDia.length > 2 && <span className="agenda-mes-mais">+{compromissosDoDia.length - 2}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ProximosCompromissos({ compromissos, carregando, erro }) {
  const ordenados = [...compromissos].sort((a, b) =>
    a.data - b.data || a.inicio.localeCompare(b.inicio)
  
  );
  const navigate = useNavigate();
  return (
    <aside className="agenda-proximos card">
      <div className="agenda-proximos-topo">
        <div className="agenda-proximos-titulo">
          <Icon nome="calendar" tamanho={20} espessura={2.2} />
          <h2>Próximos compromissos</h2>
        </div>
        <button
          className="agenda-novo"
          type="button"
          onClick={() => navigate("/atendimentos/novo?tipo=agendar")}
        >
          <Icon nome="plus" tamanho={18} />
          Novo compromisso
        </button>
      </div>
      {carregando ? <p className="agenda-estado">Carregando compromissos…</p> : erro ? <p className="agenda-estado agenda-estado-erro" role="alert">{mensagemErro(erro)}</p> : ordenados.length ? (
        <ul className="agenda-lista-compromissos">
          {ordenados.map((compromisso) => (
            <li key={compromisso.id}>
              <time>{formatarDia(compromisso.data)} · {compromisso.inicio}–{compromisso.fim}{compromisso.modalidade ? ` · ${compromisso.modalidade}` : ""}</time>
              <span>{compromisso.titulo}</span>
              {compromisso.atendente && <small className="agenda-atendente">Atendente: {compromisso.atendente}</small>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="agenda-vazio">
          <span className="agenda-vazio-icone"><Icon nome="calendar" tamanho={22} /></span>
          <p>Você não possui próximos compromissos.</p>
        </div>
      )}
    </aside>
  );
}

function PainelConfirmacoes({ perfil, focoId }) {
  const gestao = ["administrador", "supervisor"].includes(perfil.papel);
  const [versao, setVersao] = useState(0);
  const [processando, setProcessando] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const dados = useAsync(listarConfirmacoes, `confirmacoes:${versao}`);
  const atendentes = useAsync(listarAtendentes, "atendentes-confirmacao").dados ?? [];
  const itens = dados.dados ?? SEM_CONFIRMACOES;
  useEffect(() => {
    if (!gestao) return undefined;
    const timer = window.setInterval(() => setVersao((x) => x + 1), 15_000);
    return () => window.clearInterval(timer);
  }, [gestao]);
  useEffect(() => {
    if (!focoId || !itens.some((item) => item.id === focoId)) return undefined;
    const timer = window.setTimeout(() => document.getElementById(`confirmacao-${focoId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
    return () => window.clearTimeout(timer);
  }, [focoId, itens]);
  async function agir(id, operacao, mensagemSucesso = "") {
    setProcessando(id);
    setErro("");
    setSucesso("");
    try { await operacao(); setSucesso(mensagemSucesso); setVersao((x) => x + 1); }
    catch (e) { setErro(mensagemErro(e)); }
    finally { setProcessando(""); }
  }
  return <section className="agenda-confirmacoes card" aria-label="Confirmações de agendamento">
    <h2>Confirmações de agendamento</h2>
    <Aviso>{erro}</Aviso>
    <Aviso tipo="sucesso">{sucesso}</Aviso>
    {dados.carregando ? <p className="agenda-estado">Carregando solicitações…</p> : !itens.length ? <p className="agenda-estado">Não há confirmações de agendamento para exibir.</p> : <ul className="agenda-confirmacoes-lista">
      {itens.map((item) => {
        const data = new Date(item.inicio);
        const responsavelId = item.atendente_id;
        const horaLocal = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(data);
        return <li key={item.id} id={`confirmacao-${item.id}`} className={focoId === item.id ? "destacada" : ""}>
          <div><strong>{data.toLocaleDateString("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" })} · {horaLocal}</strong>
            <span>{item.modalidade === "remoto" ? "Remoto" : "Presencial"} · {item.atendente?.nome ?? "Profissional"}</span>
            <small>Estado: {({ pendente: "Aguardando confirmação", confirmado: "Confirmado", recusado: "Recusado" })[item.confirmacao_status]}</small>
            {gestao && item.email?.estado && <small>Notificação: {item.email.estado}{item.email.ultimo_erro ? ` · ${item.email.ultimo_erro}` : ""}</small>}
          </div>
          {item.confirmacao_status === "pendente" && responsavelId === perfil.id && <div className="agenda-confirmacoes-acoes">
            <button className="btn btn-primario" disabled={!!processando} onClick={() => agir(item.id, () => responderConfirmacao(item.id, true), "Agendamento aceito com sucesso.")}>Aceitar</button>
            <button className="btn btn-secundario" disabled={!!processando} onClick={() => agir(item.id, () => responderConfirmacao(item.id, false), "Agendamento recusado com sucesso.")}>Recusar</button>
          </div>}
          {gestao && <div className="agenda-confirmacoes-admin">
            {item.confirmacao_status === "pendente" && <button className="btn btn-secundario" disabled={!!processando} onClick={() => agir(item.id, () => reenviarConfirmacao(item.id))}>Reenviar e-mail</button>}
            {perfil.papel === "administrador" && <Field rotulo="Alterar responsável do acompanhamento">
              <select disabled={!!processando} value={responsavelId} onChange={(e) => agir(item.id, () => alterarResponsavelAcompanhamento(item.acompanhamento_id, e.target.value))}>
                {atendentes.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            </Field>}
            <Reagendar item={item} disabled={!!processando} salvar={(inicio) => agir(item.id, () => reagendarAtendimento(item.id, inicio))} />
          </div>}
        </li>;
      })}
    </ul>}
  </section>;
}

function Reagendar({ item, disabled, salvar }) {
  const inicio = new Date(item.inicio);
  const [data, setData] = useState(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(inicio));
  const [hora, setHora] = useState(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(inicio));
  return <div className="agenda-confirmacao-reagendar">
    <label>Data <input type="date" value={data} disabled={disabled} onChange={(e) => setData(e.target.value)} /></label>
    <label>Hora <input type="time" value={hora} disabled={disabled} onChange={(e) => setHora(e.target.value)} /></label>
    <button className="btn btn-secundario" disabled={disabled || !data || !hora} onClick={() => salvar(`${data}T${hora}:00-03:00`)}>Reagendar</button>
  </div>;
}

function Agenda() {
  const { perfil } = useAuth();
  const [searchParams] = useSearchParams();
  const confirmarId = searchParams.get("confirmar");
  const [visualizacao, setVisualizacao] = useState("semana");
  const [dataSelecionada, setDataSelecionada] = useState(() => new Date());
  const [agora, setAgora] = useState(() => new Date());

  useEffect(() => {
    const temporizador = window.setInterval(() => setAgora(new Date()), 60_000);
    return () => window.clearInterval(temporizador);
  }, []);

  const navegar = (direcao) => {
    setDataSelecionada((atual) => {
      const proxima = new Date(atual);
      if (visualizacao === "mes") {
        const diaDoMes = proxima.getDate();
        proxima.setDate(1);
        proxima.setMonth(proxima.getMonth() + direcao);
        const ultimoDiaDoMes = new Date(proxima.getFullYear(), proxima.getMonth() + 1, 0).getDate();
        proxima.setDate(Math.min(diaDoMes, ultimoDiaDoMes));
      } else {
        proxima.setDate(proxima.getDate() + direcao * (visualizacao === "semana" ? 7 : 1));
      }
      return proxima;
    });
  };

  const periodo = visualizacao === "mes"
    ? formatarDia(dataSelecionada, { month: "long", year: "numeric" })
    : visualizacao === "dia"
      ? formatarDia(dataSelecionada)
      : tituloSemana(inicioDaSemana(dataSelecionada));

  const diasVisiveis = visualizacao === "dia"
    ? [new Date(dataSelecionada.getFullYear(), dataSelecionada.getMonth(), dataSelecionada.getDate())]
    : Array.from({ length: 7 }, (_, indice) => {
      const dia = inicioDaSemana(dataSelecionada);
      dia.setDate(dia.getDate() + indice);
      return dia;
    });

  const inicioPeriodo = visualizacao === "mes"
    ? inicioDaSemana(new Date(dataSelecionada.getFullYear(), dataSelecionada.getMonth(), 1))
    : visualizacao === "dia" ? diasVisiveis[0] : diasVisiveis[0];
  const fimPeriodo = visualizacao === "mes"
    ? new Date(inicioPeriodo.getFullYear(), inicioPeriodo.getMonth(), inicioPeriodo.getDate() + 41)
    : diasVisiveis[diasVisiveis.length - 1];
  const periodoChave = `${chaveData(inicioPeriodo)}:${chaveData(fimPeriodo)}`;
  const identidadePerfil = `${perfil?.id ?? "-"}:${perfil?.papel ?? "-"}`;
  const consultaCalendario = useAsync(
    () => listarCompromissosAgenda({ de: chaveData(inicioPeriodo), ate: chaveData(fimPeriodo), perfil }),
    `${identidadePerfil}:${periodoChave}`,
  );
  const consultaProximos = useAsync(
    () => listarProximosCompromissosAgenda(perfil),
    identidadePerfil,
  );
  const compromissos = consultaCalendario.dados ?? [];

  return (
    <div className="agenda-pagina">
      <PageHeader
        caminho={["Agenda"]}
        titulo="Agenda"
        subtitulo="Organize e acompanhe os compromissos de atendimento."
      />

      <div className="agenda-layout">
        <PainelConfirmacoes perfil={perfil} focoId={confirmarId} />
        <main className="agenda-calendario card" aria-label="Calendário de compromissos">
          <div className="agenda-controles">
            <div className="agenda-visualizacoes" role="group" aria-label="Tipo de visualização">
              {[["semana", "Semana", "calendarWeek"], ["mes", "Mês", "calendarMonth"], ["dia", "Dia", "calendarDay"]].map(([valor, rotulo, icone]) => (
                <button
                  className={visualizacao === valor ? "ativa" : ""}
                  type="button"
                  key={valor}
                  aria-pressed={visualizacao === valor}
                  onClick={() => setVisualizacao(valor)}
                >
                  <Icon nome={icone} tamanho={19} espessura={2.2} />
                  <span>{rotulo}</span>
                </button>
              ))}
            </div>

            <div className="agenda-navegacao">
              <button className="agenda-seta" type="button" onClick={() => navegar(-1)} aria-label="Período anterior">
                <Icon nome="left" tamanho={18} espessura={2.1} />
              </button>
              <h2>{periodo}</h2>
              <button className="agenda-seta" type="button" onClick={() => navegar(1)} aria-label="Próximo período">
                <Icon nome="right" tamanho={18} espessura={2.1} />
              </button>
              <button className="agenda-hoje" type="button" onClick={() => setDataSelecionada(new Date())}>Hoje</button>
            </div>
          </div>

          {visualizacao === "mes" ? (
            <GradeMes
              data={dataSelecionada}
              hoje={agora}
              compromissos={compromissos}
              aoSelecionar={(dia) => {
                setDataSelecionada(dia);
                setVisualizacao("dia");
              }}
            />
          ) : (
            <GradeHorario datas={diasVisiveis} agora={agora} compromissos={compromissos} />
          )}
          {consultaCalendario.carregando && <p className="agenda-estado">Carregando calendário…</p>}
          {consultaCalendario.erro && <p className="agenda-estado agenda-estado-erro" role="alert">{mensagemErro(consultaCalendario.erro)}</p>}
        </main>

        <ProximosCompromissos compromissos={consultaProximos.dados ?? []} carregando={consultaProximos.carregando} erro={consultaProximos.erro} />
      </div>
    </div>
  );
}

export default Agenda;

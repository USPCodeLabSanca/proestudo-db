import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { PageHeader, Aviso, Card, Field } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import { Etapa1, Etapa2, Etapa3, Etapa4 } from "./etapas";
import { useAuth } from "../../contexts/useAuth";
import { useAsync } from "../../lib/useAsync";
import { ouNulo } from "../../lib/api";
import { hojeISO, deslocarDia, fmtDataISO, diaBR, fmtHora } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { MODALIDADE } from "../../lib/rotulos";
import { calcularDuracaoMinutos } from "../../lib/horario";
import { buscarAlunoResumo } from "../../services/alunoService";
import { listarAtendentes } from "../../services/membroService";
import {
  agendarAtendimento, atualizarAtendimento, buscarAtendimento, carregarOpcoes, listarAcompanhamentosAtivos,
  listarAgendadosDoAcompanhamento, listarEquipe, registrarAtendimento,
} from "../../services/atendimentoService";

const ETAPAS = ["Identificação", "Dados da consulta", "Registro", "Retorno e encaminhamentos"];
const OPCOES_VAZIAS = { temas: [], intervencoes: [], materiais: [], polos: [], canais: [] };

/** Transforma o atendimento vindo da API nos campos do formulário (usado ao completar/editar). */
function formularioDoAtendimento(a) {
  const fim = a.duracao_minutos ? fmtHora(new Date(Date.parse(a.inicio) + a.duracao_minutos * 60_000).toISOString()) : "";
  const aluno = a.acompanhamento?.aluno;
  return {
    aluno: aluno ? { id: aluno.id, nome: aluno.nome_social || aluno.nome } : null, trocou: false, acompanhamentoId: a.acompanhamento_id,
    data: diaBR(a.inicio), horaInicio: fmtHora(a.inicio), horaFim: fim, modalidade: a.modalidade, atendenteId: a.atendente_id,
    demanda: a.demanda_especifica ?? "", outras: a.outras_demandas ?? "", resumo: a.resumo ?? "", observacoes: a.observacoes ?? "",
    temaIds: (a.temas ?? []).map((t) => t.tema_id),
    intervencoes: Object.fromEntries((a.intervencoes ?? []).map((i) => [i.intervencao_id, i.descricao ?? ""])),
    materiais: Object.fromEntries((a.materiais ?? []).map((m) => [m.material_id, m.forma_uso ?? "aplicado_na_sessao"])),
    encaminhamentos: (a.encaminhamentos ?? []).map((e) => ({ destino: e.destino, motivo: e.motivo ?? "" })),
    precisaRetorno: a.solicitou_retorno ?? null, retornoCombinado: null, retornoData: "", retornoHora: "", retornoModalidade: "presencial",
  };
}

function Formulario({ modo, atendimento }) {
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const [params] = useSearchParams();
  const completando = modo === "completar";
  const registrando = modo !== "agendar"; // registrar e completar usam o mesmo roteiro de 4 etapas
  const dataHoje = hojeISO();
  const primeiraEtapa = completando ? 1 : 0;
  const [etapa, setEtapa] = useState(primeiraEtapa);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [versaoAcomp, setVersaoAcomp] = useState(0);
  const [responsavelFiltro, setResponsavelFiltro] = useState("");
  const [form, setForm] = useState(() => completando ? formularioDoAtendimento(atendimento) : ({
    aluno: null, trocou: false, acompanhamentoId: "", data: modo === "agendar" ? deslocarDia(dataHoje, 1) : dataHoje,
    modalidade: "presencial", temaIds: [], horaInicio: "", horaFim: "", atendenteId: perfil.id, demanda: "", outras: "",
    resumo: "", observacoes: "", intervencoes: {}, materiais: {}, precisaRetorno: null, retornoCombinado: null,
    retornoData: "", retornoHora: "", retornoModalidade: "presencial", encaminhamentos: [],
  }));
  const set = (parcial) => setForm((f) => ({ ...f, ...parcial }));
  const opcoes = useAsync(carregarOpcoes, "opcoes").dados ?? OPCOES_VAZIAS;
  const equipeLista = useAsync(listarEquipe, "equipe").dados ?? [];
  const atendentes = useAsync(listarAtendentes, "atendentes-responsaveis").dados ?? [];
  const equipe = equipeLista.some((m) => m.id === perfil.id) ? equipeLista : [...equipeLista, { id: perfil.id, nome: perfil.nome }];
  const alunoParam = completando ? null : params.get("aluno");
  const alunoPre = useAsync(() => (alunoParam ? buscarAlunoResumo(alunoParam) : Promise.resolve(null)), alunoParam ?? "-").dados;
  const aluno = form.aluno ?? (form.trocou ? null : alunoPre ?? null);
  // Ao completar, o acompanhamento já é o do atendimento: não precisa consultar de novo.
  const acomps = useAsync(
    () => (aluno && !completando ? listarAcompanhamentosAtivos(aluno.id) : Promise.resolve([])),
    `${aluno?.id ?? "-"}:${versaoAcomp}:${completando}`,
  );
  const acompsDoResponsavel = useAsync(
    () => (responsavelFiltro && modo === "agendar" ? listarAcompanhamentosAtivos(undefined, responsavelFiltro) : Promise.resolve([])),
    `responsavel:${responsavelFiltro}:${versaoAcomp}`,
  );
  const acompanhamentoId = completando ? atendimento.acompanhamento_id : form.acompanhamentoId || acomps.dados?.[0]?.id || "";
  // Ao completar: se já existe consulta de retorno agendada, não criamos outra (evita duplicidade).
  const agendados = useAsync(
    () => (completando ? listarAgendadosDoAcompanhamento(atendimento.acompanhamento_id, atendimento.id) : Promise.resolve([])),
    `agendados:${completando ? atendimento.id : "-"}`,
  );
  const retornoExistente = completando ? agendados.dados?.[0] ?? null : null;

  function validar(i) {
    if (i === 0 && !completando) {
      if (!aluno) return "Selecione o aluno.";
      if (acomps.carregando) return "Aguarde a verificação do acompanhamento.";
      if (!acompanhamentoId) return "Inicie um acompanhamento para este aluno.";
    }
    if (modo === "agendar" && i === 1) {
      if (!form.data || form.data <= dataHoje) return "Escolha uma data futura para o atendimento.";
      if (!form.horaInicio) return "Informe o horário da consulta.";
    }
    if (registrando && i === 1) {
      if (!form.data || form.data > dataHoje) return "A data do atendimento realizado não pode ser futura.";
      if (!form.horaInicio) return "Informe a hora de início.";
      if (!form.horaFim) return "Informe a hora de fim.";
      const duracao = calcularDuracaoMinutos(form.horaInicio, form.horaFim);
      if (!duracao) return "A hora de fim precisa ser posterior à hora de início.";
      if (duracao > 600) return "A duração máxima permitida é de 10 horas.";
    }
    if (registrando && i === 3) {
      if (completando && agendados.carregando) return "Aguarde a verificação das consultas agendadas.";
      if (form.precisaRetorno == null) return "Informe se o aluno precisa de retorno.";
      if (form.precisaRetorno && !retornoExistente) {
        if (form.retornoCombinado == null) return "Informe se a próxima consulta já foi combinada.";
        if (form.retornoCombinado && !form.retornoData) return "Informe a data do retorno.";
        if (form.retornoCombinado && form.retornoData <= dataHoje) return "A data do retorno deve ser futura.";
        if (form.retornoCombinado && !form.retornoHora) return "Informe o horário do retorno.";
      }
    }
    return "";
  }

  function avancar() {
    const msg = validar(etapa);
    setErro(msg);
    if (!msg) setEtapa((e) => e + 1);
  }

  async function salvar() {
    if (salvando) return; // impede duplo clique enquanto a gravação está em andamento
    const msg = modo === "agendar" ? validar(0) || validar(1) : [0, 1, 3].map(validar).find(Boolean);
    if (msg) return setErro(msg);
    setSalvando(true);
    setErro("");
    try {
      const responsavelAtual = (acomps.dados ?? []).find((a) => a.id === acompanhamentoId)?.responsavel_id;
      const atendenteId = perfil.papel === "atendente" ? perfil.id : responsavelAtual || form.atendenteId || perfil.id;
      const base = { ...form, acompanhamentoId, atendenteId };
      if (modo === "agendar") {
        await agendarAtendimento({ ...base, inicio: `${form.data}T${form.horaInicio}:00-03:00` }, perfil);
      } else {
        const retorno = form.precisaRetorno === false ? "encerrado"
          : retornoExistente ? "existente"
          : form.retornoCombinado === true ? "agendado" : form.retornoCombinado === false ? "pendente" : null;
        const dados = {
          ...base, status: "realizado", retorno,
          retornoInicio: form.retornoData ? `${form.retornoData}T${form.retornoHora}:00-03:00` : null,
          inicio: `${form.data}T${form.horaInicio}:00-03:00`,
          fim: `${form.data}T${form.horaFim}:00-03:00`,
        };
        if (completando) await atualizarAtendimento(atendimento.id, dados, perfil);
        else await registrarAtendimento(dados, perfil);
      }
      navigate("/atendimentos", { state: { sucesso: modo } });
    } catch (e) {
      setErro(mensagemErro(e));
      setSalvando(false);
    }
  }

  const nomesTemas = opcoes.temas.filter((t) => form.temaIds.includes(t.id)).map((t) => t.nome).join(", ");
  const titulo = modo === "agendar" ? "Agendar atendimento"
    : completando ? (atendimento.status === "agendado" ? "Completar atendimento agendado" : "Editar atendimento realizado")
    : "Registrar atendimento realizado";
  const subtitulo = modo === "agendar" ? "Marque uma consulta futura para o aluno."
    : completando ? "Preencha as informações da consulta. O registro existente é atualizado, nenhum novo atendimento é criado."
    : "Registre uma consulta que já aconteceu.";
  const ultimaEtapa = ETAPAS.length - 1;
  const rotuloSalvar = modo === "agendar" ? "Confirmar agendamento" : completando ? "Salvar atendimento" : "Registrar atendimento";

  return <>
    <PageHeader caminho={["Atendimentos", titulo]} titulo={titulo} subtitulo={subtitulo} />
    {registrando && <ol className="stepper" aria-label="Etapas">
      {ETAPAS.map((nome, i) => i < primeiraEtapa ? null : <li key={nome} className={i === etapa ? "atual" : i < etapa ? "feita" : ""} aria-current={i === etapa ? "step" : undefined}>
        <span className="passo">{i < etapa ? <Icon nome="check" tamanho={16} /> : i + 1 - primeiraEtapa}</span>{nome}
      </li>)}
    </ol>}
    <div className="com-painel">
      <div className="coluna-form">
        {completando && etapa === primeiraEtapa && <Card titulo="Atendimento">
          <div className="aluno-destaque">
            <span className="avatar"><Icon nome="users" /></span>
            <div><strong>{aluno?.nome}</strong><small>Status atual: {atendimento.status === "agendado" ? "Agendado" : "Realizado"}</small></div>
          </div>
        </Card>}
        {!completando && (modo === "agendar" || etapa === 0) && <Etapa1 form={form} set={set} aluno={aluno} trocarAluno={() => set({ aluno: null, trocou: true, acompanhamentoId: "" })}
          opcoes={opcoes} perfil={perfil} atendentes={atendentes} agendando={modo === "agendar"} acomps={acomps} acompanhamentoId={acompanhamentoId}
          responsavelFiltro={responsavelFiltro} setResponsavelFiltro={(id) => { setResponsavelFiltro(id); set({ aluno: null, acompanhamentoId: "" }); }}
          acompsDoResponsavel={acompsDoResponsavel} selecionarAcompanhamento={(a) => a && set({ aluno: { id: a.aluno_id, nome: a.aluno?.nome_social || a.aluno?.nome }, acompanhamentoId: a.id, atendenteId: a.responsavel_id })}
          recarregarAcomps={() => setVersaoAcomp((v) => v + 1)} />}
        {(modo === "agendar" || etapa === 1) && <Card titulo={modo === "agendar" ? "Dados do agendamento" : undefined}>
          {modo === "agendar" ? <>
            <div className="form-grid tres">
              <Field rotulo="Data da consulta" obrigatorio><input type="date" min={deslocarDia(dataHoje, 1)} value={form.data} onChange={(e) => set({ data: e.target.value })} /></Field>
              <Field rotulo="Horário" obrigatorio><input type="time" value={form.horaInicio} onChange={(e) => set({ horaInicio: e.target.value })} /></Field>
              <Field rotulo="Modalidade" obrigatorio><select value={form.modalidade} onChange={(e) => set({ modalidade: e.target.value })}>{Object.entries(MODALIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              <p className="muted col-3">Profissional responsável: <strong>{(acomps.dados ?? []).find((a) => a.id === acompanhamentoId)?.responsavel?.nome ?? (perfil.papel === "atendente" ? perfil.nome : "selecione o acompanhamento")}</strong></p>
            </div>
            <Aviso tipo="info">Revise o aluno, acompanhamento, data e horário antes de confirmar o agendamento.</Aviso>
          </> : <Etapa2 form={form} set={set} perfil={perfil} equipe={equipe} />}
        </Card>}
        {registrando && etapa === 2 && <Etapa3 form={form} set={set} opcoes={opcoes} />}
        {registrando && etapa === 3 && <Etapa4 form={form} set={set} aluno={aluno} opcoes={opcoes} retornoExistente={retornoExistente} />}
        <Aviso>{erro}</Aviso>
        <div className="acoes-wizard">
          <button type="button" className="btn btn-secundario" disabled={salvando} onClick={() => modo === "agendar" || etapa === primeiraEtapa ? navigate("/atendimentos") : (setErro(""), setEtapa(etapa - 1))}>
            <Icon nome="arrowLeft" tamanho={16} /> {modo === "agendar" || etapa === primeiraEtapa ? "Cancelar" : "Voltar"}
          </button>
          {modo === "agendar" || etapa === ultimaEtapa ? <button type="button" className="btn btn-primario" disabled={salvando} onClick={salvar}>{salvando ? "Salvando…" : rotuloSalvar}</button> : <button type="button" className="btn btn-primario" onClick={avancar}>Próximo passo <Icon nome="arrowRight" tamanho={16} /></button>}
        </div>
      </div>
      <aside className="card painel-resumo">
        <h2 className="card-titulo">{modo === "agendar" ? "Revisão do agendamento" : "Resumo"}</h2>
        <dl className="lista-dados"><dt>Aluno</dt><dd>{aluno?.nome ?? "—"}</dd><dt>Data</dt><dd>{fmtDataISO(form.data)}</dd><dt>Horário</dt><dd>{form.horaInicio || "—"}{registrando && form.horaFim ? ` às ${form.horaFim}` : ""}</dd><dt>Modalidade</dt><dd>{MODALIDADE[form.modalidade]}</dd>
          {modo === "agendar" ? <><dt>Status</dt><dd>Agendado</dd><dt>Profissional</dt><dd>{equipe.find((m) => m.id === form.atendenteId)?.nome ?? perfil.nome}</dd></> : <><dt>Tema</dt><dd>{nomesTemas || "—"}</dd><dt>Status</dt><dd>Realizado</dd></>}
        </dl>
      </aside>
    </div>
  </>;
}

/** Carrega o atendimento e abre o formulário de completar/editar. */
function CompletarAtendimento({ id }) {
  const navigate = useNavigate();
  const dados = useAsync(() => ouNulo(buscarAtendimento(id)), id);
  if (dados.carregando) return <p className="muted">Carregando atendimento…</p>;
  if (dados.erro || !dados.dados) {
    return <>
      <Aviso>{dados.erro ? mensagemErro(dados.erro) : "Atendimento não encontrado ou fora do seu escopo."}</Aviso>
      <button type="button" className="btn btn-secundario" onClick={() => navigate("/atendimentos")}><Icon nome="arrowLeft" tamanho={16} /> Voltar</button>
    </>;
  }
  if (!["agendado", "realizado"].includes(dados.dados.status)) {
    return <>
      <Aviso>Só atendimentos agendados ou realizados podem ser preenchidos.</Aviso>
      <button type="button" className="btn btn-secundario" onClick={() => navigate("/atendimentos")}><Icon nome="arrowLeft" tamanho={16} /> Voltar</button>
    </>;
  }
  return <Formulario modo="completar" atendimento={dados.dados} />;
}

function NovoAtendimento() {
  const { id } = useParams();
  const [params] = useSearchParams();
  if (id) return <CompletarAtendimento key={id} id={id} />;
  return <Formulario modo={params.get("tipo") === "agendar" ? "agendar" : "registrar"} />;
}

export default NovoAtendimento;

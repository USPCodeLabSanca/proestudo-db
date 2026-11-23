import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PageHeader, Aviso, Card, Field } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import { Etapa1, Etapa2, Etapa3, Etapa4 } from "./etapas";
import { useAuth } from "../../contexts/useAuth";
import { useAsync } from "../../lib/useAsync";
import { hojeISO, deslocarDia, fmtDataISO } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { MODALIDADE } from "../../lib/rotulos";
import { buscarAlunoResumo } from "../../services/alunoService";
import { agendarAtendimento, carregarOpcoes, listarAcompanhamentosAtivos, listarEquipe, registrarAtendimento } from "../../services/atendimentoService";

const ETAPAS = ["Identificação", "Dados da consulta", "Registro", "Retorno e encaminhamentos"];
const OPCOES_VAZIAS = { temas: [], intervencoes: [], materiais: [], polos: [], canais: [] };

function NovoAtendimento() {
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const [params] = useSearchParams();
  const modo = params.get("tipo") === "agendar" ? "agendar" : "registrar";
  const dataHoje = hojeISO();
  const [etapa, setEtapa] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [versaoAcomp, setVersaoAcomp] = useState(0);
  const [form, setForm] = useState(() => ({
    aluno: null, trocou: false, acompanhamentoId: "", data: modo === "agendar" ? deslocarDia(dataHoje, 1) : dataHoje,
    modalidade: "presencial", temaIds: [], hora: "", duracao: "", atendenteId: perfil.id, demanda: "", outras: "",
    resumo: "", observacoes: "", intervencoes: {}, materiais: {}, precisaRetorno: null, retornoCombinado: null,
    retornoData: "", retornoHora: "", retornoModalidade: "presencial", encaminhamentos: [],
  }));
  const set = (parcial) => setForm((f) => ({ ...f, ...parcial }));
  const opcoes = useAsync(carregarOpcoes, "opcoes").dados ?? OPCOES_VAZIAS;
  const equipeLista = useAsync(listarEquipe, "equipe").dados ?? [];
  const equipe = equipeLista.some((m) => m.id === perfil.id) ? equipeLista : [...equipeLista, { id: perfil.id, nome: perfil.nome }];
  const alunoParam = params.get("aluno");
  const alunoPre = useAsync(() => (alunoParam ? buscarAlunoResumo(alunoParam) : Promise.resolve(null)), alunoParam ?? "-").dados;
  const aluno = form.aluno ?? (form.trocou ? null : alunoPre ?? null);
  const acomps = useAsync(() => (aluno ? listarAcompanhamentosAtivos(aluno.id) : Promise.resolve([])), `${aluno?.id ?? "-"}:${versaoAcomp}`);
  const acompanhamentoId = form.acompanhamentoId || acomps.dados?.[0]?.id || "";

  function validar(i) {
    if (i === 0) {
      if (!aluno) return "Selecione o aluno.";
      if (acomps.carregando) return "Aguarde a verificação do acompanhamento.";
      if (!acompanhamentoId) return "Inicie um acompanhamento para este aluno.";
    }
    if (modo === "agendar" && i === 1) {
      if (!form.data || form.data <= dataHoje) return "Escolha uma data futura para o atendimento.";
      if (!form.hora) return "Informe o horário da consulta.";
    }
    if (modo === "registrar" && i === 1) {
      if (!form.data || form.data > dataHoje) return "A data do atendimento realizado não pode ser futura.";
      if (!form.hora) return "Informe a hora de início.";
    }
    if (modo === "registrar" && i === 3) {
      if (form.precisaRetorno == null) return "Informe se o aluno precisa de retorno.";
      if (form.precisaRetorno && form.retornoCombinado == null) return "Informe se a próxima consulta já foi combinada.";
      if (form.retornoCombinado && !form.retornoData) return "Informe a data do retorno.";
      if (form.retornoCombinado && form.retornoData <= dataHoje) return "A data do retorno deve ser futura.";
      if (form.retornoCombinado && !form.retornoHora) return "Informe o horário do retorno.";
    }
    return "";
  }

  function avancar() {
    const msg = validar(etapa);
    setErro(msg);
    if (!msg) setEtapa((e) => e + 1);
  }

  async function salvar() {
    const msg = modo === "agendar" ? validar(0) || validar(1) : [0, 1, 3].map(validar).find(Boolean);
    if (msg) return setErro(msg);
    setSalvando(true);
    setErro("");
    try {
      const atendenteId = perfil.papel === "atendente" ? perfil.id : form.atendenteId || perfil.id;
      const base = { ...form, acompanhamentoId, atendenteId };
      if (modo === "agendar") {
        await agendarAtendimento({ ...base, inicio: `${form.data}T${form.hora}:00-03:00` }, perfil);
      } else {
        const retorno = form.precisaRetorno === false ? "encerrado" : form.retornoCombinado === true ? "agendado" : form.retornoCombinado === false ? "pendente" : null;
        await registrarAtendimento({
          ...base, status: "realizado", retorno,
          retornoInicio: form.retornoData ? `${form.retornoData}T${form.retornoHora}:00-03:00` : null,
          inicio: `${form.data}T${form.hora}:00-03:00`,
        }, perfil);
      }
      navigate("/atendimentos", { state: { sucesso: modo } });
    } catch (e) {
      setErro(mensagemErro(e));
      setSalvando(false);
    }
  }

  const nomesTemas = opcoes.temas.filter((t) => form.temaIds.includes(t.id)).map((t) => t.nome).join(", ");
  const titulo = modo === "agendar" ? "Agendar atendimento" : "Registrar atendimento realizado";

  return <>
    <PageHeader caminho={["Atendimentos", titulo]} titulo={titulo}
      subtitulo={modo === "agendar" ? "Marque uma consulta futura para o aluno." : "Registre uma consulta que já aconteceu."} />
    {modo === "registrar" && <ol className="stepper" aria-label="Etapas">
      {ETAPAS.map((nome, i) => <li key={nome} className={i === etapa ? "atual" : i < etapa ? "feita" : ""} aria-current={i === etapa ? "step" : undefined}>
        <span className="passo">{i < etapa ? <Icon nome="check" tamanho={16} /> : i + 1}</span>{nome}
      </li>)}
    </ol>}
    <div className="com-painel">
      <div className="coluna-form">
        {(modo === "agendar" || etapa === 0) && <Etapa1 form={form} set={set} aluno={aluno} trocarAluno={() => set({ aluno: null, trocou: true, acompanhamentoId: "" })}
          opcoes={opcoes} perfil={perfil} acomps={acomps} acompanhamentoId={acompanhamentoId} recarregarAcomps={() => setVersaoAcomp((v) => v + 1)} />}
        {(modo === "agendar" || etapa === 1) && <Card titulo={modo === "agendar" ? "Dados do agendamento" : undefined}>
          {modo === "agendar" ? <>
            <div className="form-grid tres">
              <Field rotulo="Data da consulta" obrigatorio><input type="date" min={deslocarDia(dataHoje, 1)} value={form.data} onChange={(e) => set({ data: e.target.value })} /></Field>
              <Field rotulo="Horário" obrigatorio><input type="time" value={form.hora} onChange={(e) => set({ hora: e.target.value })} /></Field>
              <Field rotulo="Modalidade" obrigatorio><select value={form.modalidade} onChange={(e) => set({ modalidade: e.target.value })}>{Object.entries(MODALIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              {perfil.papel !== "atendente" ? <Field rotulo="Profissional responsável" obrigatorio className="col-2"><select value={form.atendenteId} onChange={(e) => set({ atendenteId: e.target.value })}>{equipe.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></Field> : <p className="muted">Profissional responsável: <strong>{perfil.nome}</strong></p>}
            </div>
            <Aviso tipo="info">Revise o aluno, acompanhamento, data e horário antes de confirmar o agendamento.</Aviso>
          </> : <Etapa2 form={form} set={set} perfil={perfil} equipe={equipe} />}
        </Card>}
        {modo === "registrar" && etapa === 2 && <Etapa3 form={form} set={set} opcoes={opcoes} />}
        {modo === "registrar" && etapa === 3 && <Etapa4 form={form} set={set} aluno={aluno} opcoes={opcoes} />}
        <Aviso>{erro}</Aviso>
        <div className="acoes-wizard">
          <button type="button" className="btn btn-secundario" disabled={salvando} onClick={() => modo === "agendar" || etapa === 0 ? navigate("/atendimentos") : (setErro(""), setEtapa(etapa - 1))}>
            <Icon nome="arrowLeft" tamanho={16} /> {modo === "agendar" || etapa === 0 ? "Cancelar" : "Voltar"}
          </button>
          {modo === "agendar" || etapa === ETAPAS.length - 1 ? <button type="button" className="btn btn-primario" disabled={salvando} onClick={salvar}>{salvando ? "Salvando…" : modo === "agendar" ? "Confirmar agendamento" : "Registrar atendimento"}</button> : <button type="button" className="btn btn-primario" onClick={avancar}>Próximo passo <Icon nome="arrowRight" tamanho={16} /></button>}
        </div>
      </div>
      <aside className="card painel-resumo">
        <h2 className="card-titulo">{modo === "agendar" ? "Revisão do agendamento" : "Resumo"}</h2>
        <dl className="lista-dados"><dt>Aluno</dt><dd>{aluno?.nome ?? "—"}</dd><dt>Data</dt><dd>{fmtDataISO(form.data)}</dd><dt>Horário</dt><dd>{form.hora || "—"}</dd><dt>Modalidade</dt><dd>{MODALIDADE[form.modalidade]}</dd>
          {modo === "agendar" ? <><dt>Status</dt><dd>Agendado</dd><dt>Profissional</dt><dd>{equipe.find((m) => m.id === form.atendenteId)?.nome ?? perfil.nome}</dd></> : <><dt>Tema</dt><dd>{nomesTemas || "—"}</dd><dt>Status</dt><dd>Realizado</dd></>}
        </dl>
      </aside>
    </div>
  </>;
}

export default NovoAtendimento;

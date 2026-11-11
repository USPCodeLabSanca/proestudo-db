import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PageHeader, Aviso } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import { Etapa1, Etapa2, Etapa3, Etapa4 } from "./etapas";
import { useAuth } from "../../contexts/useAuth";
import { useAsync } from "../../lib/useAsync";
import { hojeISO, fmtDataISO } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { MODALIDADE } from "../../lib/rotulos";
import { buscarAlunoResumo } from "../../services/alunoService";
import { carregarOpcoes, listarAcompanhamentosAtivos, listarEquipe, registrarAtendimento } from "../../services/atendimentoService";

const ETAPAS = ["Identificação", "Dados do atendimento", "Registro", "Acompanhamento"];
const OPCOES_VAZIAS = { temas: [], intervencoes: [], materiais: [], polos: [], canais: [] };

function NovoAtendimento() {
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const alunoParam = useSearchParams()[0].get("aluno");

  const [etapa, setEtapa] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [versaoAcomp, setVersaoAcomp] = useState(0);
  const [form, setForm] = useState(() => ({
    aluno: null, trocou: false, acompanhamentoId: "",
    data: hojeISO(), modalidade: "presencial", temaIds: [],
    hora: "", duracao: "", status: "realizado", atendenteId: perfil.id, demanda: "", outras: "",
    resumo: "", observacoes: "", intervencoes: {}, materiais: {}, solicitouRetorno: null, encaminhamentos: [],
  }));
  const set = (parcial) => setForm((f) => ({ ...f, ...parcial }));

  const opcoes = useAsync(carregarOpcoes, "opcoes").dados ?? OPCOES_VAZIAS;
  const equipeLista = useAsync(listarEquipe, "equipe").dados ?? [];
  const equipe = equipeLista.some((m) => m.id === perfil.id) ? equipeLista : [...equipeLista, { id: perfil.id, nome: perfil.nome }];
  const alunoPre = useAsync(() => (alunoParam ? buscarAlunoResumo(alunoParam) : Promise.resolve(null)), alunoParam ?? "-").dados;

  // aluno vindo da URL (?aluno=) vale até a pessoa clicar em "Trocar aluno"
  const aluno = form.aluno ?? (form.trocou ? null : alunoPre ?? null);
  const acomps = useAsync(
    () => (aluno ? listarAcompanhamentosAtivos(aluno.id) : Promise.resolve([])),
    `${aluno?.id ?? "-"}:${versaoAcomp}`,
  );
  const acompanhamentoId = form.acompanhamentoId || acomps.dados?.[0]?.id || "";

  function validar(i) {
    if (i === 0) {
      if (!aluno) return "Selecione o aluno.";
      if (acomps.carregando) return "Aguarde a verificação do acompanhamento.";
      if (!acompanhamentoId) return "Inicie um acompanhamento para este aluno.";
      if (!form.data) return "Informe a data do atendimento.";
      if (!form.temaIds.length) return "Selecione ao menos um tema.";
    }
    if (i === 1 && !form.hora) return "Informe a hora de início.";
    return "";
  }

  function avancar() {
    const msg = validar(etapa);
    setErro(msg);
    if (!msg) setEtapa((e) => e + 1);
  }

  async function salvar() {
    const msg = validar(0) || validar(1);
    if (msg) return setErro(msg);
    setSalvando(true);
    setErro("");
    try {
      await registrarAtendimento(
        {
          ...form,
          acompanhamentoId,
          atendenteId: perfil.papel === "atendente" ? perfil.id : form.atendenteId || perfil.id,
          inicio: `${form.data}T${form.hora}:00-03:00`,
        },
        perfil,
      );
      navigate("/atendimentos", { state: { sucesso: true } });
    } catch (e) {
      setErro(mensagemErro(e));
      setSalvando(false);
    }
  }

  const nomesTemas = opcoes.temas.filter((t) => form.temaIds.includes(t.id)).map((t) => t.nome).join(", ");

  return (
    <>
      <PageHeader caminho={["Novo atendimento"]} titulo="Novo atendimento" subtitulo="Registre um novo atendimento realizado pelo programa." />

      <ol className="stepper" aria-label="Etapas">
        {ETAPAS.map((nome, i) => (
          <li key={nome} className={i === etapa ? "atual" : i < etapa ? "feita" : ""} aria-current={i === etapa ? "step" : undefined}>
            <span className="passo">{i < etapa ? <Icon nome="check" tamanho={16} /> : i + 1}</span>
            {nome}
          </li>
        ))}
      </ol>

      <div className="com-painel">
        <div className="coluna-form">
          {etapa === 0 && (
            <Etapa1 form={form} set={set} aluno={aluno} trocarAluno={() => set({ aluno: null, trocou: true, acompanhamentoId: "" })}
              opcoes={opcoes} perfil={perfil} acomps={acomps} acompanhamentoId={acompanhamentoId}
              recarregarAcomps={() => setVersaoAcomp((v) => v + 1)} />
          )}
          {etapa === 1 && <Etapa2 form={form} set={set} perfil={perfil} equipe={equipe} />}
          {etapa === 2 && <Etapa3 form={form} set={set} opcoes={opcoes} />}
          {etapa === 3 && <Etapa4 form={form} set={set} aluno={aluno} opcoes={opcoes} />}

          <Aviso>{erro}</Aviso>
          <div className="acoes-wizard">
            <button type="button" className="btn btn-secundario" disabled={salvando}
              onClick={() => (etapa === 0 ? navigate("/atendimentos") : (setErro(""), setEtapa(etapa - 1)))}>
              <Icon nome="arrowLeft" tamanho={16} /> {etapa === 0 ? "Cancelar" : "Voltar"}
            </button>
            {etapa < ETAPAS.length - 1 ? (
              <button type="button" className="btn btn-primario" onClick={avancar}>Próximo passo <Icon nome="arrowRight" tamanho={16} /></button>
            ) : (
              <button type="button" className="btn btn-primario" disabled={salvando} onClick={salvar}>
                {salvando ? "Salvando…" : "Salvar atendimento"}
              </button>
            )}
          </div>
        </div>

        <aside className="card painel-resumo">
          <h2 className="card-titulo">Resumo</h2>
          <dl className="lista-dados">
            <dt>Aluno</dt><dd>{aluno?.nome ?? "—"}</dd>
            <dt>Data</dt><dd>{fmtDataISO(form.data)}</dd>
            <dt>Modalidade</dt><dd>{MODALIDADE[form.modalidade]}</dd>
            <dt>Tema</dt><dd>{nomesTemas || "—"}</dd>
          </dl>
          <p className="aviso aviso-info">Você poderá revisar e completar os demais dados nas próximas etapas.</p>
        </aside>
      </div>
    </>
  );
}

export default NovoAtendimento;

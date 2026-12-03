import { useState } from "react";
import { Modal, Field, Aviso, Badge } from "../../components/ui/Ui";
import { useAsync } from "../../lib/useAsync";
import { mensagemErro } from "../../lib/erros";
import { MODALIDADE, STATUS_ATENDIMENTO } from "../../lib/rotulos";
import { hojeISO, deslocarDia, fmtData, fmtHora } from "../../lib/format";
import { alterarStatusAtendimento, remarcarAtendimento, verificarConflito, historicoDoAtendimento } from "../../services/atendimentoService";

/** Data, horário e modalidade da nova consulta. Avisa (sem bloquear) se o profissional já tem outro horário próximo. */
function FormularioRemarcar({ atendimento, onFeito, onPular, rotuloPular = "Agora não" }) {
  const [form, setForm] = useState({ data: "", hora: "", modalidade: atendimento.modalidade });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const set = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));
  const inicio = form.data && form.hora ? `${form.data}T${form.hora}:00-03:00` : null;
  const conflito = useAsync(
    () => (inicio ? verificarConflito({ atendenteId: atendimento.atendente_id, inicio }) : Promise.resolve([])),
    `conflito:${inicio}:${atendimento.atendente_id}`,
  ).dados ?? [];

  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    if (!inicio) return setErro("Informe a data e o horário da nova consulta.");
    setSalvando(true);
    setErro("");
    try {
      await remarcarAtendimento(atendimento.id, { inicio, modalidade: form.modalidade });
      onFeito();
    } catch (err) {
      setErro(mensagemErro(err));
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="form-grid">
      <Field rotulo="Nova data" obrigatorio><input type="date" min={deslocarDia(hojeISO(), 1)} value={form.data} onChange={set("data")} /></Field>
      <Field rotulo="Horário" obrigatorio><input type="time" value={form.hora} onChange={set("hora")} /></Field>
      <Field rotulo="Modalidade" obrigatorio className="col-2">
        <select value={form.modalidade} onChange={set("modalidade")}>{Object.entries(MODALIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </Field>
      <div className="col-2">
        {conflito.length > 0 && <Aviso tipo="info">Atenção: este profissional já tem atendimento por volta deste horário ({conflito.map((x) => fmtHora(x.inicio)).join(", ")}). Você pode continuar mesmo assim.</Aviso>}
        <Aviso>{erro}</Aviso>
      </div>
      <div className="modal-acoes col-2">
        <button type="button" className="btn btn-secundario" onClick={onPular} disabled={salvando}>{rotuloPular}</button>
        <button type="submit" className="btn btn-primario" disabled={salvando}>{salvando ? "Salvando…" : "Remarcar consulta"}</button>
      </div>
    </form>
  );
}

/** Marcar falta ou cancelamento (com motivo opcional) e, em seguida, perguntar se quer remarcar. */
export function StatusModal({ atendimento, status, onClose, onAtualizado }) {
  const [etapa, setEtapa] = useState("motivo"); // "motivo" | "remarcar"
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const rotulo = STATUS_ATENDIMENTO[status].rotulo.toLowerCase();

  async function confirmar() {
    if (salvando) return;
    setSalvando(true);
    setErro("");
    try {
      await alterarStatusAtendimento(atendimento.id, status, observacao);
      onAtualizado();
      setEtapa("remarcar");
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  }

  if (etapa === "remarcar") {
    return (
      <Modal titulo="Deseja remarcar a consulta?" onClose={onClose}>
        <p>O atendimento de {atendimento.aluno_nome} foi marcado como {rotulo}. Se o aluno já combinou um novo horário, remarque agora; senão, ele fica em "Aguardando agendamento" e você pode remarcar depois.</p>
        <FormularioRemarcar atendimento={atendimento} onFeito={() => { onAtualizado(); onClose(); }} onPular={onClose} rotuloPular="Não remarcar agora" />
      </Modal>
    );
  }

  return (
    <Modal titulo={status === "falta" ? "Marcar falta" : "Cancelar atendimento"} onClose={onClose}>
      <div className="form-grid">
        <p className="col-2">Atendimento de <strong>{atendimento.aluno_nome}</strong> em {fmtData(atendimento.inicio)} às {fmtHora(atendimento.inicio)}.</p>
        <Field rotulo="Motivo (opcional)" className="col-2">
          <textarea rows={3} maxLength={2000} value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: o aluno avisou que não poderia comparecer" />
        </Field>
        <div className="col-2"><Aviso>{erro}</Aviso></div>
        <div className="modal-acoes col-2">
          <button type="button" className="btn btn-secundario" onClick={onClose} disabled={salvando}>Voltar</button>
          <button type="button" className="btn btn-primario" onClick={confirmar} disabled={salvando}>{salvando ? "Salvando…" : status === "falta" ? "Registrar falta" : "Cancelar atendimento"}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Remarcar uma falta/cancelamento que ficou sem nova data. */
export function RemarcarModal({ atendimento, onClose, onAtualizado }) {
  return (
    <Modal titulo="Remarcar consulta" onClose={onClose}>
      <p>Cria uma nova consulta para {atendimento.aluno_nome}, ligada ao atendimento de {fmtData(atendimento.inicio)}.</p>
      <FormularioRemarcar atendimento={atendimento} onFeito={() => { onAtualizado(); onClose(); }} onPular={onClose} rotuloPular="Cancelar" />
    </Modal>
  );
}

const ROTULO_ACAO = { criado: "Criado", status: "Status alterado", excluido: "Excluído" };

/** Só administração: quem mudou o status do atendimento e quando. */
export function HistoricoAtendimento({ atendimentoId, versao }) {
  const hist = useAsync(() => historicoDoAtendimento(atendimentoId), `hist:${atendimentoId}:${versao}`);
  const linhas = hist.dados ?? [];
  if (hist.erro || (!hist.carregando && !linhas.length)) return null;
  return (
    <div className="historico">
      <h3 className="subtitulo">Histórico de alterações</h3>
      <ul className="lista-historico">
        {linhas.map((l) => (
          <li key={l.id}>
            <strong>{ROTULO_ACAO[l.acao] ?? l.acao}</strong>
            {l.acao === "status" && <> de <Badge tom={STATUS_ATENDIMENTO[l.status_anterior]?.tom}>{STATUS_ATENDIMENTO[l.status_anterior]?.rotulo}</Badge> para <Badge tom={STATUS_ATENDIMENTO[l.status_novo]?.tom}>{STATUS_ATENDIMENTO[l.status_novo]?.rotulo}</Badge></>}
            {l.acao === "criado" && l.status_novo && <> como <Badge tom={STATUS_ATENDIMENTO[l.status_novo]?.tom}>{STATUS_ATENDIMENTO[l.status_novo]?.rotulo}</Badge></>}
            <small className="muted"> · {l.por ?? "—"} · {fmtData(l.em)} {fmtHora(l.em)}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
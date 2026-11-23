import { useEffect, useState } from "react";
import { Card, Field, Badge, Aviso } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import { buscarAlunosParaAtendimento } from "../../services/alunoService";
import { iniciarAcompanhamento } from "../../services/atendimentoService";
import { useAsync } from "../../lib/useAsync";
import { fmtDataISO, hojeISO } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { MODALIDADE, FORMA_USO_MATERIAL, SITUACAO_ALUNO } from "../../lib/rotulos";

function BuscaAluno({ onSelecionar }) {
  const [termo, setTermo] = useState("");
  const [aplicado, setAplicado] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setAplicado(termo.trim()), 300);
    return () => clearTimeout(t);
  }, [termo]);
  const { dados, erro } = useAsync(
    () => (aplicado.length >= 2 ? buscarAlunosParaAtendimento(aplicado) : Promise.resolve([])),
    aplicado,
  );

  return (
    <>
      <div className="busca">
        <Icon nome="search" tamanho={18} />
        <input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Buscar por nome ou matrícula…" aria-label="Buscar aluno" maxLength={100} autoFocus />
      </div>
      <Aviso>{erro && mensagemErro(erro)}</Aviso>
      {aplicado.length >= 2 && dados && (
        <ul className="resultados">
          {dados.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onSelecionar(a)}>
                <strong>{a.nome}</strong>
                <small>{a.matricula ? `Matrícula ${a.matricula}` : "Sem matrícula"}{a.curso ? ` · ${a.curso}` : ""}</small>
                <Badge tom={(SITUACAO_ALUNO[a.situacao] ?? SITUACAO_ALUNO.sem_acompanhamento).tom}>
                  {(SITUACAO_ALUNO[a.situacao] ?? SITUACAO_ALUNO.sem_acompanhamento).rotulo}
                </Badge>
              </button>
            </li>
          ))}
          {!dados.length && <li className="vazio">Nenhum aluno encontrado. Cadastre-o em Alunos antes de registrar o atendimento.</li>}
        </ul>
      )}
    </>
  );
}

function NovoAcompanhamento({ alunoId, opcoes, membro, onCriado }) {
  const [f, setF] = useState({ poloId: "", canalId: "", queixa: "" });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function criar() {
    setSalvando(true);
    setErro("");
    try {
      const novo = await iniciarAcompanhamento({ alunoId, ...f }, membro);
      onCriado(novo.id);
    } catch (e) {
      setErro(mensagemErro(e));
      setSalvando(false);
    }
  }

  return (
    <div className="subpainel">
      <p><strong>Este aluno não tem acompanhamento ativo.</strong> Inicie um para registrar o atendimento.</p>
      <div className="form-grid">
        <Field rotulo="Polo" obrigatorio>
          <select value={f.poloId} onChange={set("poloId")}>
            <option value="">Selecione…</option>
            {opcoes.polos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </Field>
        <Field rotulo="Como conheceu o programa">
          <select value={f.canalId} onChange={set("canalId")}>
            <option value="">Não informado</option>
            {opcoes.canais.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </Field>
        <Field rotulo="Queixa principal" className="col-2">
          <textarea rows={2} value={f.queixa} onChange={set("queixa")} maxLength={5000} />
        </Field>
      </div>
      <Aviso>{erro}</Aviso>
      <button type="button" className="btn btn-primario" disabled={!f.poloId || salvando} onClick={criar}>
        {salvando ? "Criando…" : "Iniciar acompanhamento"}
      </button>
    </div>
  );
}

export function Etapa1({ set, aluno, trocarAluno, opcoes, perfil, acomps, acompanhamentoId, recarregarAcomps }) {
  return (
    <>
      <Card titulo="Identificação do aluno">
        <p className="muted">Selecione o aluno para registrar o atendimento.</p>
        {!aluno ? (
          <BuscaAluno onSelecionar={(a) => set({ aluno: a, trocou: false, acompanhamentoId: "" })} />
        ) : (
          <div className="aluno-destaque">
            <span className="avatar"><Icon nome="users" /></span>
            <div>
              <strong>{aluno.nome}</strong>
              <small>{aluno.matricula ? `Matrícula: ${aluno.matricula}` : "Sem matrícula"}{aluno.curso ? ` · ${aluno.curso}` : ""}</small>
            </div>
            <button type="button" className="btn btn-secundario" onClick={trocarAluno}><Icon nome="swap" tamanho={16} /> Trocar aluno</button>
          </div>
        )}

        {aluno && acomps.carregando && <p className="muted">Verificando acompanhamento…</p>}
        {aluno && !acomps.carregando && acomps.erro && <Aviso>{mensagemErro(acomps.erro)}</Aviso>}
        {aluno && !acomps.carregando && !acomps.erro && (acomps.dados ?? []).length === 0 && (
          <NovoAcompanhamento alunoId={aluno.id} opcoes={opcoes} membro={perfil} onCriado={recarregarAcomps} />
        )}
        {aluno && (acomps.dados ?? []).length > 1 && (
          <Field rotulo="Acompanhamento" obrigatorio>
            <select value={acompanhamentoId} onChange={(e) => set({ acompanhamentoId: e.target.value })}>
              {acomps.dados.map((a) => (
                <option key={a.id} value={a.id}>Início {fmtDataISO(a.data_inicio)} · {a.polo?.nome}{a.responsavel?.nome ? ` · ${a.responsavel.nome}` : ""}</option>
              ))}
            </select>
          </Field>
        )}
        {aluno && (acomps.dados ?? []).length > 0 && <p className="muted">Profissional responsável pelo acompanhamento: <strong>{(acomps.dados ?? []).find((a) => a.id === acompanhamentoId)?.responsavel?.nome ?? "Não informado"}</strong></p>}
      </Card>
    </>
  );
}

export function Etapa2({ form, set, perfil, equipe }) {
  return (
    <Card titulo="Dados da consulta realizada">
      <div className="form-grid tres">
        <Field rotulo="Data do atendimento" obrigatorio>
          <input type="date" value={form.data} onChange={(e) => set({ data: e.target.value })} max={hojeISO()} />
        </Field>
        <Field rotulo="Hora de início" obrigatorio>
          <input type="time" value={form.hora} onChange={(e) => set({ hora: e.target.value })} />
        </Field>
        <Field rotulo="Duração (minutos)">
          <input type="number" min="1" max="600" value={form.duracao} onChange={(e) => set({ duracao: e.target.value })} />
        </Field>
        <Field rotulo="Modalidade" obrigatorio>
          <select value={form.modalidade} onChange={(e) => set({ modalidade: e.target.value })}>
            {Object.entries(MODALIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        {perfil.papel !== "atendente" && (
          <Field rotulo="Profissional que realizou o atendimento" obrigatorio className="col-2">
            <select value={form.atendenteId} onChange={(e) => set({ atendenteId: e.target.value })}>
              {equipe.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </Field>
        )}
        <Field rotulo="Demanda específica" className="col-3">
          <textarea rows={3} value={form.demanda} onChange={(e) => set({ demanda: e.target.value })} maxLength={5000} />
        </Field>
        <Field rotulo="Outras demandas" className="col-3">
          <textarea rows={3} value={form.outras} onChange={(e) => set({ outras: e.target.value })} maxLength={5000} />
        </Field>
      </div>
    </Card>
  );
}

export function Etapa3({ form, set, opcoes }) {
  const alternar = (campo, id, valorInicial) => {
    const copia = { ...form[campo] };
    if (id in copia) delete copia[id];
    else copia[id] = valorInicial;
    set({ [campo]: copia });
  };
  return (
    <>
      <Card titulo="Registro do atendimento">
        <fieldset className="chips">
          <legend>Temas trabalhados <small className="muted">(escolha um ou mais)</small></legend>
          {opcoes.temas.map((t) => (
            <button type="button" key={t.id} className={form.temaIds.includes(t.id) ? "chip ativo" : "chip"} aria-pressed={form.temaIds.includes(t.id)}
              onClick={() => set({ temaIds: form.temaIds.includes(t.id) ? form.temaIds.filter((id) => id !== t.id) : [...form.temaIds, t.id] })}>{t.nome}</button>
          ))}
          {!opcoes.temas.length && <p className="muted">Nenhum tema cadastrado.</p>}
        </fieldset>
        <Field rotulo="Resumo do atendimento">
          <textarea rows={5} value={form.resumo} onChange={(e) => set({ resumo: e.target.value })} maxLength={20000} />
        </Field>
        <Field rotulo="Observações">
          <textarea rows={3} value={form.observacoes} onChange={(e) => set({ observacoes: e.target.value })} maxLength={5000} />
        </Field>
      </Card>
      <Card titulo="Intervenções realizadas">
        <div className="lista-marcar">
          {opcoes.intervencoes.map((i) => (
            <div key={i.id} className="item-marcar">
              <label><input type="checkbox" checked={i.id in form.intervencoes} onChange={() => alternar("intervencoes", i.id, "")} /> {i.nome}</label>
              {i.id in form.intervencoes && (
                <input placeholder="Como foi aplicada (opcional)" value={form.intervencoes[i.id]} maxLength={2000}
                  onChange={(e) => set({ intervencoes: { ...form.intervencoes, [i.id]: e.target.value } })} />
              )}
            </div>
          ))}
          {!opcoes.intervencoes.length && <p className="muted">Nenhuma intervenção cadastrada.</p>}
        </div>
      </Card>
      <Card titulo="Materiais utilizados">
        <div className="lista-marcar">
          {opcoes.materiais.map((m) => (
            <div key={m.id} className="item-marcar">
              <label><input type="checkbox" checked={m.id in form.materiais} onChange={() => alternar("materiais", m.id, "aplicado_na_sessao")} /> {m.nome}</label>
              {m.id in form.materiais && (
                <select value={form.materiais[m.id]} onChange={(e) => set({ materiais: { ...form.materiais, [m.id]: e.target.value } })}>
                  {Object.entries(FORMA_USO_MATERIAL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              )}
            </div>
          ))}
          {!opcoes.materiais.length && <p className="muted">Nenhum material cadastrado.</p>}
        </div>
      </Card>
    </>
  );
}

export function Etapa4({ form, set, aluno, opcoes }) {
  const nomesTemas = opcoes.temas.filter((t) => form.temaIds.includes(t.id)).map((t) => t.nome).join(", ");
  const setEnc = (i, campo, valor) =>
    set({ encaminhamentos: form.encaminhamentos.map((e, j) => (j === i ? { ...e, [campo]: valor } : e)) });
  return (
    <>
      <Card titulo="Retorno e encaminhamentos">
        <fieldset className="chips">
          <legend>O aluno precisa de um retorno?</legend>
          {[["Sim", true], ["Não", false]].map(([rotulo, valor]) => (
            <button type="button" key={rotulo} className={form.precisaRetorno === valor ? "chip ativo" : "chip"} aria-pressed={form.precisaRetorno === valor}
              onClick={() => set({ precisaRetorno: valor, retornoCombinado: valor ? form.retornoCombinado : null })}>{rotulo}</button>
          ))}
        </fieldset>
        {form.precisaRetorno === true && <>
          <fieldset className="chips">
            <legend>A próxima consulta já foi combinada com o aluno?</legend>
            {[["Sim, data confirmada", true], ["Não, precisamos combinar", false]].map(([rotulo, valor]) => (
              <button type="button" key={rotulo} className={form.retornoCombinado === valor ? "chip ativo" : "chip"} aria-pressed={form.retornoCombinado === valor} onClick={() => set({ retornoCombinado: valor })}>{rotulo}</button>
            ))}
          </fieldset>
          {form.retornoCombinado === true && <div className="form-grid tres">
            <Field rotulo="Data do retorno" obrigatorio><input type="date" min={form.data} value={form.retornoData} onChange={(e) => set({ retornoData: e.target.value })} /></Field>
            <Field rotulo="Horário" obrigatorio><input type="time" value={form.retornoHora} onChange={(e) => set({ retornoHora: e.target.value })} /></Field>
            <Field rotulo="Modalidade" obrigatorio><select value={form.retornoModalidade} onChange={(e) => set({ retornoModalidade: e.target.value })}>{Object.entries(MODALIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          </div>}
          {form.retornoCombinado === false && <Aviso tipo="info">Agendamento com retorno, mas sem data confirmada. A pendência ficará com o profissional que realizou este atendimento.</Aviso>}
        </>}
        {form.precisaRetorno === false && <Aviso tipo="info">Nenhuma pendência de retorno será criada. O retorno fica encerrado.</Aviso>}
        <h3 className="subtitulo">Encaminhamentos</h3>
        {form.encaminhamentos.map((e, i) => (
          <div className="form-grid linha-enc" key={i}>
            <Field rotulo="Destino"><input value={e.destino} maxLength={300} onChange={(ev) => setEnc(i, "destino", ev.target.value)} /></Field>
            <Field rotulo="Motivo"><input value={e.motivo} maxLength={2000} onChange={(ev) => setEnc(i, "motivo", ev.target.value)} /></Field>
            <button type="button" className="btn-icone" aria-label="Remover encaminhamento" onClick={() => set({ encaminhamentos: form.encaminhamentos.filter((_, j) => j !== i) })}>
              <Icon nome="trash" tamanho={18} />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-secundario" onClick={() => set({ encaminhamentos: [...form.encaminhamentos, { destino: "", motivo: "" }] })}>
          <Icon nome="plus" tamanho={16} /> Adicionar encaminhamento
        </button>
      </Card>
      <Card titulo="Revisão">
        <dl className="lista-dados">
          <dt>Aluno</dt><dd>{aluno?.nome}</dd>
          <dt>Data e hora</dt><dd>{fmtDataISO(form.data)} às {form.hora}</dd>
          <dt>Modalidade</dt><dd>{MODALIDADE[form.modalidade]}</dd>
          <dt>Situação</dt><dd>Realizado</dd>
          <dt>Temas</dt><dd>{nomesTemas || "—"}</dd>
          <dt>Intervenções</dt><dd>{Object.keys(form.intervencoes).length}</dd>
          <dt>Materiais</dt><dd>{Object.keys(form.materiais).length}</dd>
          <dt>Retorno</dt><dd>{form.precisaRetorno == null ? "Não informado" : !form.precisaRetorno ? "Encerrado" : form.retornoCombinado ? "Agendado" : form.retornoCombinado === false ? "Pendente" : "A definir"}</dd>
        </dl>
      </Card>
    </>
  );
}

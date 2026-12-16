import { useEffect, useRef, useState } from "react";
import { Card, Field, Badge, Aviso } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import { buscarAlunosParaAtendimento } from "../../services/alunoService";
import { iniciarAcompanhamento } from "../../services/atendimentoService";
import { useAsync } from "../../lib/useAsync";
import { fmtData, fmtHora, fmtDataISO, hojeISO } from "../../lib/format";
import { mensagemErro } from "../../lib/erros";
import { MODALIDADE, FORMA_USO_MATERIAL, SITUACAO_ALUNO } from "../../lib/rotulos";
import { calcularDuracaoMinutos, formatarDuracaoMinutos } from "../../lib/horario";

function BuscaAluno({ onSelecionar }) {
  const [termo, setTermo] = useState("");
  const [aplicado, setAplicado] = useState("");
  const [aberto, setAberto] = useState(false);
  const caixaRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => setAplicado(termo.trim()), 300);
    return () => clearTimeout(t);
  }, [termo]);

  useEffect(() => {
    if (!aberto) return undefined;
    const fecharAoClicarFora = (evento) => {
      if (!caixaRef.current?.contains(evento.target)) setAberto(false);
    };
    document.addEventListener("pointerdown", fecharAoClicarFora);
    return () => document.removeEventListener("pointerdown", fecharAoClicarFora);
  }, [aberto]);

  const { dados, erro, carregando } = useAsync(
    () => {
      if (!aberto || (aplicado.length > 0 && aplicado.length < 2)) return Promise.resolve([]);
      return buscarAlunosParaAtendimento(aplicado);
    },
    `${aberto}:${aplicado}`,
  );

  const atualizando = aplicado !== termo.trim();

  function selecionar(aluno) {
    setAberto(false);
    setTermo("");
    onSelecionar(aluno);
  }

  return (
    <div className="busca-aluno" ref={caixaRef}>
      <div className="busca">
        <Icon nome="search" tamanho={18} />
        <input
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          onFocus={() => setAberto(true)}
          onClick={() => setAberto(true)}
          onKeyDown={(e) => { if (e.key === "Escape") setAberto(false); }}
          placeholder="Buscar por nome ou matrícula…"
          aria-label="Buscar aluno"
          aria-expanded={aberto}
          aria-controls="sugestoes-alunos"
          autoComplete="off"
          maxLength={100}
        />
      </div>

      {aberto && (
        <ul className="resultados resultados-dropdown" id="sugestoes-alunos">
          {atualizando || carregando ? (
            <li className="vazio">Buscando alunos…</li>
          ) : aplicado.length === 1 ? (
            <li className="vazio">Digite pelo menos 2 caracteres para filtrar.</li>
          ) : erro ? (
            <li className="vazio">{mensagemErro(erro)}</li>
          ) : dados?.length ? (
            dados.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => selecionar(a)}>
                  <strong>{a.nome}</strong>
                  <small>{a.matricula ? `Matrícula ${a.matricula}` : "Sem matrícula"}{a.curso ? ` · ${a.curso}` : ""}</small>
                  <Badge tom={(SITUACAO_ALUNO[a.situacao] ?? SITUACAO_ALUNO.sem_acompanhamento).tom}>
                    {(SITUACAO_ALUNO[a.situacao] ?? SITUACAO_ALUNO.sem_acompanhamento).rotulo}
                  </Badge>
                </button>
              </li>
            ))
          ) : (
            <li className="vazio">
              {aplicado ? "Nenhum aluno encontrado. Cadastre-o em Alunos antes de registrar o atendimento." : "Nenhum aluno disponível para este perfil."}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function NovoAcompanhamento({ alunoId, opcoes, membro, atendentes, onCriado }) {
  const [f, setF] = useState({ poloId: membro?.polo_id ? String(membro.polo_id) : "", canalId: "", queixa: "", responsavelId: membro?.papel === "atendente" ? membro.id : "" });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function criar() {
    const responsavelId = membro?.papel === "atendente" ? membro.id : f.responsavelId;
    if (!responsavelId) {
      setErro("Selecione um atendente responsável.");
      return;
    }
    setSalvando(true);
    setErro("");
    try {
      const novo = await iniciarAcompanhamento({ alunoId, ...f, responsavelId }, membro);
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
        {membro?.papel !== "atendente" && <Field rotulo="Atendente responsável" obrigatorio>
          <select value={f.responsavelId} onChange={set("responsavelId")}>
            <option value="">Selecione…</option>
            {atendentes.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </Field>}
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
      <button type="button" className="btn btn-primario" disabled={!f.poloId || salvando || (membro?.papel !== "atendente" && !f.responsavelId)} onClick={criar}>
        {salvando ? "Criando…" : "Iniciar acompanhamento"}
      </button>
    </div>
  );
}

export function Etapa1({ set, aluno, trocarAluno, opcoes, perfil, atendentes, agendando, acomps, acompanhamentoId, recarregarAcomps,
  responsavelFiltro, setResponsavelFiltro, acompsDoResponsavel, selecionarAcompanhamento }) {
  return (
    <>
      <Card titulo="Identificação do aluno">
        <p className="muted">Selecione o aluno para registrar o atendimento.</p>
        {agendando && perfil.papel === "administrador" && <Field rotulo="Começar pela pessoa responsável (opcional)">
          <select value={responsavelFiltro} onChange={(e) => setResponsavelFiltro(e.target.value)}>
            <option value="">Selecionar aluno primeiro</option>
            {atendentes.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </Field>}
        {agendando && responsavelFiltro && <Field rotulo="Aluno e acompanhamento ativo" obrigatorio>
          <select value={acompanhamentoId} onChange={(e) => selecionarAcompanhamento((acompsDoResponsavel.dados ?? []).find((a) => a.id === e.target.value))}>
            <option value="">Selecione…</option>
            {(acompsDoResponsavel.dados ?? []).map((a) => <option key={a.id} value={a.id}>{a.aluno?.nome_social || a.aluno?.nome || "Aluno"}</option>)}
          </select>
        </Field>}
        {agendando && responsavelFiltro && acompsDoResponsavel.carregando && <p className="muted">Carregando alunos…</p>}
        {agendando && responsavelFiltro && !acompsDoResponsavel.carregando && !(acompsDoResponsavel.dados ?? []).length && <Aviso>Esta pessoa não possui acompanhamentos ativos.</Aviso>}
        {(!agendando || !responsavelFiltro) && !aluno ? (
          <BuscaAluno onSelecionar={(a) => set({ aluno: a, trocou: false, acompanhamentoId: "" })} />
        ) : (!agendando || !responsavelFiltro) && (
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
          <NovoAcompanhamento alunoId={aluno.id} opcoes={opcoes} membro={perfil} atendentes={atendentes} onCriado={recarregarAcomps} />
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
          <input type="time" value={form.horaInicio} onChange={(e) => set({ horaInicio: e.target.value })} />
        </Field>
        <Field rotulo="Hora de fim" obrigatorio>
          <input type="time" min={form.horaInicio || undefined} value={form.horaFim} onChange={(e) => set({ horaFim: e.target.value })} />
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

export function Etapa4({ form, set, aluno, opcoes, retornoExistente }) {
  const nomesTemas = opcoes.temas.filter((t) => form.temaIds.includes(t.id)).map((t) => t.nome).join(", ");
  const duracaoMinutos = calcularDuracaoMinutos(form.horaInicio, form.horaFim);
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
          {retornoExistente && <Aviso tipo="info">Já existe uma consulta de retorno agendada para {fmtData(retornoExistente.inicio)} às {fmtHora(retornoExistente.inicio)}. Nenhum novo agendamento será criado.</Aviso>}
          {!retornoExistente && <fieldset className="chips">
            <legend>A próxima consulta já foi combinada com o aluno?</legend>
            {[["Sim, data confirmada", true], ["Não, precisamos combinar", false]].map(([rotulo, valor]) => (
              <button type="button" key={rotulo} className={form.retornoCombinado === valor ? "chip ativo" : "chip"} aria-pressed={form.retornoCombinado === valor} onClick={() => set({ retornoCombinado: valor })}>{rotulo}</button>
            ))}
          </fieldset>}
          {!retornoExistente && form.retornoCombinado === true && <div className="form-grid tres">
            <Field rotulo="Data do retorno" obrigatorio><input type="date" min={form.data} value={form.retornoData} onChange={(e) => set({ retornoData: e.target.value })} /></Field>
            <Field rotulo="Horário" obrigatorio><input type="time" value={form.retornoHora} onChange={(e) => set({ retornoHora: e.target.value })} /></Field>
            <Field rotulo="Modalidade" obrigatorio><select value={form.retornoModalidade} onChange={(e) => set({ retornoModalidade: e.target.value })}>{Object.entries(MODALIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          </div>}
          {!retornoExistente && form.retornoCombinado === false && <Aviso tipo="info">Agendamento com retorno, mas sem data confirmada. A pendência ficará com o profissional que realizou este atendimento.</Aviso>}
        </>}
        {form.precisaRetorno === false && !retornoExistente && <Aviso tipo="info">Nenhuma pendência de retorno será criada. Como não há mais consultas, o acompanhamento será encerrado e o aluno aparecerá como "finalizado".</Aviso>}
        {form.precisaRetorno === false && retornoExistente && <Aviso tipo="info">Há uma consulta já agendada para {fmtData(retornoExistente.inicio)}; o acompanhamento continuará ativo até ela acontecer.</Aviso>}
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
          <dt>Data</dt><dd>{fmtDataISO(form.data)}</dd>
          <dt>Horário</dt><dd>{form.horaInicio || "—"} às {form.horaFim || "—"}</dd>
          <dt>Duração</dt><dd>{formatarDuracaoMinutos(duracaoMinutos)}</dd>
          <dt>Modalidade</dt><dd>{MODALIDADE[form.modalidade]}</dd>
          <dt>Situação</dt><dd>Realizado</dd>
          <dt>Temas</dt><dd>{nomesTemas || "—"}</dd>
          <dt>Intervenções</dt><dd>{Object.keys(form.intervencoes).length}</dd>
          <dt>Materiais</dt><dd>{Object.keys(form.materiais).length}</dd>
          <dt>Retorno</dt><dd>{form.precisaRetorno == null ? "Não informado" : !form.precisaRetorno ? "Encerrado" : form.retornoCombinado || retornoExistente ? "Agendado" : form.retornoCombinado === false ? "Pendente" : "A definir"}</dd>
        </dl>
      </Card>
    </>
  );
}

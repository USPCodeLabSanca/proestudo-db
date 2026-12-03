import { useState } from "react";
import { PageHeader, Card, Field, Aviso } from "../../components/ui/Ui";
import Icon from "../../components/ui/Icon";
import { useAuth } from "../../contexts/useAuth";
import { useAsync } from "../../lib/useAsync";
import { api } from "../../lib/api";
import { mensagemErro } from "../../lib/erros";
import { STATUS_ATENDIMENTO } from "../../lib/rotulos";
import { carregarOpcoes, listarEquipe } from "../../services/atendimentoService";

function Relatorios() {
  const { perfil } = useAuth();
  const ehAdmin = perfil.papel === "administrador";
  const [f, setF] = useState({ de: "", ate: "", polo_id: "", status: "", atendente_id: "" });
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState("");
  const polos = useAsync(carregarOpcoes, "opcoes").dados?.polos ?? [];
  const equipe = useAsync(listarEquipe, "equipe").dados ?? [];
  const mudar = (campo) => (e) => setF((x) => ({ ...x, [campo]: e.target.value }));

  async function baixar() {
    if (baixando) return;
    setBaixando(true);
    setErro("");
    try {
      const arquivo = await api.baixar("/relatorios/atendimentos.csv", f);
      const url = URL.createObjectURL(arquivo);
      const link = document.createElement("a");
      link.href = url;
      link.download = `atendimentos${f.de ? `_${f.de}` : ""}${f.ate ? `_a_${f.ate}` : ""}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setBaixando(false);
    }
  }

  return (
    <>
      <PageHeader caminho={["Relatórios"]} titulo="Relatórios" subtitulo="Exporte os atendimentos em CSV para abrir no Excel ou no Planilhas Google." />
      <Card titulo="Atendimentos">
        <div className="form-grid tres">
          <Field rotulo="De"><input type="date" value={f.de} onChange={mudar("de")} max={f.ate || undefined} /></Field>
          <Field rotulo="Até"><input type="date" value={f.ate} onChange={mudar("ate")} min={f.de || undefined} /></Field>
          <Field rotulo="Status">
            <select value={f.status} onChange={mudar("status")}>
              <option value="">Todos</option>
              {Object.entries(STATUS_ATENDIMENTO).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
            </select>
          </Field>
          {ehAdmin && <>
            <Field rotulo="Polo">
              <select value={f.polo_id} onChange={mudar("polo_id")}>
                <option value="">Todos</option>
                {polos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </Field>
            <Field rotulo="Atendente">
              <select value={f.atendente_id} onChange={mudar("atendente_id")}>
                <option value="">Todos</option>
                {equipe.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            </Field>
          </>}
        </div>
        <Aviso tipo="info">{ehAdmin ? "O arquivo traz os atendimentos de todos os atendentes que atendem aos filtros." : "O arquivo traz apenas os seus atendimentos."} Limite de 5.000 linhas por arquivo; o arquivo contém dados de alunos, então guarde-o com cuidado. Cada exportação fica registrada.</Aviso>
        <Aviso>{erro}</Aviso>
        <div className="acoes-wizard">
          <span />
          <button type="button" className="btn btn-primario" onClick={baixar} disabled={baixando}>
            <Icon nome="check" tamanho={16} /> {baixando ? "Gerando…" : "Baixar CSV"}
          </button>
        </div>
      </Card>
    </>
  );
}

export default Relatorios;
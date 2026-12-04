import { useEffect } from "react";
import { Link } from "react-router-dom";
import Icon from "./Icon";

export function PageHeader({ caminho = [], titulo, subtitulo, acao }) {
  return (
    <header className="page-header">
      <nav className="breadcrumb" aria-label="Você está em">
        <Link to="/visaogeral" aria-label="Início"><Icon nome="home" tamanho={18} /></Link>
        <span>ProEstudo</span>
        {caminho.map((c) => (
          <span key={c} className="breadcrumb-item">
            <Icon nome="right" tamanho={14} /> {c}
          </span>
        ))}
      </nav>
      <div className="page-header-linha">
        <div>
          <h1>{titulo}</h1>
          {subtitulo && <p className="page-subtitulo">{subtitulo}</p>}
        </div>
        {acao}
      </div>
    </header>
  );
}

export function StatCard({ icone, rotulo, valor, tom = "verde" }) {
  return (
    <div className="stat-card">
      <div className={`stat-icone tom-${tom}`}><Icon nome={icone} tamanho={26} /></div>
      <div>
        <span className="stat-rotulo">{rotulo}</span>
        <strong className="stat-valor">{valor == null ? "—" : valor.toLocaleString("pt-BR")}</strong>
      </div>
    </div>
  );
}

export const Badge = ({ tom = "cinza", children }) => <span className={`badge badge-${tom}`}>{children}</span>;

export const Card = ({ titulo, children, className = "" }) => (
  <section className={`card ${className}`}>
    {titulo && <h2 className="card-titulo">{titulo}</h2>}
    {children}
  </section>
);

export const Field = ({ rotulo, obrigatorio, children, className = "" }) => (
  <label className={`field ${className}`}>
    <span>{rotulo}{obrigatorio && " *"}</span>
    {children}
  </label>
);

export const Aviso = ({ tipo = "erro", children }) =>
  children ? <p className={`aviso aviso-${tipo}`} role={tipo === "erro" ? "alert" : "status"}>{children}</p> : null;

function paginasVisiveis(atual, total) {
  const set = new Set([1, total, atual - 1, atual, atual + 1].filter((p) => p >= 1 && p <= total));
  const lista = [];
  [...set].sort((a, b) => a - b).forEach((p, i, arr) => {
    if (i && p - arr[i - 1] > 1) lista.push("…" + p);
    lista.push(p);
  });
  return lista;
}

export function Rodape({ pagina, total, limite, onChange, item = "registros" }) {
  const totalPaginas = Math.max(1, Math.ceil(total / limite));
  const de = total ? (pagina - 1) * limite + 1 : 0;
  const ate = Math.min(pagina * limite, total);
  return (
    <div className="rodape-tabela">
      <span>Mostrando <b>{de}–{ate}</b> de {total.toLocaleString("pt-BR")} {item}</span>
      <div className="paginacao">
        <button type="button" disabled={pagina <= 1} onClick={() => onChange(pagina - 1)} aria-label="Página anterior">
          <Icon nome="left" tamanho={16} />
        </button>
        {paginasVisiveis(pagina, totalPaginas).map((p) =>
          typeof p === "string" ? <span key={p} className="reticencias">…</span> : (
            <button key={p} type="button" className={p === pagina ? "ativa" : ""} onClick={() => onChange(p)}>{p}</button>
          ),
        )}
        <button type="button" disabled={pagina >= totalPaginas} onClick={() => onChange(pagina + 1)} aria-label="Próxima página">
          <Icon nome="right" tamanho={16} />
        </button>
      </div>
    </div>
  );
}

export function Modal({ titulo, onClose, children }) {
  useEffect(() => {
    const fechar = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [onClose]);
  return (
    <div className="modal-fundo" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="modal-topo">
          <h2>{titulo}</h2>
          <button type="button" className="btn-icone" onClick={onClose} aria-label="Fechar"><Icon nome="close" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Janela de confirmação para ações que não podem ser desfeitas. */
export function Confirmar({ titulo, children, rotuloConfirmar = "Confirmar", perigo = false, ocupado = false, erro = "", onConfirmar, onClose }) {
  return (
    <Modal titulo={titulo} onClose={onClose}>
      <div className="form-grid">
        <div className="col-2">{children}<Aviso>{erro}</Aviso></div>
        <div className="modal-acoes col-2">
          <button type="button" className="btn btn-secundario" onClick={onClose} disabled={ocupado}>Cancelar</button>
          <button type="button" className={perigo ? "btn btn-perigo" : "btn btn-primario"} onClick={onConfirmar} disabled={ocupado}>
            {ocupado ? "Aguarde…" : rotuloConfirmar}
          </button>
        </div>
      </div>
    </Modal>
  );
}
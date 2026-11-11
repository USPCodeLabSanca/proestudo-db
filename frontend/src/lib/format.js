const TZ = "America/Sao_Paulo";

// timestamp ISO → "28/10/2026"
export const fmtData = (iso) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ }) : "—");

// timestamp ISO → "14:30"
export const fmtHora = (iso) =>
  iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }) : "—";

// data pura ("2026-10-28") → "28/10/2026"
export const fmtDataISO = (d) => (d ? d.split("-").reverse().join("/") : "—");

// Hoje em Brasília no formato AAAA-MM-DD
export const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });

// timestamp ISO → "AAAA-MM-DD" em Brasília
export const diaBR = (iso) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ });

// "AAAA-MM-DD" + n dias
export function deslocarDia(dataISO, n) {
  const d = new Date(`${dataISO}T12:00:00-03:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("sv-SE", { timeZone: TZ });
}

// minúsculas e sem acentos, para busca
export const normalizar = (s = "") => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export const iniciais = (nome = "") =>
  nome.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

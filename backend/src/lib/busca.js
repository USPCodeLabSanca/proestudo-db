// Prepara o texto digitado na busca: sem acento, minúsculo e sem caracteres que quebram o filtro .or() do PostgREST.
export function termoBusca(texto = "") {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[,()*%\\:"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const TZ = "America/Sao_Paulo";
export const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });

// "AAAA-MM-DD" → início daquele dia em Brasília (sem horário de verão desde 2019)
export const inicioDoDia = (data) => `${data}T00:00:00-03:00`;

export function diaSeguinte(data) {
  const d = new Date(`${data}T12:00:00-03:00`);
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("sv-SE", { timeZone: TZ });
}

export function deslocarDia(data, n) {
  const d = new Date(`${data}T12:00:00-03:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("sv-SE", { timeZone: TZ });
}

export const inicioDoMes = () => `${hojeISO().slice(0, 7)}-01T00:00:00-03:00`;

export function inicioDoProximoMes() {
  const [ano, mes] = hojeISO().split("-").map(Number);
  const prox = mes === 12 ? `${ano + 1}-01` : `${ano}-${String(mes + 1).padStart(2, "0")}`;
  return `${prox}-01T00:00:00-03:00`;
}

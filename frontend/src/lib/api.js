import { supabase } from "./supabase";

// A API é servida no mesmo host em /api/v1. O login continua no Supabase Auth;
// o token da sessão é enviado em cada chamada e o back-end o valida.
const BASE = "/api/v1";

export class ApiError extends Error {
  constructor(status, codigo, mensagem, detalhes) {
    super(mensagem);
    this.name = "ApiError";
    this.status = status;
    this.code = codigo; // useAsync registra só o código no console
    this.codigo = codigo;
    this.mensagem = mensagem;
    this.detalhes = detalhes;
  }
}

async function requisitar(metodo, caminho, { query, corpo } = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new ApiError(401, "NAO_AUTENTICADO", "Sua sessão expirou. Entre novamente.");

  const parametros = new URLSearchParams();
  for (const [chave, valor] of Object.entries(query ?? {})) {
    if (valor !== undefined && valor !== null && valor !== "") parametros.set(chave, String(valor));
  }
  const texto = parametros.toString();

  let resposta;
  try {
    resposta = await fetch(`${BASE}${caminho}${texto ? `?${texto}` : ""}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${token}`, ...(corpo !== undefined && { "Content-Type": "application/json" }) },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new ApiError(0, "SEM_CONEXAO", "Não foi possível falar com o servidor. Verifique sua conexão e se o back-end está no ar.");
  }

  if (resposta.status === 204) return null;
  const json = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const e = json?.erro;
    const mensagemGateway = [502, 503, 504].includes(resposta.status)
      ? "O Vite não conseguiu obter uma resposta válida do backend. Confira se o servidor da API continua ativo e verifique o terminal do backend."
      : "Não foi possível concluir a operação.";
    throw new ApiError(
      resposta.status,
      e?.codigo ?? ([502, 503, 504].includes(resposta.status) ? "ERRO_GATEWAY" : "ERRO"),
      e?.mensagem ?? mensagemGateway,
      e?.detalhes,
    );
  }
  return json;
}

export const api = {
  get: (caminho, query) => requisitar("GET", caminho, { query }),
  post: (caminho, corpo) => requisitar("POST", caminho, { corpo: corpo ?? {} }),
  put: (caminho, corpo) => requisitar("PUT", caminho, { corpo }),
  patch: (caminho, corpo) => requisitar("PATCH", caminho, { corpo }),
  delete: (caminho) => requisitar("DELETE", caminho),
};

// 404 vira null (ex.: aluno que não existe ou que você não pode ver)
export const ouNulo = (promessa) =>
  promessa.catch((e) => {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  });
import { unwrap } from "./db.js";

/** Retorna todos os acompanhamentos atribuídos ao atendente atual.
 * Supervisão/administração não recebem filtro; o RLS permanece como autoridade final.
 */
export async function acompanhamentosDoUsuario(req) {
  if (req.user.papel !== "atendente") return null;
  const ids = [];
  for (let inicio = 0; ; inicio += 1000) {
    const linhas = unwrap(await req.db.from("acompanhamento").select("id")
      .eq("responsavel_id", req.user.id).order("id").range(inicio, inicio + 999));
    ids.push(...linhas.map(({ id }) => id));
    if (linhas.length < 1000) return ids;
  }
}

export async function aplicarEscopoAtendente(req, consulta, coluna = "acompanhamento_id") {
  const ids = await acompanhamentosDoUsuario(req);
  if (ids === null) return consulta;
  return ids.length ? consulta.in(coluna, ids) : consulta.in(coluna, ["00000000-0000-0000-0000-000000000000"]);
}

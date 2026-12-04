export class HttpError extends Error {
  constructor(status, message, codigo = "ERRO", detalhes) {
    super(message);
    this.status = status;
    this.codigo = codigo;
    this.detalhes = detalhes;
  }
}
export const badRequest = (m = "Requisição inválida", codigo = "REQUISICAO_INVALIDA") => new HttpError(400, m, codigo);
export const unauthorized = (m = "Não autenticado") => new HttpError(401, m, "NAO_AUTENTICADO");
export const forbidden = (m = "Sem permissão para esta ação") => new HttpError(403, m, "SEM_PERMISSAO");
// Registro fora do alcance do usuário (RLS) aparece como 404: não revela que existe.
export const notFound = (m = "Registro não encontrado") => new HttpError(404, m, "NAO_ENCONTRADO");
export const conflict = (m, codigo = "CONFLITO", detalhes) => new HttpError(409, m, codigo, detalhes);
export const unprocessable = (m, codigo = "REGRA_DE_NEGOCIO") => new HttpError(422, m, codigo);

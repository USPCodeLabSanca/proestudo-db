import { HttpError } from "./errors.js";

const formatar = (onde, issues) => issues.map((i) => ({ campo: [onde, ...i.path].join("."), mensagem: i.message }));

export function parse(schema, dados, onde = "body") {
  const r = schema.safeParse(dados ?? {});
  if (!r.success) throw new HttpError(422, "Dados inválidos", "VALIDACAO", formatar(onde, r.error.issues));
  return r.data;
}

// Resultado em req.valid.{params,query,body} (no Express 5, req.query é somente leitura).
export const validate = (schemas) => (req, _res, next) => {
  try {
    req.valid = {};
    const problemas = [];
    for (const parte of ["params", "query", "body"]) {
      if (!schemas[parte]) continue;
      const r = schemas[parte].safeParse(req[parte] ?? {});
      if (r.success) req.valid[parte] = r.data;
      else problemas.push(...formatar(parte, r.error.issues));
    }
    if (problemas.length) throw new HttpError(422, "Dados inválidos", "VALIDACAO", problemas);
    next();
  } catch (e) {
    next(e);
  }
};

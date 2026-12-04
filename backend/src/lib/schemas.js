import { z } from "zod";

export const uuid = z.string().uuid();
export const intId = z.coerce.number().int().positive();
export const idParam = z.object({ id: uuid });
export const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD");
export const dataHora = z.string().datetime({ offset: true });
export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const textoObrig = (max = 200) => z.string().trim().min(1).max(max);
// texto opcional: "" vira null
export const texto = (max = 5000) =>
  z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullish();
export const paginacao = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});
export const intervaloDe = ({ pagina, limite }) => [(pagina - 1) * limite, pagina * limite - 1];
export const MODALIDADE = z.enum(["presencial", "remoto"]);

export const alunoSchema = z
  .object({
    nome: textoObrig(200),
    nome_social: texto(200),
    email: emailSchema,
    data_nascimento: dataISO.nullish(),
  })
  .strict();

export const vinculoSchema = z
  .object({
    curso_id: intId,
    matricula: texto(50),
    ano_ingresso: z.number().int().min(1970).max(new Date().getFullYear() + 1).nullish(),
    forma_ingresso_id: intId.nullish(),
    veio_transferencia: z.boolean().nullish(),
    cursou_outra_graduacao: z.boolean().nullish(),
  })
  .strict();

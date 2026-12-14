import "dotenv/config";
import { z } from "zod";

const textoOpcional = z.preprocess((valor) => valor === "" ? undefined : valor, z.string().min(1).optional());
const urlOpcional = z.preprocess((valor) => valor === "" ? undefined : valor, z.string().url().optional());
const emailOpcional = z.preprocess((valor) => valor === "" ? undefined : valor, z.string().email().optional());

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().default(3333),
  CORS_ORIGINS: z.string().min(1).transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean)),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(20),
  // Só para criar contas de login da equipe (lib/authAdmin.js). Nunca vai para o frontend nem para ZIPs.
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  FRONT_URL: urlOpcional,
  BREVO_API_KEY: textoOpcional,
  BREVO_SENDER_EMAIL: emailOpcional,
  BREVO_SENDER_NAME: textoOpcional,
  // Login PostgreSQL dedicado, com acesso somente à outbox (nunca service_role).
  OUTBOX_DATABASE_URL: textoOpcional,
});

const lido = schema.safeParse(process.env);
if (!lido.success) {
  console.error("Variáveis de ambiente inválidas:", lido.error.flatten().fieldErrors);
  process.exit(1);
}
export const config = lido.data;

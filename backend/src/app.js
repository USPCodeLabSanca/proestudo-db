import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { config } from "./config.js";
import routes from "./routes/index.js";
import { tratarErros, rotaNaoEncontrada } from "./middleware/error.js";
import { instrumentarRequisicao } from "./lib/diagnosticoPerformance.js";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", config.TRUST_PROXY);

app.use(instrumentarRequisicao);
app.use(helmet());
app.use(cors({
  origin: config.CORS_ORIGINS,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Authorization", "Content-Type"],
  maxAge: 600,
}));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: "draft-7", legacyHeaders: false }));

// Diagnóstico temporário do POST de atendimento: ajuda a diferenciar erro da API
// de uma conexão interrompida entre o Vite e o backend (502 no navegador).
app.use((req, res, next) => {
  if (config.NODE_ENV !== "development" || req.method !== "POST" || req.path !== "/api/v1/atendimentos") return next();
  const iniciadoEm = Date.now();
  let respostaFinalizada = false;
  console.info("[ATENDIMENTO_HTTP_RECEBIDO]", { metodo: req.method, rota: req.path });
  res.once("finish", () => {
    respostaFinalizada = true;
    console.info("[ATENDIMENTO_HTTP_FINALIZADO]", { status: res.statusCode, duracaoMs: Date.now() - iniciadoEm });
  });
  res.once("close", () => {
    if (!respostaFinalizada) {
      console.error("[ATENDIMENTO_HTTP_CONEXAO_INTERROMPIDA]", { duracaoMs: Date.now() - iniciadoEm });
    }
  });
  next();
});

app.use(express.json({ limit: "100kb" }));
// Respostas com dados pessoais nunca devem ficar em cache
app.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

app.get("/health", (_req, res) => res.json({ status: "ok" }));
// URL e anon key são configuração pública do cliente Auth (nunca service_role).
app.get("/api/public-config", (_req, res) => res.json({ supabaseUrl: config.SUPABASE_URL, supabaseAnonKey: config.SUPABASE_ANON_KEY }));
app.use("/api/v1", routes);

app.use(rotaNaoEncontrada);
app.use(tratarErros);

import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import catalogos from "./catalogos.js";
import equipe from "./equipe.js";
import alunos from "./alunos.js";
import solicitacoes from "./solicitacoes.js";
import acompanhamentos from "./acompanhamentos.js";
import atendimentos from "./atendimentos.js";
import dashboard from "./dashboard.js";
import agenda from "./agenda.js";
import relatorios from "./relatorios.js";
import authConfiguracao from "./authConfiguracao.js";
import confirmacoes from "./confirmacoes.js";
import diagnosticoConfirmacao from "./diagnosticoConfirmacao.js";

const api = Router();
api.use("/auth", authConfiguracao); // aceita apenas a conclusão da configuração pendente
api.use(authenticate); // tudo exige login + cadastro ativo na equipe

api.get("/me", (req, res) => res.json(req.user));
api.use("/catalogos", catalogos);
api.use("/equipe", equipe);
api.use("/alunos", alunos);
api.use("/solicitacoes", solicitacoes);
api.use("/acompanhamentos", acompanhamentos);
api.use("/atendimentos", atendimentos);
api.use("/dashboard", dashboard);
api.use("/agenda", agenda);
api.use("/confirmacoes", confirmacoes);
api.use("/diagnostico/confirmacao", diagnosticoConfirmacao);
api.use("/relatorios", relatorios);

export default api;

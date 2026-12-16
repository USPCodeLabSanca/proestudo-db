import { traduzir } from "./traduzir.js";
import { medirEtapa } from "./diagnosticoPerformance.js";

/**
 * Registra quem acessou o quê (LGPD). Roda antes do handler e falha fechado:
 * se não conseguir gravar o registro, o acesso não acontece.
 * Grava só IDs e nomes de campos, nunca o conteúdo dos dados.
 */
export const auditar = (acao, recurso, idParam = "id") => async (req, _res, next) => {
  const { error } = await medirEtapa(req, "audit_ms", () => req.db.from("log_acesso").insert({
    membro_id: req.user.id,
    acao,
    recurso,
    recurso_id: req.params[idParam] ?? null,
    ip: req.ip ?? null,
    detalhes: {
      metodo: req.method,
      rota: req.baseUrl + (req.route?.path ?? ""),
      campos: req.valid?.body ? Object.keys(req.valid.body) : undefined,
    },
  }));
  if (error) {
    console.error("[AUDITORIA_FALHOU]", {
      codigo: error.code,
      mensagem: error.message,
      acao,
      recurso,
    });
    throw traduzir(error);
  }
  console.log("[AUDITORIA_OK]", { acao, recurso });
  next();
};

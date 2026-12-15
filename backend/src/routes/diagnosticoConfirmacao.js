import { Router } from "express";
import { validate } from "../lib/validate.js";
import { diagnosticarConfirmacao } from "../lib/diagnosticoConfirmacao.js";
import { requireRole } from "../middleware/auth.js";
import { idParam } from "../lib/schemas.js";

const r = Router();

// O router é montado depois de authenticate em routes/index.js. Limita ainda
// o endpoint temporário a atendentes e não grava auditoria.
r.get(
  "/:id",
  requireRole("atendente"),
  validate({ params: idParam }),
  async (req, res) => {
    res.json(await diagnosticarConfirmacao(req, req.valid.params.id));
  },
);

export default r;

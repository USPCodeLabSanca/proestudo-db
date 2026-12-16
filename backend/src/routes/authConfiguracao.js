import { Router } from "express";
import { clientePara } from "../lib/db.js";
import { concluirConfiguracaoSenha } from "../lib/authAdmin.js";
import { unauthorized, forbidden } from "../lib/errors.js";
import { iniciarAutenticacao, iniciarPosAutenticacao, medirEtapa } from "../lib/diagnosticoPerformance.js";

const router = Router();

// Este endpoint precisa aceitar a sessão temporária do convite, mas não libera
// recursos da API até que o marcador confiável do Auth seja atualizado.
router.post("/configurar-senha", async (req, res, next) => {
  try {
    iniciarAutenticacao(req);
    const [esquema, token] = (req.headers.authorization ?? "").split(" ");
    if (esquema?.toLowerCase() !== "bearer" || !token) throw unauthorized();

    const db = clientePara(token, req);
    const { data, error } = await medirEtapa(req, "auth_user_ms", () => db.auth.getUser(token));
    const user = data?.user;
    if (error || !user?.email) throw unauthorized("Sessão inválida ou expirada");
    if (user.app_metadata?.password_configured !== false) {
      throw forbidden("Esta conta não está aguardando configuração de senha.");
    }

    const { data: membro, error: erroMembro } = await medirEtapa(req, "member_lookup_ms", () => db
      .from("membro_equipe")
      .select("id")
      .eq("email", user.email.toLowerCase())
      .eq("ativo", true)
      .maybeSingle());
    if (erroMembro) throw erroMembro;
    if (!membro) throw forbidden("Seu usuário não está ativo na equipe do ProEstudo.");

    iniciarPosAutenticacao(req);
    await concluirConfiguracaoSenha(user.id);
    res.json({ configurado: true });
  } catch (error) {
    next(error);
  }
});

export default router;

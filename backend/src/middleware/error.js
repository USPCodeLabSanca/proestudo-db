import { HttpError } from "../lib/errors.js";

export const rotaNaoEncontrada = (_req, res) =>
  res.status(404).json({ erro: { codigo: "ROTA_NAO_ENCONTRADA", mensagem: "Rota não encontrada" } });

// Nunca devolve stack nem SQL ao cliente. O log traz só códigos (nunca dados de alunos).
export function tratarErros(err, req, res, _next) {
  if (err instanceof HttpError) {
    // Diagnóstico temporário: inclui 4xx, que antes ficavam silenciosos.
    console.error("[HTTP_ERROR]", {
      status: err.status,
      codigo: err.codigo,
      mensagem: err.message,
      metodo: req.method,
      rota: req.originalUrl,
    });
    return res.status(err.status).json({ erro: { codigo: err.codigo, mensagem: err.message, detalhes: err.detalhes } });
  }
  if (err?.type === "entity.parse.failed")
    return res.status(400).json({ erro: { codigo: "JSON_INVALIDO", mensagem: "JSON inválido" } });
  if (err?.type === "entity.too.large")
    return res.status(413).json({ erro: { codigo: "PAYLOAD_GRANDE", mensagem: "Corpo da requisição muito grande" } });

  console.error(JSON.stringify({ nivel: "erro", nome: err?.name, rota: req.path }));
  res.status(500).json({ erro: { codigo: "ERRO_INTERNO", mensagem: "Erro interno" } });
}

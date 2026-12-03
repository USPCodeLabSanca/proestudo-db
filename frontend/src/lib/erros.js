import { ApiError } from "./api";

// Converte erros em mensagem para a tela. As mensagens do back-end já vêm em português e sem dados pessoais.
export function mensagemErro(e) {
  if (e instanceof ApiError) return e.mensagem;
  return "Não foi possível concluir a operação. Tente novamente.";
}

// Converte erros da camada de serviços em mensagens para a tela.
// Quando o backend existir, mapeie aqui os códigos de erro dele (ex.: 409 duplicado, 403 sem permissão).
export function mensagemErro(e) {
  switch (e?.code) {
    case "23505":
      return "Já existe um registro com estes dados (por exemplo, o e-mail já está cadastrado).";
    case "403":
      return "Você não tem permissão para esta ação.";
    default:
      return "Não foi possível concluir a operação. Tente novamente.";
  }
}

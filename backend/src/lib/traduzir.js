import { HttpError, notFound, forbidden, unauthorized, conflict, unprocessable, badRequest } from "./errors.js";

// Restrições do banco → mensagem em português para a tela.
const RESTRICOES = {
  aluno_email_unico: [409, "ALUNO_JA_EXISTE", "Já existe um aluno cadastrado com este e-mail."],
  membro_equipe_email_unico: [409, "MEMBRO_JA_EXISTE", "Já existe um membro da equipe com este e-mail."],
  acompanhamento_um_ativo_por_aluno: [409, "ACOMPANHAMENTO_ATIVO_EXISTE", "Este aluno já tem um acompanhamento ativo."],
  acompanhamento_solicitacao_unica: [409, "SOLICITACAO_JA_CONVERTIDA", "Esta solicitação já virou um acompanhamento."],
  atendimento_horario_unico: [409, "HORARIO_OCUPADO", "Já existe um atendimento neste horário para este acompanhamento."],
  atendimento_registro_so_se_realizado: [422, "SO_SE_REALIZADO", "Duração, demandas, resumo e retorno só valem para atendimentos realizados."],
  acompanhamento_encerramento_completo: [422, "ENCERRAMENTO_INCOMPLETO", "Para encerrar, informe o motivo e a data de encerramento."],
  acompanhamento_datas_em_ordem: [422, "DATAS_FORA_DE_ORDEM", "A data de encerramento não pode ser anterior ao início."],
  aluno_data_nascimento_valida: [422, "NASCIMENTO_INVALIDO", "Data de nascimento inválida."],
  vinculo_academico_ano_ingresso_valido: [422, "ANO_INGRESSO_INVALIDO", "Ano de ingresso inválido."],
};

/** Converte um erro do Supabase/PostgREST em HttpError. Nunca devolve `details` (traz valores dos dados). */
export function traduzir(error) {
  if (error instanceof HttpError) return error;

  // Diagnóstico temporário: registra a origem do erro sem imprimir dados enviados
  // pelo usuário (details/hint podem conter valores de registros).
  if (error?.code) {
    console.error("[SUPABASE_DB_ERROR]", {
      code: error.code,
      message: error.message,
    });
  }

  const texto = `${error?.message ?? ""} ${error?.details ?? ""}`;
  for (const [nome, [status, codigo, msg]] of Object.entries(RESTRICOES)) {
    if (texto.includes(nome)) return new HttpError(status, msg, codigo);
  }
  switch (error?.code) {
    case "PGRST116":
    case "P0002":
      return notFound();
    case "42501":
      return forbidden();
    case "PGRST301":
    case "PGRST303":
      return unauthorized("Sessão inválida ou expirada");
    case "23505":
      return conflict("Já existe um registro com estes dados.", "DUPLICADO");
    case "23503":
      return conflict("Referência inválida ou registro em uso.", "REFERENCIA_INVALIDA");
    case "23514":
      // Mensagens de gatilhos do próprio projeto são seguras e em português; as de restrições genéricas não.
      return unprocessable(
        /violates|viola/i.test(error.message ?? "") ? "Algum valor não atende às regras do banco." : error.message,
        "REGRA_DO_BANCO",
      );
    case "23502":
      return unprocessable("Falta preencher um campo obrigatório.", "CAMPO_OBRIGATORIO");
    case "22P02":
    case "22007":
    case "22008":
    case "22003":
      return badRequest("Algum valor está em formato inválido.", "FORMATO_INVALIDO");
    case "42P01":
    case "PGRST200":
    case "PGRST202":
    case "PGRST205":
      return new HttpError(500, "Estrutura do banco desatualizada: aplique as migrações da pasta supabase/migrations.", "BANCO_DESATUALIZADO");
    default:
      return new HttpError(500, "Erro ao acessar o banco de dados.", "ERRO_BANCO");
  }
}

-- =====================================================================
-- ProEstudo · Sprint 2 · Descrições das tabelas e colunas
-- Aparecem no painel do Supabase (Table Editor) e na documentação da API.
-- Textos do dicionário de dados da Sprint 1.
-- =====================================================================

comment on table public.aluno is 'O prontuário: uma linha por pessoa, para sempre. Dados sensíveis ficam em aluno_dados_sensiveis.';
comment on column public.aluno.id is 'Chave primária.';
comment on column public.aluno.nome is 'Nome completo.';
comment on column public.aluno.nome_social is 'Como prefere ser chamado(a). Sugestão nova.';
comment on column public.aluno.email is 'Guardado em minúsculas; único. Impede prontuário duplicado.';
comment on column public.aluno.data_nascimento is 'Substitui "idade": a idade é calculada na data de cada atendimento.';
comment on column public.aluno.criado_em is 'Quando o registro foi criado.';
comment on column public.aluno.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.aluno_dados_sensiveis is 'Dados sensíveis do prontuário (1 : 1 com aluno). Acesso só do responsável pelo caso, das supervisoras do polo e da administração.';
comment on column public.aluno_dados_sensiveis.aluno_id is 'Chave primária e chave estrangeira (relação 1 : 1).';
comment on column public.aluno_dados_sensiveis.identidade_genero is 'Dado sensível. Lista a definir com a ProEstudo, com "Prefiro não informar".';
comment on column public.aluno_dados_sensiveis.orientacao_sexual is '"Sexualidade" no formulário. Dado sensível. Lista a definir com a ProEstudo, com "Prefiro não informar".';
comment on column public.aluno_dados_sensiveis.criado_em is 'Quando o registro foi criado.';
comment on column public.aluno_dados_sensiveis.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.vinculo_academico is 'Ligação do aluno com um curso. Um aluno pode ter vários: troca de curso, ou graduação e depois pós.';
comment on column public.vinculo_academico.id is 'Chave primária.';
comment on column public.vinculo_academico.aluno_id is 'Aluno dono do vínculo.';
comment on column public.vinculo_academico.curso_id is 'Curso do vínculo; o instituto vem do curso.';
comment on column public.vinculo_academico.matricula is 'RA (UFSCar) ou nº USP. Sugestão nova para identificar o aluno com segurança.';
comment on column public.vinculo_academico.ano_ingresso is 'Ano de ingresso no curso (de 1970 até o ano seguinte ao atual).';
comment on column public.vinculo_academico.forma_ingresso_id is 'Forma de ingresso no curso.';
comment on column public.vinculo_academico.veio_transferencia is '"Veio de transferência?"';
comment on column public.vinculo_academico.cursou_outra_graduacao is '"Já cursou outra graduação?"';
comment on column public.vinculo_academico.criado_em is 'Quando o registro foi criado.';
comment on column public.vinculo_academico.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.solicitacao is 'Pedido de atendimento recebido pelo formulário do site ou do Instagram. Campos a confirmar com o formulário real.';
comment on column public.solicitacao.id is 'Chave primária.';
comment on column public.solicitacao.aluno_id is 'Aluno encontrado ou criado pelo e-mail.';
comment on column public.solicitacao.polo_id is 'Equipe que recebe o pedido.';
comment on column public.solicitacao.recebida_em is 'Data e hora do pedido.';
comment on column public.solicitacao.disponibilidade is 'Horários informados pelo aluno.';
comment on column public.solicitacao.modalidade_preferida is 'Preferência do aluno.';
comment on column public.solicitacao.status is 'Situação do pedido.';
comment on column public.solicitacao.observacoes is 'Anotações da equipe.';
comment on column public.solicitacao.criado_em is 'Quando o registro foi criado.';
comment on column public.solicitacao.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.acompanhamento is 'Cada passagem do aluno pelo programa, do 1º atendimento ao encerramento.';
comment on column public.acompanhamento.id is 'Chave primária.';
comment on column public.acompanhamento.aluno_id is 'Prontuário a que o acompanhamento pertence.';
comment on column public.acompanhamento.polo_id is 'Equipe UFSCar ou USP.';
comment on column public.acompanhamento.vinculo_academico_id is 'O curso do aluno nesse período.';
comment on column public.acompanhamento.responsavel_id is 'Atendente responsável. Pode ser trocado quando um estagiário sai.';
comment on column public.acompanhamento.solicitacao_id is 'Solicitação que originou o acompanhamento.';
comment on column public.acompanhamento.canal_divulgacao_id is '"Como conheceu o ProEstudo".';
comment on column public.acompanhamento.queixa_principal is 'Queixa trazida no início do acompanhamento.';
comment on column public.acompanhamento.status is 'Situação do acompanhamento.';
comment on column public.acompanhamento.data_inicio is 'Abertura do acompanhamento.';
comment on column public.acompanhamento.data_encerramento is 'Obrigatória quando encerrado.';
comment on column public.acompanhamento.motivo_encerramento is 'Por que o acompanhamento terminou.';
comment on column public.acompanhamento.criado_em is 'Quando o registro foi criado.';
comment on column public.acompanhamento.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.anamnese is 'Dados do 1º atendimento de cada acompanhamento: a situação do aluno naquele momento. Acesso restrito.';
comment on column public.anamnese.acompanhamento_id is 'Chave primária e chave estrangeira (relação 1 : 1).';
comment on column public.anamnese.semestre_atual is 'Semestre em curso, de 1 a 20.';
comment on column public.anamnese.possui_reprovacoes is 'Teve reprovações até ali.';
comment on column public.anamnese.reprovacoes_detalhe is 'Disciplinas e contexto.';
comment on column public.anamnese.psicoterapia is 'Acompanhamento psicoterapêutico. Dado sensível.';
comment on column public.anamnese.psicoterapia_detalhe is 'Tipo de atendimento. Dado sensível.';
comment on column public.anamnese.usa_medicacao_psiquiatrica is 'Dado sensível.';
comment on column public.anamnese.medicacao_detalhe is 'Dado sensível.';
comment on column public.anamnese.criado_em is 'Quando o registro foi criado.';
comment on column public.anamnese.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.supervisao is 'Registro da supervisão sobre um acompanhamento (vem do Anexo A).';
comment on column public.supervisao.id is 'Chave primária.';
comment on column public.supervisao.acompanhamento_id is 'Caso discutido.';
comment on column public.supervisao.data is 'Data da supervisão.';
comment on column public.supervisao.supervisor_id is 'Supervisora que conduziu.';
comment on column public.supervisao.aspectos_abordados is 'Principais aspectos abordados.';
comment on column public.supervisao.orientacoes_retorno is 'Orientações para o retorno.';
comment on column public.supervisao.sugestoes_intervencao is 'Sugestões de intervenção.';
comment on column public.supervisao.temas_proximo_retorno is 'Temas para o próximo atendimento.';
comment on column public.supervisao.criado_em is 'Quando o registro foi criado.';
comment on column public.supervisao.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.atendimento is 'Cada sessão agendada, realizada ou não. Os campos de registro clínico só valem com status realizado.';
comment on column public.atendimento.id is 'Chave primária.';
comment on column public.atendimento.acompanhamento_id is 'Acompanhamento a que a sessão pertence.';
comment on column public.atendimento.atendente_id is 'Quem conduziu a sessão.';
comment on column public.atendimento.inicio is 'Data e hora da sessão.';
comment on column public.atendimento.duracao_minutos is 'Maior que zero; só preenchida quando realizado.';
comment on column public.atendimento.modalidade is 'Remoto = Google Meet.';
comment on column public.atendimento.status is 'Base dos gráficos de agendamentos × realizados.';
comment on column public.atendimento.demanda_especifica is 'Demanda trabalhada na sessão.';
comment on column public.atendimento.outras_demandas is 'Outras demandas identificadas pelo atendente.';
comment on column public.atendimento.resumo is 'Resumo da sessão; substitui o link para o documento.';
comment on column public.atendimento.observacoes is 'Observações livres.';
comment on column public.atendimento.solicitou_retorno is '"Solicitou retorno?"';
comment on column public.atendimento.criado_em is 'Quando o registro foi criado.';
comment on column public.atendimento.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.atendimento_tema is 'Temas (pilares da consulta) trabalhados em cada atendimento.';
comment on column public.atendimento_tema.atendimento_id is 'Sessão.';
comment on column public.atendimento_tema.tema_id is 'Tema trabalhado.';

comment on table public.atendimento_intervencao is 'Intervenções realizadas ou propostas em cada atendimento.';
comment on column public.atendimento_intervencao.atendimento_id is 'Sessão.';
comment on column public.atendimento_intervencao.intervencao_id is 'Intervenção realizada ou proposta.';
comment on column public.atendimento_intervencao.descricao is 'Como a intervenção foi aplicada ou combinada.';

comment on table public.avaliacao_intervencao is 'Resultado das intervenções anteriores, registrado no atendimento seguinte. Mostra a evolução de sessão em sessão.';
comment on column public.avaliacao_intervencao.atendimento_id is 'Sessão em que o resultado foi registrado.';
comment on column public.avaliacao_intervencao.intervencao_id is 'Intervenção avaliada.';
comment on column public.avaliacao_intervencao.resultado is 'Resultado informado pelo aluno.';
comment on column public.avaliacao_intervencao.observacao is 'Detalhes do resultado.';

comment on table public.atendimento_material is 'Materiais aplicados na sessão ou enviados ao aluno.';
comment on column public.atendimento_material.atendimento_id is 'Sessão.';
comment on column public.atendimento_material.material_id is 'Material usado.';
comment on column public.atendimento_material.forma_uso is 'Como o material foi usado.';

comment on table public.encaminhamento is 'Encaminhamento para serviço fora do escopo do ProEstudo. Sugestão nova.';
comment on column public.encaminhamento.id is 'Chave primária.';
comment on column public.encaminhamento.atendimento_id is 'Sessão em que o encaminhamento foi feito.';
comment on column public.encaminhamento.destino is 'Serviço ou projeto de destino.';
comment on column public.encaminhamento.motivo is 'Por que foi encaminhado.';
comment on column public.encaminhamento.criado_em is 'Quando o registro foi criado.';
comment on column public.encaminhamento.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.membro_equipe is 'Estagiários, bolsistas, voluntários e supervisoras. O login no Supabase é ligado pelo e-mail.';
comment on column public.membro_equipe.id is 'Chave primária.';
comment on column public.membro_equipe.nome is 'Nome completo.';
comment on column public.membro_equipe.email is 'E-mail de acesso ao sistema; guardado em minúsculas. Liga o membro à conta do Supabase Auth.';
comment on column public.membro_equipe.papel is 'Define as permissões.';
comment on column public.membro_equipe.vinculo is 'Lista a validar com a ProEstudo.';
comment on column public.membro_equipe.polo_id is 'Polo atual.';
comment on column public.membro_equipe.ativo is 'Quem sai é desativado, não apagado.';
comment on column public.membro_equipe.criado_em is 'Quando o registro foi criado.';
comment on column public.membro_equipe.atualizado_em is 'Última alteração (atualizada automaticamente).';

comment on table public.polo is 'Equipe que conduz o acompanhamento: UFSCar ou USP.';
comment on column public.polo.id is 'Chave primária.';
comment on column public.polo.nome is 'Nome do polo.';
comment on column public.polo.ativo is 'Desativado some das telas e preserva o histórico.';

comment on table public.unidade_academica is 'Centros (UFSCar) e institutos (USP). O instituto do aluno vem daqui, pelo curso.';
comment on column public.unidade_academica.id is 'Chave primária.';
comment on column public.unidade_academica.nome is 'Nome do centro ou instituto.';
comment on column public.unidade_academica.instituicao is 'Universidade da unidade.';
comment on column public.unidade_academica.sigla is 'Ex.: CCET, EESC.';
comment on column public.unidade_academica.campus is 'Ex.: São Carlos, Sorocaba.';
comment on column public.unidade_academica.ativo is 'Desativado some das telas e preserva o histórico.';

comment on table public.curso is 'Cursos de cada unidade acadêmica, de graduação e pós.';
comment on column public.curso.id is 'Chave primária.';
comment on column public.curso.nome is 'Nome do curso. Único na mesma unidade e nível.';
comment on column public.curso.unidade_academica_id is 'Centro ou instituto do curso.';
comment on column public.curso.nivel is 'Nível do curso.';
comment on column public.curso.ativo is 'Desativado some das telas e preserva o histórico.';

comment on table public.forma_ingresso is 'Formas de ingresso no curso.';
comment on column public.forma_ingresso.id is 'Chave primária.';
comment on column public.forma_ingresso.nome is 'Nome da forma de ingresso.';
comment on column public.forma_ingresso.ativo is 'Desativado some das telas e preserva o histórico.';

comment on table public.canal_divulgacao is 'Como o aluno conheceu o ProEstudo.';
comment on column public.canal_divulgacao.id is 'Chave primária.';
comment on column public.canal_divulgacao.nome is 'Nome do canal.';
comment on column public.canal_divulgacao.ativo is 'Desativado some das telas e preserva o histórico.';

comment on table public.tema is 'Temas ou pilares trabalhados nos atendimentos.';
comment on column public.tema.id is 'Chave primária.';
comment on column public.tema.nome is 'Nome do tema.';
comment on column public.tema.descricao is 'O que o tema abrange.';
comment on column public.tema.ativo is 'Desativado some das telas e preserva o histórico.';

comment on table public.intervencao is 'Intervenções que a equipe propõe e depois avalia.';
comment on column public.intervencao.id is 'Chave primária.';
comment on column public.intervencao.nome is 'Nome da intervenção.';
comment on column public.intervencao.descricao is 'Como a intervenção funciona.';
comment on column public.intervencao.tema_id is 'Tema relacionado (opcional).';
comment on column public.intervencao.ativo is 'Desativado some das telas e preserva o histórico.';

comment on table public.material is 'Ferramentas e orientações do ProEstudo usadas nos atendimentos.';
comment on column public.material.id is 'Chave primária.';
comment on column public.material.nome is 'Nome do material.';
comment on column public.material.tipo is 'Ferramenta (planilha, tabela) ou orientação.';
comment on column public.material.link is 'Endereço do arquivo.';
comment on column public.material.ativo is 'Desativado some das telas e preserva o histórico.';

comment on view public.atendimento_numerado is 'Atendimentos com o número da sessão, 1º atendimento ou retorno e a idade do aluno na data. Tudo calculado; respeita as permissões de quem consulta.';
comment on column public.atendimento_numerado.numero is 'Ordem entre os atendimentos realizados do acompanhamento (vazio se não realizado).';
comment on column public.atendimento_numerado.tipo is 'primeiro_atendimento ou retorno (vazio se não realizado).';
comment on column public.atendimento_numerado.idade_na_data is 'Idade do aluno na data da sessão, pela data de nascimento.';
;
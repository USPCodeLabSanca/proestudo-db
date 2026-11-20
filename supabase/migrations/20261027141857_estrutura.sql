-- =====================================================================
-- ProEstudo · Sprint 2 · Estrutura do banco
--
-- Transforma o modelo validado na Sprint 1 em tabelas:
--   aluno (prontuário) → acompanhamento (cada passagem) → atendimento (cada sessão)
--
-- Contém: tabelas, chaves primárias e estrangeiras, restrições (UNIQUE e
-- CHECK), índices e as regras de negócio da Sprint 1 que o próprio banco
-- garante. As permissões ficam em outro arquivo (..._permissoes.sql).
--
-- Mudanças em relação ao diagrama da Sprint 1:
--   • identidade_genero e orientacao_sexual saíram de "aluno" e foram para
--     "aluno_dados_sensiveis" (1 : 1). Só assim o banco consegue esconder
--     esses dois campos de quem pode ver o resto do prontuário.
--   • Tabelas de registro ganharam criado_em e atualizado_em.
--   • membro_equipe se liga ao login do Supabase pelo e-mail (ver
--     ..._permissoes.sql), e não pelo id. Assim dá para cadastrar a equipe
--     antes de cada pessoa criar a conta.
-- =====================================================================

-- Funções internas ficam no schema "private", que a API não expõe.
create schema if not exists private;


-- ---------------------------------------------------------------------
-- Funções de gatilho usadas por várias tabelas
-- ---------------------------------------------------------------------

-- Guarda e-mails sempre em minúsculas e sem espaços nas pontas.
-- Assim "Ana@UFSCar.br" e "ana@ufscar.br" contam como o mesmo e-mail.
create function private.normalizar_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.email := lower(btrim(new.email));
  return new;
end;
$$;

-- Atualiza a coluna atualizado_em a cada alteração da linha.
create function private.definir_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;


-- =====================================================================
-- CATÁLOGOS
-- Listas que a equipe mantém sem mexer na estrutura. Itens em uso não
-- podem ser apagados (as chaves estrangeiras impedem): são desativados
-- com ativo = false, somem das telas e o histórico continua válido.
-- =====================================================================

create table public.polo (
  id     int     generated always as identity primary key,
  nome   text    not null constraint polo_nome_unico unique,
  ativo  boolean not null default true,
  constraint polo_nome_preenchido check (btrim(nome) <> '')
);

create table public.unidade_academica (
  id           int     generated always as identity primary key,
  nome         text    not null constraint unidade_academica_nome_unico unique,
  instituicao  text    not null,
  sigla        text    not null,
  campus       text,
  ativo        boolean not null default true,
  constraint unidade_academica_instituicao_valida check (instituicao in ('UFSCar', 'USP', 'Outra')),
  constraint unidade_academica_nome_preenchido   check (btrim(nome) <> ''),
  constraint unidade_academica_sigla_preenchida  check (btrim(sigla) <> '')
);

create table public.curso (
  id                    int     generated always as identity primary key,
  nome                  text    not null,
  unidade_academica_id  int     not null references public.unidade_academica (id),
  nivel                 text    not null,
  ativo                 boolean not null default true,
  constraint curso_nivel_valido check (nivel in ('graduacao', 'pos_graduacao', 'outro')),
  -- O mesmo nome pode existir em unidades diferentes, mas não repetido na mesma unidade e nível.
  constraint curso_nome_unico_na_unidade unique (unidade_academica_id, nivel, nome),
  constraint curso_nome_preenchido check (btrim(nome) <> '')
);

create table public.forma_ingresso (
  id     int     generated always as identity primary key,
  nome   text    not null constraint forma_ingresso_nome_unico unique,
  ativo  boolean not null default true,
  constraint forma_ingresso_nome_preenchido check (btrim(nome) <> '')
);

create table public.canal_divulgacao (
  id     int     generated always as identity primary key,
  nome   text    not null constraint canal_divulgacao_nome_unico unique,
  ativo  boolean not null default true,
  constraint canal_divulgacao_nome_preenchido check (btrim(nome) <> '')
);

create table public.tema (
  id         int     generated always as identity primary key,
  nome       text    not null constraint tema_nome_unico unique,
  descricao  text,
  ativo      boolean not null default true,
  constraint tema_nome_preenchido check (btrim(nome) <> '')
);

create table public.intervencao (
  id         int     generated always as identity primary key,
  nome       text    not null constraint intervencao_nome_unico unique,
  descricao  text,
  tema_id    int     references public.tema (id),
  ativo      boolean not null default true,
  constraint intervencao_nome_preenchido check (btrim(nome) <> '')
);
create index intervencao_tema_id_idx on public.intervencao (tema_id);

create table public.material (
  id     int     generated always as identity primary key,
  nome   text    not null constraint material_nome_unico unique,
  tipo   text    not null,
  link   text,
  ativo  boolean not null default true,
  constraint material_tipo_valido      check (tipo in ('ferramenta', 'orientacao')),
  constraint material_link_valido      check (link ~* '^https?://'),
  constraint material_nome_preenchido  check (btrim(nome) <> '')
);


-- =====================================================================
-- EQUIPE
-- =====================================================================

create table public.membro_equipe (
  id             uuid        primary key default gen_random_uuid(),
  nome           text        not null,
  email          text        not null constraint membro_equipe_email_unico unique,
  papel          text        not null default 'atendente',
  vinculo        text,
  polo_id        int         references public.polo (id),
  ativo          boolean     not null default true,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  constraint membro_equipe_papel_valido     check (papel in ('atendente', 'supervisor', 'administrador')),
  constraint membro_equipe_vinculo_valido   check (vinculo in ('estagiario', 'bolsista', 'voluntario', 'docente')),
  constraint membro_equipe_email_valido     check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint membro_equipe_nome_preenchido  check (btrim(nome) <> '')
);
create index membro_equipe_polo_id_idx on public.membro_equipe (polo_id);

create trigger membro_equipe_normalizar_email
  before insert or update of email on public.membro_equipe
  for each row execute function private.normalizar_email();
create trigger membro_equipe_atualizado_em
  before update on public.membro_equipe
  for each row execute function private.definir_atualizado_em();


-- =====================================================================
-- PRONTUÁRIO
-- =====================================================================

-- Regra 1: um prontuário por pessoa. O e-mail é único e guardado em
-- minúsculas, então o banco recusa um segundo cadastro da mesma pessoa.
create table public.aluno (
  id               uuid        primary key default gen_random_uuid(),
  nome             text        not null,
  nome_social      text,
  email            text        not null constraint aluno_email_unico unique,
  data_nascimento  date,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  constraint aluno_email_valido           check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint aluno_nome_preenchido        check (btrim(nome) <> ''),
  constraint aluno_data_nascimento_valida check (data_nascimento between date '1920-01-01' and current_date)
);

create trigger aluno_normalizar_email
  before insert or update of email on public.aluno
  for each row execute function private.normalizar_email();
create trigger aluno_atualizado_em
  before update on public.aluno
  for each row execute function private.definir_atualizado_em();

-- Regra 12: dados sensíveis do aluno, separados para ter acesso restrito.
-- As listas de opções ainda serão definidas com a ProEstudo (texto livre por enquanto).
create table public.aluno_dados_sensiveis (
  aluno_id           uuid        primary key references public.aluno (id) on delete cascade,
  identidade_genero  text,
  orientacao_sexual  text,
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);

create trigger aluno_dados_sensiveis_atualizado_em
  before update on public.aluno_dados_sensiveis
  for each row execute function private.definir_atualizado_em();

create table public.vinculo_academico (
  id                      uuid        primary key default gen_random_uuid(),
  aluno_id                uuid        not null references public.aluno (id),
  curso_id                int         not null references public.curso (id),
  matricula               text,
  ano_ingresso            smallint,
  forma_ingresso_id       int         references public.forma_ingresso (id),
  veio_transferencia      boolean,
  cursou_outra_graduacao  boolean,
  criado_em               timestamptz not null default now(),
  atualizado_em           timestamptz not null default now(),
  -- Regra 11: ano de ingresso entre 1970 e o ano seguinte ao atual.
  constraint vinculo_academico_ano_ingresso_valido
    check (ano_ingresso between 1970 and extract(year from current_date)::int + 1),
  -- Permite que acompanhamento confira se o vínculo é do mesmo aluno.
  constraint vinculo_academico_aluno_id_id_unico unique (aluno_id, id)
);
create index vinculo_academico_curso_id_idx          on public.vinculo_academico (curso_id);
create index vinculo_academico_forma_ingresso_id_idx on public.vinculo_academico (forma_ingresso_id);

create trigger vinculo_academico_atualizado_em
  before update on public.vinculo_academico
  for each row execute function private.definir_atualizado_em();


-- =====================================================================
-- ACOMPANHAMENTO
-- =====================================================================

create table public.solicitacao (
  id                    uuid        primary key default gen_random_uuid(),
  aluno_id              uuid        not null references public.aluno (id),
  polo_id               int         not null references public.polo (id),
  recebida_em           timestamptz not null default now(),
  disponibilidade       text,
  modalidade_preferida  text,
  status                text        not null default 'pendente',
  observacoes           text,
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  constraint solicitacao_modalidade_valida check (modalidade_preferida in ('presencial', 'remoto')),
  constraint solicitacao_status_valido     check (status in ('pendente', 'agendada', 'sem_retorno', 'cancelada')),
  -- Permite que acompanhamento confira se a solicitação é do mesmo aluno.
  constraint solicitacao_aluno_id_id_unico unique (aluno_id, id)
);
create index solicitacao_polo_id_idx on public.solicitacao (polo_id);

create trigger solicitacao_atualizado_em
  before update on public.solicitacao
  for each row execute function private.definir_atualizado_em();

create table public.acompanhamento (
  id                    uuid        primary key default gen_random_uuid(),
  aluno_id              uuid        not null references public.aluno (id),
  vinculo_academico_id  uuid,
  solicitacao_id        uuid        constraint acompanhamento_solicitacao_unica unique,
  canal_divulgacao_id   int         references public.canal_divulgacao (id),
  polo_id               int         not null references public.polo (id),
  responsavel_id        uuid        references public.membro_equipe (id),
  queixa_principal      text,
  status                text        not null default 'ativo',
  data_inicio           date        not null default current_date,
  data_encerramento     date,
  motivo_encerramento   text,
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  -- O curso e a solicitação precisam ser do mesmo aluno do acompanhamento.
  constraint acompanhamento_vinculo_do_mesmo_aluno
    foreign key (aluno_id, vinculo_academico_id) references public.vinculo_academico (aluno_id, id),
  constraint acompanhamento_solicitacao_do_mesmo_aluno
    foreign key (aluno_id, solicitacao_id) references public.solicitacao (aluno_id, id),
  constraint acompanhamento_status_valido check (status in ('ativo', 'encerrado')),
  constraint acompanhamento_motivo_valido check (
    motivo_encerramento in ('objetivo_atingido', 'desistencia', 'encaminhado', 'fim_do_periodo', 'outro')
  ),
  -- Regra 10: encerrado exige data e motivo; ativo não tem nenhum dos dois.
  constraint acompanhamento_encerramento_completo check (
    (status = 'ativo'     and data_encerramento is null     and motivo_encerramento is null)
    or
    (status = 'encerrado' and data_encerramento is not null and motivo_encerramento is not null)
  ),
  constraint acompanhamento_datas_em_ordem check (data_encerramento >= data_inicio)
);

-- Regra 2: no máximo um acompanhamento ativo por aluno. Quem volta ao
-- programa ganha um acompanhamento novo no mesmo prontuário.
create unique index acompanhamento_um_ativo_por_aluno
  on public.acompanhamento (aluno_id) where status = 'ativo';

create index acompanhamento_aluno_vinculo_idx     on public.acompanhamento (aluno_id, vinculo_academico_id);
create index acompanhamento_aluno_solicitacao_idx on public.acompanhamento (aluno_id, solicitacao_id);
create index acompanhamento_canal_divulgacao_idx  on public.acompanhamento (canal_divulgacao_id);
create index acompanhamento_polo_id_idx           on public.acompanhamento (polo_id);
create index acompanhamento_responsavel_id_idx    on public.acompanhamento (responsavel_id);

create trigger acompanhamento_atualizado_em
  before update on public.acompanhamento
  for each row execute function private.definir_atualizado_em();

-- Regra 3: uma anamnese por acompanhamento (a chave primária é o próprio acompanhamento).
create table public.anamnese (
  acompanhamento_id           uuid        primary key references public.acompanhamento (id) on delete cascade,
  semestre_atual              smallint,
  possui_reprovacoes          boolean,
  reprovacoes_detalhe         text,
  psicoterapia                text,
  psicoterapia_detalhe        text,
  usa_medicacao_psiquiatrica  boolean,
  medicacao_detalhe           text,
  criado_em                   timestamptz not null default now(),
  atualizado_em               timestamptz not null default now(),
  -- Regra 11: semestre entre 1 e 20.
  constraint anamnese_semestre_valido    check (semestre_atual between 1 and 20),
  constraint anamnese_psicoterapia_valida check (psicoterapia in ('nunca', 'ja_fez', 'faz_atualmente'))
);

create trigger anamnese_atualizado_em
  before update on public.anamnese
  for each row execute function private.definir_atualizado_em();

create table public.supervisao (
  id                     uuid        primary key default gen_random_uuid(),
  acompanhamento_id      uuid        not null references public.acompanhamento (id),
  data                   date        not null default current_date,
  supervisor_id          uuid        references public.membro_equipe (id),
  aspectos_abordados     text,
  orientacoes_retorno    text,
  sugestoes_intervencao  text,
  temas_proximo_retorno  text,
  criado_em              timestamptz not null default now(),
  atualizado_em          timestamptz not null default now()
);
create index supervisao_acompanhamento_id_idx on public.supervisao (acompanhamento_id);
create index supervisao_supervisor_id_idx     on public.supervisao (supervisor_id);

create trigger supervisao_atualizado_em
  before update on public.supervisao
  for each row execute function private.definir_atualizado_em();


-- =====================================================================
-- ATENDIMENTO
-- =====================================================================

-- Regra 7: faltas, cancelamentos e reagendamentos mudam o status; o
-- registro não é apagado (só a administração pode apagar, ver permissões).
create table public.atendimento (
  id                  uuid        primary key default gen_random_uuid(),
  acompanhamento_id   uuid        not null references public.acompanhamento (id),
  atendente_id        uuid        not null references public.membro_equipe (id),
  inicio              timestamptz not null,
  duracao_minutos     smallint,
  modalidade          text        not null default 'presencial',
  status              text        not null default 'agendado',
  demanda_especifica  text,
  outras_demandas     text,
  resumo              text,
  observacoes         text,
  solicitou_retorno   boolean,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  constraint atendimento_modalidade_valida check (modalidade in ('presencial', 'remoto')),
  constraint atendimento_status_valido     check (status in ('agendado', 'realizado', 'falta', 'cancelado', 'reagendado')),
  -- Regra 11: duração maior que zero.
  constraint atendimento_duracao_positiva  check (duracao_minutos > 0),
  -- Os campos do registro da sessão só valem quando ela foi realizada.
  -- "observacoes" fica livre para anotar, por exemplo, o motivo de uma falta.
  constraint atendimento_registro_so_se_realizado check (
    status = 'realizado'
    or (duracao_minutos is null and demanda_especifica is null and outras_demandas is null
        and resumo is null and solicitou_retorno is null)
  ),
  -- Evita lançar a mesma sessão duas vezes.
  constraint atendimento_horario_unico unique (acompanhamento_id, inicio)
);
create index atendimento_atendente_id_idx on public.atendimento (atendente_id);
create index atendimento_inicio_idx       on public.atendimento (inicio);

create trigger atendimento_atualizado_em
  before update on public.atendimento
  for each row execute function private.definir_atualizado_em();

-- Temas (pilares da consulta) trabalhados em cada atendimento (N : N).
create table public.atendimento_tema (
  atendimento_id  uuid not null references public.atendimento (id) on delete cascade,
  tema_id         int  not null references public.tema (id),
  primary key (atendimento_id, tema_id)
);
create index atendimento_tema_tema_id_idx on public.atendimento_tema (tema_id);

-- Intervenções realizadas ou propostas em cada atendimento (N : N).
create table public.atendimento_intervencao (
  atendimento_id  uuid not null references public.atendimento (id) on delete cascade,
  intervencao_id  int  not null references public.intervencao (id),
  descricao       text,
  primary key (atendimento_id, intervencao_id)
);
create index atendimento_intervencao_intervencao_id_idx on public.atendimento_intervencao (intervencao_id);

-- Resultado das intervenções anteriores (N : N).
-- Regra 8: cada intervenção é avaliada no máximo uma vez por atendimento (chave primária).
create table public.avaliacao_intervencao (
  atendimento_id  uuid not null references public.atendimento (id) on delete cascade,
  intervencao_id  int  not null references public.intervencao (id),
  resultado       text not null,
  observacao      text,
  primary key (atendimento_id, intervencao_id),
  constraint avaliacao_intervencao_resultado_valido check (
    resultado in ('nao_fez', 'fez_parcialmente', 'fez_completamente', 'desenvolveu_sozinho')
  )
);
create index avaliacao_intervencao_intervencao_id_idx on public.avaliacao_intervencao (intervencao_id);

-- Materiais aplicados na sessão ou enviados ao aluno (N : N).
create table public.atendimento_material (
  atendimento_id  uuid not null references public.atendimento (id) on delete cascade,
  material_id     int  not null references public.material (id),
  forma_uso       text,
  primary key (atendimento_id, material_id),
  constraint atendimento_material_forma_uso_valida check (forma_uso in ('aplicado_na_sessao', 'enviado_ao_aluno'))
);
create index atendimento_material_material_id_idx on public.atendimento_material (material_id);

create table public.encaminhamento (
  id              uuid        primary key default gen_random_uuid(),
  atendimento_id  uuid        not null references public.atendimento (id) on delete cascade,
  destino         text        not null,
  motivo          text,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  constraint encaminhamento_destino_preenchido check (btrim(destino) <> '')
);
create index encaminhamento_atendimento_id_idx on public.encaminhamento (atendimento_id);

create trigger encaminhamento_atualizado_em
  before update on public.encaminhamento
  for each row execute function private.definir_atualizado_em();


-- ---------------------------------------------------------------------
-- Regra 6: temas, intervenções, resultados, materiais e encaminhamentos
-- só entram em atendimento com status "realizado".
-- ---------------------------------------------------------------------

create function private.exigir_atendimento_realizado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.atendimento a
    where a.id = new.atendimento_id and a.status = 'realizado'
  ) then
    raise exception 'Só é possível registrar % em atendimento com status "realizado".', tg_argv[0]
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger atendimento_tema_exige_realizado
  before insert or update on public.atendimento_tema
  for each row execute function private.exigir_atendimento_realizado('temas');
create trigger atendimento_intervencao_exige_realizado
  before insert or update on public.atendimento_intervencao
  for each row execute function private.exigir_atendimento_realizado('intervenções');
create trigger avaliacao_intervencao_exige_realizado
  before insert or update on public.avaliacao_intervencao
  for each row execute function private.exigir_atendimento_realizado('resultados de intervenções');
create trigger atendimento_material_exige_realizado
  before insert or update on public.atendimento_material
  for each row execute function private.exigir_atendimento_realizado('materiais');
create trigger encaminhamento_exige_realizado
  before insert or update on public.encaminhamento
  for each row execute function private.exigir_atendimento_realizado('encaminhamentos');

-- O caminho inverso: um atendimento com esses registros não pode deixar de ser "realizado".
create function private.proteger_atendimento_realizado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'realizado' and new.status <> 'realizado' and (
       exists (select 1 from public.atendimento_tema        where atendimento_id = old.id)
    or exists (select 1 from public.atendimento_intervencao where atendimento_id = old.id)
    or exists (select 1 from public.avaliacao_intervencao   where atendimento_id = old.id)
    or exists (select 1 from public.atendimento_material    where atendimento_id = old.id)
    or exists (select 1 from public.encaminhamento          where atendimento_id = old.id)
  ) then
    raise exception 'Este atendimento tem temas, intervenções, materiais ou encaminhamentos registrados. Remova esses registros antes de mudar o status.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger atendimento_protege_realizado
  before update of status on public.atendimento
  for each row execute function private.proteger_atendimento_realizado();


-- ---------------------------------------------------------------------
-- Regra 4: número do atendimento e "1º atendimento ou retorno" são
-- calculados pela ordem dos atendimentos realizados; ninguém digita.
-- A idade também é calculada na data de cada sessão.
-- security_invoker: a visão respeita as permissões de quem consulta.
-- ---------------------------------------------------------------------

create view public.atendimento_numerado
with (security_invoker = true)
as
select
  t.id,
  t.acompanhamento_id,
  c.aluno_id,
  t.atendente_id,
  t.inicio,
  t.status,
  t.modalidade,
  case when t.status = 'realizado' then
    row_number() over (partition by t.acompanhamento_id, t.status = 'realizado' order by t.inicio, t.id)
  end::int as numero,
  case when t.status = 'realizado' then
    case when row_number() over (partition by t.acompanhamento_id, t.status = 'realizado' order by t.inicio, t.id) = 1
      then 'primeiro_atendimento' else 'retorno' end
  end as tipo,
  extract(year from age((t.inicio at time zone 'America/Sao_Paulo')::date, al.data_nascimento))::int as idade_na_data
from public.atendimento t
join public.acompanhamento c on c.id = t.acompanhamento_id
join public.aluno al         on al.id = c.aluno_id;
;
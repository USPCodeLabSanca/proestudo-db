-- =====================================================================
-- ProEstudo · Back-end Node · Visões, funções e registro de acessos
--
-- O back-end usa o token de cada usuário para falar com o banco, então o RLS
-- da migração de permissões continua valendo (nada aqui o contorna):
--   • as visões abaixo são security_invoker: quem consulta só vê o que as
--     políticas das tabelas de origem permitem;
--   • as funções são security invoker: rodam com as permissões de quem chama.
--
-- Por que funções? Registrar um atendimento grava em até 6 tabelas e só a
-- administração pode apagar atendimentos. Sem uma função (que é atômica),
-- uma falha no meio deixaria um atendimento pela metade e a equipe não
-- conseguiria desfazer.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Texto sem acento e em minúsculas (busca que ignora acentos)
-- ---------------------------------------------------------------------
create function public.sem_acento(texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(translate(
    texto,
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'
  ))
$$;


-- ---------------------------------------------------------------------
-- 2. Visões de leitura (security_invoker: respeitam o RLS de quem consulta)
-- ---------------------------------------------------------------------

-- Retorno pendente: acompanhamento ativo cujo último atendimento realizado
-- pediu retorno e que não tem nenhum atendimento agendado para o futuro.
-- (Mesma regra usada na Visão Geral do front.)
create view public.vw_retornos_pendentes
with (security_invoker = true)
as
select
  a.id                 as acompanhamento_id,
  a.aluno_id,
  al.nome              as aluno_nome,
  al.nome_social       as aluno_nome_social,
  a.responsavel_id,
  m.nome               as responsavel_nome,
  u.inicio             as ultimo_atendimento
from public.acompanhamento a
join public.aluno al on al.id = a.aluno_id
left join public.membro_equipe m on m.id = a.responsavel_id
join lateral (
  select t.inicio, t.solicitou_retorno
  from public.atendimento t
  where t.acompanhamento_id = a.id and t.status = 'realizado'
  order by t.inicio desc
  limit 1
) u on true
where a.status = 'ativo'
  and u.solicitou_retorno is true
  and not exists (
    select 1 from public.atendimento f
    where f.acompanhamento_id = a.id and f.status = 'agendado' and f.inicio > now()
  );

-- Lista de alunos com curso, situação e último atendimento.
create view public.vw_alunos_lista
with (security_invoker = true)
as
select
  x.*,
  public.sem_acento(concat_ws(' ', x.nome, x.nome_social, x.email, x.matricula, x.curso)) as busca
from (
  select
    al.id, al.nome, al.nome_social, al.email, al.criado_em,
    vp.matricula, vp.curso, vp.unidade_sigla, vp.instituicao,
    case
      when exists (select 1 from public.vw_retornos_pendentes r where r.aluno_id = al.id)
        then 'aguardando_retorno'
      when exists (select 1 from public.acompanhamento a where a.aluno_id = al.id and a.status = 'ativo')
        then 'em_acompanhamento'
      when exists (select 1 from public.acompanhamento a where a.aluno_id = al.id)
        then 'finalizado'
      else 'sem_acompanhamento'
    end as situacao,
    (
      select max(t.inicio)
      from public.atendimento t
      join public.acompanhamento a on a.id = t.acompanhamento_id
      where a.aluno_id = al.id and t.status = 'realizado'
    ) as ultimo_atendimento
  from public.aluno al
  left join lateral (
    select v.matricula, c.nome as curso, ua.sigla as unidade_sigla, ua.instituicao
    from public.vinculo_academico v
    join public.curso c on c.id = v.curso_id
    join public.unidade_academica ua on ua.id = c.unidade_academica_id
    where v.aluno_id = al.id
    order by v.ano_ingresso desc nulls last, v.criado_em desc
    limit 1
  ) vp on true
) x;

-- Lista de atendimentos com aluno, atendente, temas, número e situação do retorno.
create view public.vw_atendimentos_lista
with (security_invoker = true)
as
select
  x.*,
  public.sem_acento(concat_ws(' ', x.aluno_nome, x.aluno_nome_social, x.atendente_nome, x.temas)) as busca
from (
  select
    t.id, t.acompanhamento_id, c.aluno_id, c.polo_id,
    t.inicio, t.duracao_minutos, t.modalidade, t.status,
    al.nome as aluno_nome, al.nome_social as aluno_nome_social,
    vp.matricula, vp.curso,
    t.atendente_id, m.nome as atendente_nome,
    coalesce((
      select string_agg(tm.nome, ', ' order by tm.nome)
      from public.atendimento_tema att
      join public.tema tm on tm.id = att.tema_id
      where att.atendimento_id = t.id
    ), '') as temas,
    n.numero, n.tipo,
    case
      when t.status <> 'realizado' then null
      when t.solicitou_retorno is false then 'encerrado'
      when t.solicitou_retorno is null then null
      when exists (
        select 1 from public.atendimento f
        where f.acompanhamento_id = t.acompanhamento_id and f.status = 'agendado' and f.inicio > t.inicio
      ) then 'agendado'
      when exists (
        select 1 from public.atendimento f
        where f.acompanhamento_id = t.acompanhamento_id and f.status = 'realizado' and f.inicio > t.inicio
      ) then 'encerrado'
      else 'pendente'
    end as retorno_status
  from public.atendimento t
  join public.acompanhamento c on c.id = t.acompanhamento_id
  join public.aluno al on al.id = c.aluno_id
  join public.membro_equipe m on m.id = t.atendente_id
  left join public.atendimento_numerado n on n.id = t.id
  left join lateral (
    select v.matricula, cu.nome as curso
    from public.vinculo_academico v
    join public.curso cu on cu.id = v.curso_id
    where v.aluno_id = al.id
    order by (v.id = c.vinculo_academico_id) desc, v.ano_ingresso desc nulls last
    limit 1
  ) vp on true
) x;


-- ---------------------------------------------------------------------
-- 3. Funções de escrita atômica (security invoker)
-- ---------------------------------------------------------------------

-- Aluno + primeiro vínculo acadêmico.
create function public.cadastrar_aluno(p_dados jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v    jsonb := p_dados -> 'vinculo';
begin
  insert into public.aluno (nome, nome_social, email, data_nascimento)
  values (
    p_dados ->> 'nome',
    nullif(p_dados ->> 'nome_social', ''),
    p_dados ->> 'email',
    nullif(p_dados ->> 'data_nascimento', '')::date
  )
  returning id into v_id;

  if jsonb_typeof(v) = 'object' then
    insert into public.vinculo_academico
      (aluno_id, curso_id, matricula, ano_ingresso, forma_ingresso_id, veio_transferencia, cursou_outra_graduacao)
    values (
      v_id,
      (v ->> 'curso_id')::int,
      nullif(v ->> 'matricula', ''),
      (v ->> 'ano_ingresso')::smallint,
      (v ->> 'forma_ingresso_id')::int,
      (v ->> 'veio_transferencia')::boolean,
      (v ->> 'cursou_outra_graduacao')::boolean
    );
  end if;

  return v_id;
end;
$$;

-- Acompanhamento (e, se veio de uma solicitação, marca a solicitação como agendada).
-- Sem vínculo informado, usa o vínculo acadêmico mais recente do aluno.
create function public.iniciar_acompanhamento(p_dados jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id    uuid;
  v_aluno uuid := (p_dados ->> 'aluno_id')::uuid;
  v_vinc  uuid := (p_dados ->> 'vinculo_academico_id')::uuid;
  v_sol   uuid := (p_dados ->> 'solicitacao_id')::uuid;
begin
  if v_vinc is null then
    select v.id into v_vinc
    from public.vinculo_academico v
    where v.aluno_id = v_aluno
    order by v.ano_ingresso desc nulls last, v.criado_em desc
    limit 1;
  end if;

  insert into public.acompanhamento
    (aluno_id, vinculo_academico_id, solicitacao_id, canal_divulgacao_id, polo_id,
     responsavel_id, queixa_principal, data_inicio)
  values (
    v_aluno, v_vinc, v_sol,
    (p_dados ->> 'canal_divulgacao_id')::int,
    (p_dados ->> 'polo_id')::int,
    (p_dados ->> 'responsavel_id')::uuid,
    nullif(p_dados ->> 'queixa_principal', ''),
    coalesce((p_dados ->> 'data_inicio')::date, current_date)
  )
  returning id into v_id;

  if v_sol is not null then
    update public.solicitacao set status = 'agendada' where id = v_sol;
  end if;

  return v_id;
end;
$$;

-- Cria (p_id nulo) ou atualiza (p_id informado) um atendimento junto com o seu registro:
-- temas, intervenções, avaliações, materiais e encaminhamentos. Na atualização, cada lista
-- enviada SUBSTITUI a atual; lista ausente não é alterada. Também pode criar a consulta de
-- retorno já agendada (chave "retorno_agendado"). Tudo ou nada.
create function public.registrar_atendimento(p_id uuid, p_dados jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id    uuid := p_id;
  v_acomp uuid;
  r       jsonb := p_dados -> 'retorno_agendado';
begin
  if v_id is null then
    insert into public.atendimento
      (acompanhamento_id, atendente_id, inicio, duracao_minutos, modalidade, status,
       demanda_especifica, outras_demandas, resumo, observacoes, solicitou_retorno)
    values (
      (p_dados ->> 'acompanhamento_id')::uuid,
      (p_dados ->> 'atendente_id')::uuid,
      (p_dados ->> 'inicio')::timestamptz,
      (p_dados ->> 'duracao_minutos')::smallint,
      coalesce(p_dados ->> 'modalidade', 'presencial'),
      coalesce(p_dados ->> 'status', 'agendado'),
      p_dados ->> 'demanda_especifica',
      p_dados ->> 'outras_demandas',
      p_dados ->> 'resumo',
      p_dados ->> 'observacoes',
      (p_dados ->> 'solicitou_retorno')::boolean
    )
    returning id, acompanhamento_id into v_id, v_acomp;
  else
    -- Os registros saem antes do UPDATE: um atendimento realizado com registros
    -- não pode mudar de status (gatilho proteger_atendimento_realizado).
    if (p_dados ? 'status' and p_dados ->> 'status' <> 'realizado') or p_dados ? 'temas' then
      delete from public.atendimento_tema where atendimento_id = v_id;
    end if;
    if (p_dados ? 'status' and p_dados ->> 'status' <> 'realizado') or p_dados ? 'intervencoes' then
      delete from public.atendimento_intervencao where atendimento_id = v_id;
    end if;
    if (p_dados ? 'status' and p_dados ->> 'status' <> 'realizado') or p_dados ? 'avaliacoes' then
      delete from public.avaliacao_intervencao where atendimento_id = v_id;
    end if;
    if (p_dados ? 'status' and p_dados ->> 'status' <> 'realizado') or p_dados ? 'materiais' then
      delete from public.atendimento_material where atendimento_id = v_id;
    end if;
    if (p_dados ? 'status' and p_dados ->> 'status' <> 'realizado') or p_dados ? 'encaminhamentos' then
      delete from public.encaminhamento where atendimento_id = v_id;
    end if;

    update public.atendimento set
      atendente_id       = case when p_dados ? 'atendente_id'       then (p_dados ->> 'atendente_id')::uuid        else atendente_id end,
      inicio             = case when p_dados ? 'inicio'             then (p_dados ->> 'inicio')::timestamptz       else inicio end,
      duracao_minutos    = case when p_dados ? 'duracao_minutos'    then (p_dados ->> 'duracao_minutos')::smallint else duracao_minutos end,
      modalidade         = case when p_dados ? 'modalidade'         then p_dados ->> 'modalidade'                  else modalidade end,
      status             = case when p_dados ? 'status'             then p_dados ->> 'status'                      else status end,
      demanda_especifica = case when p_dados ? 'demanda_especifica' then p_dados ->> 'demanda_especifica'          else demanda_especifica end,
      outras_demandas    = case when p_dados ? 'outras_demandas'    then p_dados ->> 'outras_demandas'             else outras_demandas end,
      resumo             = case when p_dados ? 'resumo'             then p_dados ->> 'resumo'                      else resumo end,
      observacoes        = case when p_dados ? 'observacoes'        then p_dados ->> 'observacoes'                 else observacoes end,
      solicitou_retorno  = case when p_dados ? 'solicitou_retorno'  then (p_dados ->> 'solicitou_retorno')::boolean else solicitou_retorno end
    where id = v_id
    returning acompanhamento_id into v_acomp;

    if not found then
      raise exception 'Atendimento não encontrado.' using errcode = 'P0002';
    end if;
  end if;

  if jsonb_typeof(p_dados -> 'temas') = 'array' then
    insert into public.atendimento_tema (atendimento_id, tema_id)
    select distinct v_id, x::int
    from jsonb_array_elements_text(p_dados -> 'temas') as x;
  end if;

  if jsonb_typeof(p_dados -> 'intervencoes') = 'array' then
    insert into public.atendimento_intervencao (atendimento_id, intervencao_id, descricao)
    select v_id, (x ->> 'intervencao_id')::int, nullif(x ->> 'descricao', '')
    from jsonb_array_elements(p_dados -> 'intervencoes') as x;
  end if;

  if jsonb_typeof(p_dados -> 'avaliacoes') = 'array' then
    insert into public.avaliacao_intervencao (atendimento_id, intervencao_id, resultado, observacao)
    select v_id, (x ->> 'intervencao_id')::int, x ->> 'resultado', nullif(x ->> 'observacao', '')
    from jsonb_array_elements(p_dados -> 'avaliacoes') as x;
  end if;

  if jsonb_typeof(p_dados -> 'materiais') = 'array' then
    insert into public.atendimento_material (atendimento_id, material_id, forma_uso)
    select v_id, (x ->> 'material_id')::int, x ->> 'forma_uso'
    from jsonb_array_elements(p_dados -> 'materiais') as x;
  end if;

  if jsonb_typeof(p_dados -> 'encaminhamentos') = 'array' then
    insert into public.encaminhamento (atendimento_id, destino, motivo)
    select v_id, x ->> 'destino', nullif(x ->> 'motivo', '')
    from jsonb_array_elements(p_dados -> 'encaminhamentos') as x;
  end if;

  if jsonb_typeof(r) = 'object' then
    insert into public.atendimento (acompanhamento_id, atendente_id, inicio, modalidade, status)
    values (
      v_acomp,
      (r ->> 'atendente_id')::uuid,
      (r ->> 'inicio')::timestamptz,
      coalesce(r ->> 'modalidade', 'presencial'),
      'agendado'
    );
  end if;

  return v_id;
end;
$$;


-- ---------------------------------------------------------------------
-- 4. Registro de acessos (LGPD): quem consultou ou alterou o quê
--    Guarda só IDs e nomes de campos, nunca o conteúdo dos dados pessoais.
--    Qualquer membro grava o próprio acesso; só a administração lê; ninguém
--    altera nem apaga (não há GRANT de update/delete).
-- ---------------------------------------------------------------------
create table public.log_acesso (
  id          bigint generated always as identity primary key,
  ocorrido_em timestamptz not null default now(),
  membro_id   uuid        not null references public.membro_equipe (id),
  acao        text        not null,
  recurso     text        not null,
  recurso_id  text,
  ip          text,
  detalhes    jsonb
);
create index log_acesso_ocorrido_em_idx on public.log_acesso (ocorrido_em desc);
create index log_acesso_membro_id_idx   on public.log_acesso (membro_id, ocorrido_em desc);
create index log_acesso_recurso_idx     on public.log_acesso (recurso, recurso_id);

alter table public.log_acesso enable row level security;

create policy "Membro registra o próprio acesso" on public.log_acesso
  for insert to authenticated
  with check ((select private.eh_membro()) and membro_id = (select private.membro_atual_id()));
create policy "Administração lê" on public.log_acesso
  for select to authenticated
  using ((select private.eh_admin()));

comment on table public.log_acesso is 'Registro de acessos feito pelo back-end. Sem conteúdo de dados pessoais.';


-- ---------------------------------------------------------------------
-- 5. Permissões (por padrão nada novo fica exposto)
-- ---------------------------------------------------------------------
grant execute on function public.sem_acento(text)                 to authenticated;
grant execute on function public.cadastrar_aluno(jsonb)           to authenticated;
grant execute on function public.iniciar_acompanhamento(jsonb)    to authenticated;
grant execute on function public.registrar_atendimento(uuid, jsonb) to authenticated;

grant select on public.vw_retornos_pendentes,
                public.vw_alunos_lista,
                public.vw_atendimentos_lista to authenticated;

grant select, insert on public.log_acesso to authenticated;

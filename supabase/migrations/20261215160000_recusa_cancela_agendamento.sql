-- Ao recusar, a RPC encerra a solicitação e cancela o agendamento na mesma
-- atualização. A versão da confirmação não muda e a transição só é aceita
-- para o profissional designado, em atendimento pendente e agendado.
do $$
declare
  v_executor oid := (select oid from pg_catalog.pg_roles where rolname = 'proestudo_confirmacao_executor');
begin
  if v_executor is null
    or not exists (
      select 1 from pg_catalog.pg_proc p
      where p.oid = to_regprocedure('private.preparar_confirmacao_atendimento()')
        and p.proowner = v_executor and p.prosecdef
    )
    or not exists (
      select 1 from pg_catalog.pg_proc p
      where p.oid = to_regprocedure('public.responder_confirmacao_atendimento(uuid,boolean)')
        and p.proowner = v_executor and p.prosecdef
    ) then
    raise exception 'As funções de confirmação não pertencem ao executor SECURITY DEFINER.';
  end if;
end;
$$;

create temporary table pg_temp.proestudo_recusa_executor_membership (
  membership_added boolean not null,
  create_public_added boolean not null,
  create_private_added boolean not null
) on commit drop;

do $$
declare
  v_executor oid := (select oid from pg_catalog.pg_roles where rolname = 'proestudo_confirmacao_executor');
  v_super boolean;
  v_createrole boolean;
  v_can_set boolean;
  v_added boolean := false;
  v_create_public_added boolean := false;
  v_create_private_added boolean := false;
  v_server_version integer := current_setting('server_version_num')::integer;
begin
  select rolsuper, rolcreaterole into v_super, v_createrole
  from pg_catalog.pg_roles where rolname = current_user;

  if v_server_version >= 160000 then
    execute 'select pg_catalog.pg_has_role($1, $2, ''SET'')'
      into v_can_set using current_user, v_executor;
  else
    execute 'select pg_catalog.pg_has_role($1, $2, ''MEMBER'')'
      into v_can_set using current_user, v_executor;
  end if;

  if not coalesce(v_can_set, false) then
    if not v_super and not v_createrole then
      raise exception 'A sessão não pode assumir temporariamente o executor de confirmação.';
    end if;
    if v_server_version >= 160000 then
      execute format('grant %I to %I with set true, inherit false',
        'proestudo_confirmacao_executor', current_user);
    else
      execute format('grant %I to %I', 'proestudo_confirmacao_executor', current_user);
    end if;
    v_added := true;
  end if;

  if not has_schema_privilege('proestudo_confirmacao_executor', 'public', 'CREATE') then
    grant create on schema public to proestudo_confirmacao_executor;
    v_create_public_added := true;
  end if;
  if not has_schema_privilege('proestudo_confirmacao_executor', 'private', 'CREATE') then
    grant create on schema private to proestudo_confirmacao_executor;
    v_create_private_added := true;
  end if;

  insert into pg_temp.proestudo_recusa_executor_membership
    values (v_added, v_create_public_added, v_create_private_added);
end;
$$;

set role proestudo_confirmacao_executor;

create or replace function private.preparar_confirmacao_atendimento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ator record;
  v_caso record;
  v_relevante boolean;
  v_exige boolean;
begin
  select e.id, e.papel into v_ator from private.eu() e limit 1;

  if new.status = 'agendado' then
    select a.status, a.responsavel_id into v_caso
    from public.acompanhamento a
    where a.id = new.acompanhamento_id;

    if not found or v_caso.status <> 'ativo' or v_caso.responsavel_id is null
      or new.atendente_id is distinct from v_caso.responsavel_id then
      raise exception 'O profissional do agendamento precisa ser o responsável atual de um acompanhamento ativo.'
        using errcode = '23514';
    end if;

    if v_ator.id is null
      or (v_ator.papel not in ('administrador', 'supervisor') and new.atendente_id is distinct from v_ator.id) then
      raise exception 'Somente a administração, a supervisão ou o profissional designado pode criar ou alterar este agendamento.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' then
    v_exige := new.status = 'agendado'
      and coalesce(v_ator.papel in ('administrador', 'supervisor'), false)
      and new.atendente_id is distinct from v_ator.id;
    new.confirmacao_status := case when v_exige then 'pendente' else 'nao_requerida' end;
    new.confirmacao_versao := case when v_exige then 1 else 0 end;
    return new;
  end if;

  v_relevante := old.atendente_id is distinct from new.atendente_id
    or old.inicio is distinct from new.inicio
    or old.modalidade is distinct from new.modalidade
    or old.acompanhamento_id is distinct from new.acompanhamento_id
    or old.duracao_minutos is distinct from new.duracao_minutos
    or (old.status is distinct from new.status and new.status = 'agendado');

  if new.confirmacao_status is distinct from old.confirmacao_status then
    if v_ator.id is not null
      and old.status = 'agendado'
      and old.confirmacao_status = 'pendente'
      and (
        (new.status = 'agendado' and new.confirmacao_status = 'confirmado')
        or (new.status = 'cancelado' and new.confirmacao_status = 'recusado')
      )
      and old.atendente_id = v_ator.id
      and not v_relevante then
      new.confirmacao_versao := old.confirmacao_versao;
      return new;
    end if;
    raise exception 'O estado da confirmação só pode ser alterado pela operação de resposta autorizada.'
      using errcode = '42501';
  end if;

  if new.status <> 'agendado' then
    new.confirmacao_status := old.confirmacao_status;
    new.confirmacao_versao := old.confirmacao_versao;
  elsif v_relevante then
    v_exige := (old.confirmacao_status <> 'nao_requerida'
      and not (v_ator.papel in ('administrador', 'supervisor') and new.atendente_id = v_ator.id))
      or (v_ator.papel in ('administrador', 'supervisor') and new.atendente_id is distinct from v_ator.id);
    new.confirmacao_status := case when v_exige then 'pendente' else 'nao_requerida' end;
    new.confirmacao_versao := old.confirmacao_versao + 1;
  else
    new.confirmacao_status := old.confirmacao_status;
    new.confirmacao_versao := old.confirmacao_versao;
  end if;
  return new;
end;
$$;

create or replace function public.responder_confirmacao_atendimento(p_id uuid, p_aceita boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membro uuid;
begin
  v_membro := private.membro_atual_id();
  if v_membro is null then
    raise exception 'Sessão inválida.' using errcode = '42501';
  end if;

  if p_aceita is null then
    raise exception 'Informe aceitar ou recusar a solicitação.' using errcode = '22023';
  end if;

  perform 1
  from public.atendimento t
  join public.acompanhamento a on a.id = t.acompanhamento_id
  where t.id = p_id
    and t.atendente_id = v_membro
    and a.status = 'ativo' and a.responsavel_id = v_membro
    and t.status = 'agendado'
    and t.confirmacao_status = 'pendente'
  for update of t;

  if not found then
    raise exception 'A solicitação não está pendente ou não pertence ao usuário autenticado.'
      using errcode = 'P0002';
  end if;

  update public.atendimento
  set confirmacao_status = case when p_aceita then 'confirmado' else 'recusado' end,
      status = case when p_aceita then 'agendado' else 'cancelado' end
  where id = p_id
    and atendente_id = v_membro
    and status = 'agendado'
    and confirmacao_status = 'pendente';

  if not found then
    raise exception 'A solicitação já foi respondida ou alterada.' using errcode = 'P0002';
  end if;
  return case when p_aceita then 'confirmado' else 'recusado' end;
end;
$$;

revoke all on function public.responder_confirmacao_atendimento(uuid, boolean)
  from public, anon, service_role;
grant execute on function public.responder_confirmacao_atendimento(uuid, boolean)
  to authenticated;

reset role;

revoke update on public.atendimento from proestudo_confirmacao_executor;
do $$
declare
  v_coluna record;
begin
  for v_coluna in
    select a.attname from pg_catalog.pg_attribute a
    where a.attrelid = 'public.atendimento'::regclass
      and a.attnum > 0 and not a.attisdropped
  loop
    execute format('revoke update (%I) on public.atendimento from proestudo_confirmacao_executor', v_coluna.attname);
  end loop;
end;
$$;
grant update (confirmacao_status, status) on public.atendimento to proestudo_confirmacao_executor;

do $$
declare
  v_membership_added boolean;
  v_create_public_added boolean;
  v_create_private_added boolean;
begin
  if has_column_privilege('authenticated', 'public.atendimento', 'confirmacao_status', 'UPDATE')
    or not has_column_privilege('proestudo_confirmacao_executor', 'public.atendimento', 'confirmacao_status', 'UPDATE')
    or not has_column_privilege('proestudo_confirmacao_executor', 'public.atendimento', 'status', 'UPDATE') then
    raise exception 'Os privilégios para responder à confirmação não correspondem ao fluxo esperado.';
  end if;

  select membership_added, create_public_added, create_private_added
    into strict v_membership_added, v_create_public_added, v_create_private_added
  from pg_temp.proestudo_recusa_executor_membership;
  if v_membership_added then
    execute format('revoke %I from %I', 'proestudo_confirmacao_executor', current_user);
  end if;
  if v_create_public_added then
    revoke create on schema public from proestudo_confirmacao_executor;
  end if;
  if v_create_private_added then
    revoke create on schema private from proestudo_confirmacao_executor;
  end if;
  drop table pg_temp.proestudo_recusa_executor_membership;
end;
$$;

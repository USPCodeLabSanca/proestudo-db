-- Remove chamadas diretas a auth.uid() das funções SECURITY DEFINER
-- pertencentes a proestudo_confirmacao_executor. A identidade continua sendo
-- obtida pelo helper validado private.eu()/private.membro_atual_id(), cujo
-- owner postgres tem acesso ao auth.uid() e ao vínculo de usuário.
-- Nenhum privilégio é concedido no schema auth.

-- Guarda somente quais privilégios temporários esta migration acrescentar,
-- para não revogar memberships ou CREATE que já existiam.
create temporary table proestudo_confirmacao_mig_state (
  membership_added boolean not null,
  create_public_added boolean not null,
  create_private_added boolean not null
) on commit drop;

do $$
declare
  v_actor_oid oid;
  v_executor_oid oid;
  v_postgres_oid oid;
  v_actor_superuser boolean;
  v_actor_createrole boolean;
  v_can_set boolean;
  v_membership_exists boolean;
  v_add_membership boolean := false;
  v_add_create_public boolean := false;
  v_add_create_private boolean := false;
  v_server_version integer := current_setting('server_version_num')::integer;
  v_functions integer;
  v_bad_owners text;
begin
  select oid, rolsuper, rolcreaterole
    into v_actor_oid, v_actor_superuser, v_actor_createrole
  from pg_catalog.pg_roles
  where rolname = current_user;

  select oid into v_executor_oid
  from pg_catalog.pg_roles
  where rolname = 'proestudo_confirmacao_executor';

  select oid into v_postgres_oid
  from pg_catalog.pg_roles
  where rolname = 'postgres';

  if v_actor_oid is null or v_executor_oid is null or v_postgres_oid is null then
    raise exception 'Não foi possível identificar o usuário atual, postgres ou proestudo_confirmacao_executor.'
      using errcode = '42704';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('private.eu()')
      and p.proowner = v_postgres_oid and p.prosecdef
  ) or not exists (
    select 1
    from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('private.membro_atual_id()')
      and p.proowner = v_postgres_oid and p.prosecdef
  ) or not has_schema_privilege(v_postgres_oid, 'auth', 'USAGE')
    or not has_function_privilege(v_postgres_oid, 'auth.uid()'::regprocedure, 'EXECUTE')
    or not has_table_privilege(v_postgres_oid, 'auth.users', 'SELECT') then
    raise exception 'Os helpers private.eu()/private.membro_atual_id() ou os privilégios atuais do owner postgres não permitem validar a identidade autenticada.'
      using errcode = '42501';
  end if;

  if not has_function_privilege('proestudo_confirmacao_executor', 'private.eu()', 'EXECUTE')
    or not has_function_privilege('proestudo_confirmacao_executor', 'private.membro_atual_id()', 'EXECUTE') then
    raise exception 'proestudo_confirmacao_executor precisa dos grants existentes de execução nos helpers private.eu() e private.membro_atual_id().' using errcode = '42501';
  end if;

  select count(*),
         string_agg(p.oid::regprocedure::text, ', ' order by p.oid::regprocedure::text)
           filter (where p.proowner <> v_executor_oid or not p.prosecdef)
    into v_functions, v_bad_owners
  from pg_catalog.pg_proc p
  where p.oid in (
    to_regprocedure('private.preparar_confirmacao_atendimento()')::oid,
    to_regprocedure('public.responder_confirmacao_atendimento(uuid,boolean)')::oid,
    to_regprocedure('public.reenviar_email_confirmacao_atendimento(uuid)')::oid,
    to_regprocedure('public.estado_email_confirmacao_atendimento(uuid)')::oid
  );

  if v_functions <> 4 then
    raise exception 'Uma ou mais funções de confirmação esperadas não existem; nenhuma alteração foi feita.'
      using errcode = '42704';
  end if;
  if v_bad_owners is not null then
    raise exception 'As funções precisam pertencer a proestudo_confirmacao_executor e ser SECURITY DEFINER: %', v_bad_owners
      using errcode = '42501';
  end if;

  if v_server_version >= 160000 then
    execute 'select pg_catalog.pg_has_role($1, $2, ''SET'')'
      into v_can_set using current_user, v_executor_oid;
  else
    execute 'select pg_catalog.pg_has_role($1, $2, ''MEMBER'')'
      into v_can_set using current_user, v_executor_oid;
  end if;

  select exists (
    select 1 from pg_catalog.pg_auth_members
    where roleid = v_executor_oid and member = v_actor_oid
  ) into v_membership_exists;

  if not coalesce(v_can_set, false) then
    if v_membership_exists then
      raise exception 'A sessão já tem uma membership sem capacidade de SET ROLE para proestudo_confirmacao_executor; ajuste-a fora desta migration.'
        using errcode = '42501';
    end if;

    if not v_actor_superuser and not v_actor_createrole then
      raise exception 'A sessão não pode conceder a membership temporária necessária para assumir proestudo_confirmacao_executor.'
        using errcode = '42501';
    end if;

    if v_server_version >= 160000 then
      execute format('grant %I to %I with set true, inherit false', 'proestudo_confirmacao_executor', current_user);
    else
      execute format('grant %I to %I', 'proestudo_confirmacao_executor', current_user);
    end if;
    v_add_membership := true;

    if v_server_version >= 160000 then
      execute 'select pg_catalog.pg_has_role($1, $2, ''SET'')'
        into v_can_set using current_user, v_executor_oid;
    else
      execute 'select pg_catalog.pg_has_role($1, $2, ''MEMBER'')'
        into v_can_set using current_user, v_executor_oid;
    end if;
    if not coalesce(v_can_set, false) then
      raise exception 'Não foi possível assumir proestudo_confirmacao_executor.' using errcode = '42501';
    end if;
  end if;

  if not has_schema_privilege('proestudo_confirmacao_executor', 'public', 'CREATE') then
    execute 'grant create on schema public to proestudo_confirmacao_executor';
    v_add_create_public := true;
  end if;
  if not has_schema_privilege('proestudo_confirmacao_executor', 'private', 'CREATE') then
    execute 'grant create on schema private to proestudo_confirmacao_executor';
    v_add_create_private := true;
  end if;

  insert into pg_temp.proestudo_confirmacao_mig_state
    values (v_add_membership, v_add_create_public, v_add_create_private);
end;
$$;

set role proestudo_confirmacao_executor;

-- O actor vem do helper SECURITY DEFINER private.eu(), que associa o JWT
-- validado ao membro ativo e com e-mail confirmado. O cliente não fornece ID.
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
      and old.status = 'agendado' and new.status = 'agendado'
      and old.confirmacao_status = 'pendente'
      and new.confirmacao_status in ('confirmado', 'recusado')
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
  v_status text;
begin
  v_membro := private.membro_atual_id();
  if v_membro is null then
    raise exception 'Sessão inválida.' using errcode = '42501';
  end if;

  select t.confirmacao_status into v_status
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
  if p_aceita is null then
    raise exception 'Informe aceitar ou recusar a solicitação.' using errcode = '22023';
  end if;

  update public.atendimento
  set confirmacao_status = case when p_aceita then 'confirmado' else 'recusado' end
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

create or replace function public.reenviar_email_confirmacao_atendimento(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_atendimento record;
  v_destinatario record;
begin
  if not exists (
    select 1 from private.eu() e where e.papel in ('administrador', 'supervisor')
  ) then
    raise exception 'Somente a administração ou supervisão pode solicitar reenvio.' using errcode = '42501';
  end if;

  select t.id, t.confirmacao_versao, t.atendente_id, t.inicio, t.modalidade
    into v_atendimento
  from public.atendimento t
  where t.id = p_id and t.status = 'agendado' and t.confirmacao_status = 'pendente';
  if not found then
    raise exception 'O atendimento não está aguardando confirmação.' using errcode = 'P0002';
  end if;

  select m.id, m.email, m.nome into v_destinatario
  from public.membro_equipe m
  where m.id = v_atendimento.atendente_id and m.ativo and m.conta_configurada;
  if not found then
    raise exception 'O profissional designado não está ativo ou não concluiu a configuração da conta.'
      using errcode = '23514';
  end if;

  insert into private.confirmacao_email_outbox (
    atendimento_id, confirmacao_versao, destinatario_id, destinatario_email,
    destinatario_nome, inicio, modalidade, estado, tentativas, disponivel_em,
    bloqueado_em, enviado_em, message_id, ultimo_erro
  ) values (
    v_atendimento.id, v_atendimento.confirmacao_versao, v_destinatario.id,
    v_destinatario.email, v_destinatario.nome, v_atendimento.inicio,
    v_atendimento.modalidade, 'pendente', 0, now(), null, null, null, null
  ) on conflict (atendimento_id, confirmacao_versao) do update
    set destinatario_id = excluded.destinatario_id,
        destinatario_email = excluded.destinatario_email,
        destinatario_nome = excluded.destinatario_nome,
        inicio = excluded.inicio,
        modalidade = excluded.modalidade,
        estado = case when private.confirmacao_email_outbox.estado = 'processando'
          then 'processando' else 'pendente' end,
        tentativas = case when private.confirmacao_email_outbox.estado = 'processando'
          then private.confirmacao_email_outbox.tentativas else 0 end,
        disponivel_em = now(),
        bloqueado_em = case when private.confirmacao_email_outbox.estado = 'processando'
          then private.confirmacao_email_outbox.bloqueado_em else null end,
        enviado_em = null, message_id = null, ultimo_erro = null;
  return 'pendente';
end;
$$;

create or replace function public.estado_email_confirmacao_atendimento(p_id uuid)
returns table (estado text, tentativas integer, ultimo_erro text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.eu() e where e.papel in ('administrador', 'supervisor')
  ) then
    raise exception 'Somente a administração ou supervisão pode consultar o estado do e-mail.' using errcode = '42501';
  end if;

  return query
    select o.estado, o.tentativas, o.ultimo_erro
    from private.confirmacao_email_outbox o
    join public.atendimento t on t.id = o.atendimento_id and t.confirmacao_versao = o.confirmacao_versao
    where t.id = p_id and t.status = 'agendado' and t.confirmacao_status = 'pendente'
    order by o.criado_em desc limit 1;
end;
$$;

revoke all on function private.preparar_confirmacao_atendimento() from public, anon, authenticated, service_role;
revoke all on function public.responder_confirmacao_atendimento(uuid, boolean) from public, anon, service_role;
grant execute on function public.responder_confirmacao_atendimento(uuid, boolean) to authenticated;
revoke all on function public.reenviar_email_confirmacao_atendimento(uuid) from public, anon, service_role;
grant execute on function public.reenviar_email_confirmacao_atendimento(uuid) to authenticated;
revoke all on function public.estado_email_confirmacao_atendimento(uuid) from public, anon, service_role;
grant execute on function public.estado_email_confirmacao_atendimento(uuid) to authenticated;

reset role;

do $$
declare
  v_state record;
begin
  select * into strict v_state from pg_temp.proestudo_confirmacao_mig_state;

  if v_state.create_public_added then
    execute 'revoke create on schema public from proestudo_confirmacao_executor';
  end if;
  if v_state.create_private_added then
    execute 'revoke create on schema private from proestudo_confirmacao_executor';
  end if;
  if v_state.membership_added then
    execute format('revoke %I from %I', 'proestudo_confirmacao_executor', current_user);
  end if;
end;
$$;

drop table pg_temp.proestudo_confirmacao_mig_state;

-- Falha fechada se alguma função não mantiver owner, SECURITY DEFINER,
-- grants esperados ou se restar auth.uid() diretamente no corpo redefinido.
do $$
declare
  v_executor oid := (select oid from pg_catalog.pg_roles where rolname = 'proestudo_confirmacao_executor');
  v_oid oid;
begin
  foreach v_oid in array array[
    to_regprocedure('private.preparar_confirmacao_atendimento()')::oid,
    to_regprocedure('public.responder_confirmacao_atendimento(uuid,boolean)')::oid,
    to_regprocedure('public.reenviar_email_confirmacao_atendimento(uuid)')::oid,
    to_regprocedure('public.estado_email_confirmacao_atendimento(uuid)')::oid
  ] loop
    if (select p.proowner <> v_executor or not p.prosecdef
        or position('auth.uid' in lower(pg_get_functiondef(p.oid))) > 0
        from pg_catalog.pg_proc p where p.oid = v_oid) then
      raise exception 'Validação final falhou para a função %.', v_oid::regprocedure
        using errcode = '42501';
    end if;
  end loop;

  if not has_function_privilege('authenticated', 'public.responder_confirmacao_atendimento(uuid,boolean)', 'EXECUTE')
    or has_function_privilege('anon', 'public.responder_confirmacao_atendimento(uuid,boolean)', 'EXECUTE')
    or has_function_privilege('service_role', 'public.responder_confirmacao_atendimento(uuid,boolean)', 'EXECUTE')
    or not has_function_privilege('authenticated', 'public.reenviar_email_confirmacao_atendimento(uuid)', 'EXECUTE')
    or has_function_privilege('anon', 'public.reenviar_email_confirmacao_atendimento(uuid)', 'EXECUTE')
    or has_function_privilege('service_role', 'public.reenviar_email_confirmacao_atendimento(uuid)', 'EXECUTE')
    or not has_function_privilege('authenticated', 'public.estado_email_confirmacao_atendimento(uuid)', 'EXECUTE')
    or has_function_privilege('anon', 'public.estado_email_confirmacao_atendimento(uuid)', 'EXECUTE')
    or has_function_privilege('service_role', 'public.estado_email_confirmacao_atendimento(uuid)', 'EXECUTE') then
    raise exception 'Validação final falhou nos grants das RPCs de confirmação.' using errcode = '42501';
  end if;
end;
$$;

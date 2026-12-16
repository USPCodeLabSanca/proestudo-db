-- A resposta da confirmação é uma operação estreita: o atendente só pode
-- mudar confirmacao_status do próprio agendamento pendente.
--
-- O USING autoriza a linha antiga pelo membro autenticado. O WITH CHECK valida
-- o estado final. Como o executor recebe UPDATE somente em confirmacao_status,
-- atendente_id e os demais dados não podem ser alterados por esta operação.
-- A RPC SECURITY DEFINER valida novamente identidade, responsável atual,
-- acompanhamento ativo e estado pendente antes de executar o UPDATE.

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_roles
    where rolname = 'proestudo_confirmacao_executor'
      and not rolsuper and not rolbypassrls and not rolcanlogin
  ) then
    raise exception 'O papel executor de confirmação não existe ou não possui os atributos seguros esperados.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('public.responder_confirmacao_atendimento(uuid,boolean)')
      and p.proowner = (select oid from pg_catalog.pg_roles where rolname = 'proestudo_confirmacao_executor')
      and p.prosecdef
  ) then
    raise exception 'A RPC de resposta não pertence ao executor sem login; migração interrompida.';
  end if;
end;
$$;

create temporary table pg_temp.confirmacao_executor_membership_added (
  value boolean not null
) on commit drop;

do $$
declare
  v_actor_oid oid;
  v_executor_oid oid;
  v_actor_superuser boolean;
  v_actor_createrole boolean;
  v_can_set boolean;
  v_membership_exists boolean;
  v_added boolean := false;
  v_server_version integer := current_setting('server_version_num')::integer;
begin
  select oid, rolsuper, rolcreaterole
    into v_actor_oid, v_actor_superuser, v_actor_createrole
  from pg_catalog.pg_roles where rolname = current_user;
  select oid into v_executor_oid
  from pg_catalog.pg_roles where rolname = 'proestudo_confirmacao_executor';

  if v_server_version >= 160000 then
    execute 'select pg_catalog.pg_has_role($1, $2, ''SET'')'
      into v_can_set using current_user, v_executor_oid;
  else
    execute 'select pg_catalog.pg_has_role($1, $2, ''MEMBER'')'
      into v_can_set using current_user, v_executor_oid;
  end if;

  if not coalesce(v_can_set, false) then
    select exists (
      select 1 from pg_catalog.pg_auth_members
      where roleid = v_executor_oid and member = v_actor_oid
    ) into v_membership_exists;

    if v_membership_exists then
      raise exception 'A sessão já possui uma membership do executor sem capacidade de SET ROLE.';
    end if;
    if not v_actor_superuser and not v_actor_createrole then
      raise exception 'A sessão não pode assumir temporariamente o papel executor de confirmação.';
    end if;

    if v_server_version >= 160000 then
      execute format(
        'grant %I to %I with set true, inherit false',
        'proestudo_confirmacao_executor', current_user
      );
    else
      execute format('grant %I to %I', 'proestudo_confirmacao_executor', current_user);
    end if;
    v_added := true;
  end if;

  insert into pg_temp.confirmacao_executor_membership_added values (v_added);
end;
$$;

-- Remova qualquer privilégio amplo antigo e deixe somente a coluna de estado.
revoke update on public.atendimento from proestudo_confirmacao_executor;
do $$
declare
  v_coluna record;
begin
  for v_coluna in
    select a.attname
    from pg_catalog.pg_attribute a
    where a.attrelid = 'public.atendimento'::regclass
      and a.attnum > 0 and not a.attisdropped
  loop
    execute format(
      'revoke update (%I) on public.atendimento from proestudo_confirmacao_executor',
      v_coluna.attname
    );
  end loop;
end;
$$;
grant update (confirmacao_status) on public.atendimento to proestudo_confirmacao_executor;

drop policy if exists "Executor atualiza confirmação própria" on public.atendimento;
create policy "Executor atualiza confirmação própria" on public.atendimento
  for update to proestudo_confirmacao_executor
  using (
    status = 'agendado'
    and confirmacao_status = 'pendente'
    and atendente_id = (select private.membro_atual_id())
  )
  with check (
    status = 'agendado'
    and confirmacao_status in ('confirmado', 'recusado')
  );

-- A identidade é obtida pelo helper validado (owner postgres), sem exigir que
-- o papel executor tenha acesso ao schema auth ou execute auth.uid() diretamente.
do $$
declare
  v_def text := pg_get_functiondef(
    'public.responder_confirmacao_atendimento(uuid,boolean)'::regprocedure
  );
begin
  if position('auth.uid' in lower(v_def)) > 0 then
    raise exception 'A RPC de resposta ainda chama auth.uid() diretamente.';
  end if;
end;
$$;

set role proestudo_confirmacao_executor;

revoke all on function public.responder_confirmacao_atendimento(uuid, boolean)
  from public, anon, service_role;
grant execute on function public.responder_confirmacao_atendimento(uuid, boolean)
  to authenticated;

-- Remove o RPC temporário de diagnóstico que expunha valores internos da sessão.
drop function if exists public.diag_confirmacao_rls_tmp(uuid);

reset role;

drop function if exists private._diag_confirmacao_uid_tmp();

-- Falha fechada: authenticated não ganha escrita direta na coluna; o executor
-- só pode atualizar confirmacao_status.
do $$
declare
  v_coluna record;
begin
  if has_column_privilege('authenticated', 'public.atendimento', 'confirmacao_status', 'UPDATE')
    or not has_column_privilege('proestudo_confirmacao_executor', 'public.atendimento', 'confirmacao_status', 'UPDATE') then
    raise exception 'Os privilégios da coluna confirmacao_status não correspondem ao modelo esperado.';
  end if;

  for v_coluna in
    select a.attname
    from pg_catalog.pg_attribute a
    where a.attrelid = 'public.atendimento'::regclass
      and a.attnum > 0 and not a.attisdropped
      and a.attname <> 'confirmacao_status'
  loop
    if has_column_privilege(
      'proestudo_confirmacao_executor', 'public.atendimento', v_coluna.attname, 'UPDATE'
    ) then
      raise exception 'O executor ainda pode alterar a coluna public.atendimento.%', v_coluna.attname;
    end if;
  end loop;
end;
$$;

do $$
declare
  v_membership_added boolean;
begin
  select value into strict v_membership_added
  from pg_temp.confirmacao_executor_membership_added;
  if v_membership_added then
    execute format(
      'revoke %I from %I',
      'proestudo_confirmacao_executor', current_user
    );
  end if;
  drop table pg_temp.confirmacao_executor_membership_added;
end;
$$;

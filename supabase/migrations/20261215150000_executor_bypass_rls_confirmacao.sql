-- A RPC continua validando identidade, profissional designado, responsável
-- atual, acompanhamento ativo e estado pendente. O papel executor é NOLOGIN,
-- sem superuser e só recebe UPDATE da coluna confirmacao_status. BYPASSRLS
-- permite que a RPC SECURITY DEFINER execute a transição sem ser bloqueada
-- pelo PostgREST/RLS depois dessas verificações explícitas.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_roles
    where rolname = 'proestudo_confirmacao_executor'
      and not rolsuper and not rolcanlogin
  ) then
    raise exception 'O papel executor não possui os atributos seguros esperados.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('public.responder_confirmacao_atendimento(uuid,boolean)')
      and p.proowner = (select oid from pg_catalog.pg_roles where rolname = 'proestudo_confirmacao_executor')
      and p.prosecdef
  ) then
    raise exception 'A RPC de resposta não pertence ao executor SECURITY DEFINER.';
  end if;
end;
$$;

alter role proestudo_confirmacao_executor bypassrls;

do $$
declare
  v_coluna record;
begin
  if not (select rolbypassrls and not rolsuper and not rolcanlogin
          from pg_catalog.pg_roles where rolname = 'proestudo_confirmacao_executor')
    or has_column_privilege('authenticated', 'public.atendimento', 'confirmacao_status', 'UPDATE')
    or not has_column_privilege('proestudo_confirmacao_executor', 'public.atendimento', 'confirmacao_status', 'UPDATE')
    or not has_function_privilege('authenticated', 'public.responder_confirmacao_atendimento(uuid,boolean)', 'EXECUTE')
    or has_function_privilege('anon', 'public.responder_confirmacao_atendimento(uuid,boolean)', 'EXECUTE')
    or has_function_privilege('service_role', 'public.responder_confirmacao_atendimento(uuid,boolean)', 'EXECUTE') then
    raise exception 'As permissões finais da RPC de confirmação não correspondem ao fluxo esperado.';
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
      raise exception 'O executor ainda pode alterar public.atendimento.%', v_coluna.attname;
    end if;
  end loop;
end;
$$;

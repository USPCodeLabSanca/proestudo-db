-- A RPC valida o estado final e o gatilho valida a transição pendente ->
-- confirmado/recusado. A policy RLS restringe a linha antiga ao profissional
-- responsável. Repetir o check do estado na WITH CHECK estava rejeitando o
-- UPDATE executado pela RPC SECURITY DEFINER no ambiente PostgREST.
--
-- O executor não tem LOGIN nem BYPASSRLS e authenticated não possui UPDATE
-- direto em confirmacao_status. A única entrada pública é a RPC validada.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_roles
    where rolname = 'proestudo_confirmacao_executor'
      and not rolsuper and not rolbypassrls and not rolcanlogin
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

drop policy if exists "Executor atualiza confirmação própria" on public.atendimento;
create policy "Executor atualiza confirmação própria" on public.atendimento
  for update to proestudo_confirmacao_executor
  using (
    status = 'agendado'
    and confirmacao_status = 'pendente'
    and atendente_id = (select private.membro_atual_id())
  )
  with check (true);

do $$
begin
  if has_column_privilege('authenticated', 'public.atendimento', 'confirmacao_status', 'UPDATE')
    or not has_column_privilege('proestudo_confirmacao_executor', 'public.atendimento', 'confirmacao_status', 'UPDATE')
    or has_function_privilege('anon', 'public.responder_confirmacao_atendimento(uuid,boolean)', 'EXECUTE')
    or not has_function_privilege('authenticated', 'public.responder_confirmacao_atendimento(uuid,boolean)', 'EXECUTE') then
    raise exception 'As permissões da RPC ou da coluna confirmacao_status não correspondem ao fluxo esperado.';
  end if;
end;
$$;

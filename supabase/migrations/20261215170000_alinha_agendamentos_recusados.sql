-- Corrige registros recusados antes da transição automática de status.
do $$
begin
  if position(
    'else ''cancelado''' in lower(
      pg_get_functiondef('public.responder_confirmacao_atendimento(uuid,boolean)'::regprocedure)
    )
  ) = 0 then
    raise exception 'A RPC de resposta ainda não cancela agendamentos recusados.';
  end if;
end;
$$;

update public.atendimento
set status = 'cancelado'
where status = 'agendado'
  and confirmacao_status = 'recusado';

do $$
begin
  if exists (
    select 1 from public.atendimento
    where status = 'agendado' and confirmacao_status = 'recusado'
  ) then
    raise exception 'Ainda há agendamentos recusados com status agendado.';
  end if;
end;
$$;

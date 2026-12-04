-- =====================================================================
-- ProEstudo · Relatórios · Gráfico 5: atendimentos por status no período
--
-- Uma linha com a contagem de atendimentos de cada status, considerando
-- os atendimentos com "inicio" dentro do período:
--   agendado (ainda não marcado como realizado/falta/...), realizado,
--   falta, reagendado e cancelado.
-- O polo vem de acompanhamento.polo_id.
--
-- Só números agregados; security invoker (respeita o RLS).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_atendimentos_por_status(
  p_polo_id  int,
  p_inicio   timestamptz,
  p_fim      timestamptz
)
returns table (
  agendados    int,
  realizados   int,
  faltas       int,
  reagendados  int,
  cancelados   int
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    count(*) filter (where a.status = 'agendado')::int,
    count(*) filter (where a.status = 'realizado')::int,
    count(*) filter (where a.status = 'falta')::int,
    count(*) filter (where a.status = 'reagendado')::int,
    count(*) filter (where a.status = 'cancelado')::int
  from public.atendimento a
  join public.acompanhamento c on c.id = a.acompanhamento_id
  where a.inicio >= p_inicio
    and a.inicio <  p_fim
    and c.polo_id = p_polo_id
$$;

revoke all on function public.relatorio_atendimentos_por_status(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_atendimentos_por_status(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_atendimentos_por_status(int, timestamptz, timestamptz) is
  'Relatório (gráfico 5): quantidade de atendimentos por status (agendado, realizado, falta, reagendado, cancelado) em um polo, no período [inicio, fim). Só números agregados; respeita o RLS (security invoker).';

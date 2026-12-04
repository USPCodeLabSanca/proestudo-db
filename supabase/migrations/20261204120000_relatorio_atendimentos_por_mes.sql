-- =====================================================================
-- ProEstudo · Relatórios · Gráfico 2: atendimentos realizados por mês
--
-- Uma linha por mês do período, inclusive os meses sem atendimento
-- (valor 0), para o gráfico mostrar a série completa.
--
--   • Atendimentos realizados: linhas de "atendimento" com status
--     'realizado' e "inicio" dentro do período.
--   • O mês é contado no fuso de São Paulo (o mesmo dos filtros da tela).
--   • O polo vem de acompanhamento.polo_id.
--
-- Só números agregados; security invoker (respeita o RLS).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_atendimentos_por_mes(
  p_polo_id  int,
  p_inicio   timestamptz,
  p_fim      timestamptz
)
returns table (
  mes                      date,
  atendimentos_realizados  int
)
language sql
stable
security invoker
set search_path = ''
as $$
  with meses as (
    select generate_series(
      date_trunc('month', p_inicio at time zone 'America/Sao_Paulo'),
      (p_fim at time zone 'America/Sao_Paulo') - interval '1 microsecond',
      interval '1 month'
    ) as mes
  ),
  contagem as (
    select
      date_trunc('month', a.inicio at time zone 'America/Sao_Paulo') as mes,
      count(*) as total
    from public.atendimento a
    join public.acompanhamento c on c.id = a.acompanhamento_id
    where a.status = 'realizado'
      and a.inicio >= p_inicio
      and a.inicio <  p_fim
      and c.polo_id = p_polo_id
    group by 1
  )
  select
    m.mes::date,
    coalesce(ct.total, 0)::int
  from meses m
  left join contagem ct on ct.mes = m.mes
  order by m.mes
$$;

revoke all on function public.relatorio_atendimentos_por_mes(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_atendimentos_por_mes(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_atendimentos_por_mes(int, timestamptz, timestamptz) is
  'Relatório (gráfico 2): atendimentos realizados por mês (fuso America/Sao_Paulo) em um polo, no período [inicio, fim), com 0 nos meses sem atendimento. Só números agregados; respeita o RLS (security invoker).';

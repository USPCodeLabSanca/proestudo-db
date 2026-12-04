-- =====================================================================
-- ProEstudo · Relatórios · Gráfico 3: solicitações recebidas por mês
--
-- Uma linha por mês do período, inclusive os meses sem solicitação
-- (valor 0).
--
--   • Conta as linhas de "solicitacao" do polo (solicitacao.polo_id) com
--     "recebida_em" dentro do período, qualquer que seja o status
--     (pendente, agendada, sem retorno ou cancelada): é tudo o que chegou.
--   • O mês é contado no fuso de São Paulo.
--
-- Só números agregados; security invoker (respeita o RLS: quem não é da
-- administração só vê as solicitações do próprio polo).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_solicitacoes_por_mes(
  p_polo_id  int,
  p_inicio   timestamptz,
  p_fim      timestamptz
)
returns table (
  mes           date,
  solicitacoes  int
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
      date_trunc('month', s.recebida_em at time zone 'America/Sao_Paulo') as mes,
      count(*) as total
    from public.solicitacao s
    where s.recebida_em >= p_inicio
      and s.recebida_em <  p_fim
      and s.polo_id = p_polo_id
    group by 1
  )
  select
    m.mes::date,
    coalesce(ct.total, 0)::int
  from meses m
  left join contagem ct on ct.mes = m.mes
  order by m.mes
$$;

revoke all on function public.relatorio_solicitacoes_por_mes(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_solicitacoes_por_mes(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_solicitacoes_por_mes(int, timestamptz, timestamptz) is
  'Relatório (gráfico 3): solicitações recebidas por mês (fuso America/Sao_Paulo, qualquer status) em um polo, no período [inicio, fim), com 0 nos meses sem solicitação. Só números agregados; respeita o RLS (security invoker).';

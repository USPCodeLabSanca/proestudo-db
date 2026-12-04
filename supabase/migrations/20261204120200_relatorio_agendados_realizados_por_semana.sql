-- =====================================================================
-- ProEstudo · Relatórios · Gráfico 7: agendados × realizados por semana,
-- por estagiário
--
-- Uma linha por atendente × semana do período. Entram os atendentes
-- (atendimento.atendente_id) com pelo menos um atendimento no período;
-- as semanas sem atendimento aparecem com 0.
--
--   • Agendados: todos os atendimentos marcados para a semana, qualquer
--     que seja o status (agendado, realizado, falta, reagendado,
--     cancelado) — é o total que foi agendado.
--   • Realizados: os de status 'realizado'.
--   • Semana de segunda a domingo, no fuso de São Paulo; "semana" é a
--     data da segunda-feira (a primeira pode cair antes de p_inicio, mas
--     só contam atendimentos dentro do período).
--   • O nome vem de membro_equipe.nome (equipe, não aluno).
--   • O polo vem de acompanhamento.polo_id.
--
-- Só números agregados; security invoker (respeita o RLS).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_agendados_realizados_por_semana(
  p_polo_id  int,
  p_inicio   timestamptz,
  p_fim      timestamptz
)
returns table (
  atendente_id    uuid,
  atendente_nome  text,
  semana          date,
  agendados       int,
  realizados      int
)
language sql
stable
security invoker
set search_path = ''
as $$
  with base as (
    select
      a.atendente_id,
      date_trunc('week', a.inicio at time zone 'America/Sao_Paulo') as semana,
      a.status
    from public.atendimento a
    join public.acompanhamento c on c.id = a.acompanhamento_id
    where a.inicio >= p_inicio
      and a.inicio <  p_fim
      and c.polo_id = p_polo_id
  ),
  semanas as (
    select generate_series(
      date_trunc('week', p_inicio at time zone 'America/Sao_Paulo'),
      (p_fim at time zone 'America/Sao_Paulo') - interval '1 microsecond',
      interval '1 week'
    ) as semana
  ),
  atendentes as (
    select distinct b.atendente_id from base b
  )
  select
    t.atendente_id,
    coalesce(m.nome, 'Atendente sem nome'),
    s.semana::date,
    count(b.atendente_id)::int,
    (count(b.atendente_id) filter (where b.status = 'realizado'))::int
  from atendentes t
  cross join semanas s
  left join public.membro_equipe m on m.id = t.atendente_id
  left join base b on b.atendente_id = t.atendente_id and b.semana = s.semana
  group by t.atendente_id, m.nome, s.semana
  order by m.nome, t.atendente_id, s.semana
$$;

revoke all on function public.relatorio_agendados_realizados_por_semana(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_agendados_realizados_por_semana(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_agendados_realizados_por_semana(int, timestamptz, timestamptz) is
  'Relatório (gráfico 7): por atendente e por semana (segunda a domingo, fuso America/Sao_Paulo), atendimentos agendados (todos os marcados, qualquer status) e realizados em um polo, no período [inicio, fim), com 0 nas semanas sem atendimento. Só números agregados; respeita o RLS (security invoker).';

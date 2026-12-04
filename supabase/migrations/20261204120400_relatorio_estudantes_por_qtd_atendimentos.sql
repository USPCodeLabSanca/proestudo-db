-- =====================================================================
-- ProEstudo · Relatórios · Gráfico 8: estudantes por quantidade de
-- atendimentos realizados no período
--
-- Quantos estudantes tiveram 1, 2, 3... atendimentos realizados.
--
--   • Conta por aluno (acompanhamento.aluno_id), somando todos os
--     acompanhamentos dele no polo dentro do período.
--   • Uma linha para cada quantidade de 1 até a maior; as quantidades
--     que nenhum estudante teve aparecem com 0.
--   • A soma da coluna "estudantes" é igual a "estudantes atendidos" do
--     gráfico 1 (relatorio_estudantes_atendidos) no mesmo filtro.
--   • O polo vem de acompanhamento.polo_id.
--
-- Só números agregados; security invoker (respeita o RLS).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_estudantes_por_qtd_atendimentos(
  p_polo_id  int,
  p_inicio   timestamptz,
  p_fim      timestamptz
)
returns table (
  atendimentos  int,
  estudantes    int
)
language sql
stable
security invoker
set search_path = ''
as $$
  with por_aluno as (
    select c.aluno_id, count(*)::int as quantidade
    from public.atendimento a
    join public.acompanhamento c on c.id = a.acompanhamento_id
    where a.status = 'realizado'
      and a.inicio >= p_inicio
      and a.inicio <  p_fim
      and c.polo_id = p_polo_id
    group by c.aluno_id
  )
  select
    q.n::int,
    count(pa.aluno_id)::int
  from generate_series(1, (select coalesce(max(pa2.quantidade), 0) from por_aluno pa2)) as q (n)
  left join por_aluno pa on pa.quantidade = q.n
  group by q.n
  order by q.n
$$;

revoke all on function public.relatorio_estudantes_por_qtd_atendimentos(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_estudantes_por_qtd_atendimentos(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_estudantes_por_qtd_atendimentos(int, timestamptz, timestamptz) is
  'Relatório (gráfico 8): quantos estudantes tiveram 1, 2, 3... atendimentos realizados em um polo, no período [inicio, fim), de 1 até a maior quantidade (0 onde ninguém teve). Só números agregados; respeita o RLS (security invoker).';

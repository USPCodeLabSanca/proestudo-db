-- =====================================================================
-- ProEstudo · Relatórios · Gráfico 19: estudantes atendidos por como conheceram o ProEstudo
-- (canal de divulgação)
--
-- Perfil dos estudantes distintos com pelo menos 1 atendimento realizado
-- no período, no polo (acompanhamento.polo_id).
--
--   • Categoria: acompanhamento.canal_divulgacao_id → canal_divulgacao.nome
--     (o canal é do acompanhamento, não do vínculo).
--   • Se o estudante teve atendimentos em mais de um acompanhamento no
--     período, vale o acompanhamento do atendimento realizado mais recente.
--   • Sem canal informado: 'Não informado'.
--   • A soma de "estudantes" é igual a "estudantes atendidos" do gráfico 1.
--
-- Só números agregados; security invoker (respeita o RLS).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_perfil_canal_divulgacao(
  p_polo_id  int,
  p_inicio   timestamptz,
  p_fim      timestamptz
)
returns table (
  categoria   text,
  estudantes  int
)
language sql
stable
security invoker
set search_path = ''
as $$
  with estudantes as (
    select distinct on (c.aluno_id)
      c.aluno_id,
      c.canal_divulgacao_id
    from public.atendimento a
    join public.acompanhamento c on c.id = a.acompanhamento_id
    where a.status = 'realizado'
      and a.inicio >= p_inicio
      and a.inicio <  p_fim
      and c.polo_id = p_polo_id
    order by c.aluno_id, a.inicio desc, a.id desc
  )
  select
    coalesce(cd.nome, 'Não informado'),
    count(*)::int
  from estudantes e
  left join public.canal_divulgacao cd on cd.id = e.canal_divulgacao_id
  group by 1
  order by 2 desc, 1
$$;

revoke all on function public.relatorio_perfil_canal_divulgacao(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_perfil_canal_divulgacao(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_perfil_canal_divulgacao(int, timestamptz, timestamptz) is
  'Relatório (gráfico 19): estudantes distintos com atendimento realizado em um polo, no período [inicio, fim), por canal de divulgação, como conheceu o ProEstudo (do acompanhamento mais recente); ''Não informado'' quando não há dado. Só números agregados; respeita o RLS (security invoker).';

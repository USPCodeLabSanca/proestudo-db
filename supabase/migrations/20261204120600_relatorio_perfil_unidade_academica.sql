-- =====================================================================
-- ProEstudo · Relatórios · Gráfico 15: estudantes atendidos por
-- centro/instituto
--
-- Perfil dos estudantes distintos com pelo menos 1 atendimento realizado
-- no período, no polo (acompanhamento.polo_id).
--
--   • O curso vem do vínculo do acompanhamento
--     (acompanhamento.vinculo_academico_id → vinculo_academico → curso →
--     unidade_academica.sigla).
--   • Se o estudante teve atendimentos em mais de um acompanhamento no
--     período, vale o acompanhamento do atendimento realizado mais recente.
--   • Sem vínculo informado: 'Não informado'.
--   • A soma de "estudantes" é igual a "estudantes atendidos" do gráfico 1.
--
-- Só números agregados; security invoker (respeita o RLS).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_perfil_unidade_academica(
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
      c.vinculo_academico_id
    from public.atendimento a
    join public.acompanhamento c on c.id = a.acompanhamento_id
    where a.status = 'realizado'
      and a.inicio >= p_inicio
      and a.inicio <  p_fim
      and c.polo_id = p_polo_id
    order by c.aluno_id, a.inicio desc, a.id desc
  )
  select
    coalesce(u.sigla, 'Não informado'),
    count(*)::int
  from estudantes e
  left join public.vinculo_academico v on v.id = e.vinculo_academico_id
  left join public.curso cu            on cu.id = v.curso_id
  left join public.unidade_academica u on u.id = cu.unidade_academica_id
  group by 1
  order by 2 desc, 1
$$;

revoke all on function public.relatorio_perfil_unidade_academica(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_perfil_unidade_academica(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_perfil_unidade_academica(int, timestamptz, timestamptz) is
  'Relatório (gráfico 15): estudantes distintos com atendimento realizado em um polo, no período [inicio, fim), por centro/instituto (sigla da unidade acadêmica do vínculo do acompanhamento mais recente; ''Não informado'' sem vínculo). Só números agregados; respeita o RLS (security invoker).';

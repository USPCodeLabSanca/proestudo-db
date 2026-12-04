-- =====================================================================
-- ProEstudo · Relatórios · Gráfico 9: estudantes atendidos por nível do curso
--
-- Perfil dos estudantes distintos com pelo menos 1 atendimento realizado
-- no período, no polo (acompanhamento.polo_id).
--
--   • Categoria: vinculo_academico.curso_id → curso.nivel, escrito como
--     'Graduação', 'Pós-graduação' ou 'Outro'.
--   • Se o estudante teve atendimentos em mais de um acompanhamento no
--     período, vale o acompanhamento do atendimento realizado mais recente.
--   • Sem vínculo: 'Não informado'.
--   • A soma de "estudantes" é igual a "estudantes atendidos" do gráfico 1.
--
-- Só números agregados; security invoker (respeita o RLS).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_perfil_nivel_curso(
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
    case cu.nivel
      when 'graduacao'     then 'Graduação'
      when 'pos_graduacao' then 'Pós-graduação'
      when 'outro'         then 'Outro'
      else 'Não informado'
    end,
    count(*)::int
  from estudantes e
  left join public.vinculo_academico v on v.id = e.vinculo_academico_id
  left join public.curso cu            on cu.id = v.curso_id
  group by 1
  order by 2 desc, 1
$$;

revoke all on function public.relatorio_perfil_nivel_curso(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_perfil_nivel_curso(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_perfil_nivel_curso(int, timestamptz, timestamptz) is
  'Relatório (gráfico 9): estudantes distintos com atendimento realizado em um polo, no período [inicio, fim), por nível do curso (do vínculo do acompanhamento mais recente); ''Não informado'' quando não há dado. Só números agregados; respeita o RLS (security invoker).';

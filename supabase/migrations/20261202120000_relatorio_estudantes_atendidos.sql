-- =====================================================================
-- ProEstudo · Relatórios · Estudantes atendidos × atendimentos realizados
--
-- Primeira função da família relatorio_*: devolve só números agregados
-- (nenhuma linha de aluno sai do banco).
--
--   • Atendimentos realizados: linhas de "atendimento" com status
--     'realizado' e "inicio" dentro do período.
--   • Estudantes atendidos: alunos distintos (via "acompanhamento") que
--     têm pelo menos um desses atendimentos.
--   • O polo vem de acompanhamento.polo_id (o atendimento não tem polo
--     próprio).
--
-- security invoker: a função roda com as permissões de quem chama, então
-- o RLS continua valendo (quem não vê um caso não o conta).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_estudantes_atendidos(
  p_polo_id  int,
  p_inicio   timestamptz,
  p_fim      timestamptz
)
returns table (
  estudantes_atendidos   int,
  atendimentos_realizados int
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    count(distinct c.aluno_id)::int,
    count(*)::int
  from public.atendimento a
  join public.acompanhamento c on c.id = a.acompanhamento_id
  where a.status = 'realizado'
    and a.inicio >= p_inicio
    and a.inicio <  p_fim
    and c.polo_id = p_polo_id
$$;

-- Funções novas não ficam expostas por padrão: libera só para quem está logado.
revoke all on function public.relatorio_estudantes_atendidos(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_estudantes_atendidos(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_estudantes_atendidos(int, timestamptz, timestamptz) is
  'Relatório: estudantes distintos atendidos e total de atendimentos realizados em um polo, no período [inicio, fim). Só números agregados; respeita o RLS (security invoker).';

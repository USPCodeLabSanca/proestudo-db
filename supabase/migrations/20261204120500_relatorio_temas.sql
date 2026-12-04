-- =====================================================================
-- ProEstudo · Relatórios · Gráfico 20: principais temas
--
-- Para cada tema (pilar da consulta), em quantos atendimentos realizados
-- do período ele foi trabalhado (atendimento_tema → tema).
--
--   • Um atendimento conta uma vez por tema (a chave de atendimento_tema
--     já impede repetição); um atendimento com 3 temas conta nos 3.
--   • Só aparecem temas com pelo menos 1 atendimento, inclusive temas
--     que hoje estão desativados (o histórico continua valendo).
--   • Ordem: do mais frequente para o menos; empate em ordem alfabética.
--   • O polo vem de acompanhamento.polo_id.
--
-- Só números agregados por tema; security invoker (respeita o RLS).
-- Período: [p_inicio, p_fim) — início inclusivo, fim exclusivo.
-- =====================================================================

create function public.relatorio_temas(
  p_polo_id  int,
  p_inicio   timestamptz,
  p_fim      timestamptz
)
returns table (
  tema          text,
  atendimentos  int
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    t.nome,
    count(*)::int
  from public.atendimento a
  join public.acompanhamento c     on c.id = a.acompanhamento_id
  join public.atendimento_tema atm on atm.atendimento_id = a.id
  join public.tema t               on t.id = atm.tema_id
  where a.status = 'realizado'
    and a.inicio >= p_inicio
    and a.inicio <  p_fim
    and c.polo_id = p_polo_id
  group by t.id, t.nome
  order by count(*) desc, t.nome
$$;

revoke all on function public.relatorio_temas(int, timestamptz, timestamptz) from public;
grant execute on function public.relatorio_temas(int, timestamptz, timestamptz)
  to authenticated, service_role;

comment on function public.relatorio_temas(int, timestamptz, timestamptz) is
  'Relatório (gráfico 20): em quantos atendimentos realizados cada tema foi trabalhado, em um polo, no período [inicio, fim); só temas com pelo menos 1, do mais frequente para o menos. Só números agregados; respeita o RLS (security invoker).';

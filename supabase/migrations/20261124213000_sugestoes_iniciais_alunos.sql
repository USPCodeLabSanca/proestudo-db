-- Permite carregar sugestões iniciais ao focar o campo de aluno.
-- A mesma restrição de visibilidade por papel/responsável continua valendo.
create or replace function public.buscar_alunos_para_atendimento(p_busca text)
returns table (id uuid, nome text, matricula text, curso text, situacao text)
language sql stable security definer
set search_path = ''
as $$
  with filtro as (
    select btrim(coalesce(p_busca, '')) as termo
  )
  select v.id, v.nome, v.matricula, v.curso, v.situacao
  from public.vw_alunos_lista v
  cross join filtro f
  where exists (select 1 from private.eu())
    and (
      f.termo = ''
      or (
        length(f.termo) between 2 and 100
        and v.busca ilike '%' || public.sem_acento(f.termo) || '%'
      )
    )
    and (
      exists (select 1 from private.eu() e where e.papel in ('supervisor', 'administrador'))
      or exists (select 1 from public.acompanhamento a, private.eu() e
        where a.aluno_id = v.id and a.responsavel_id = e.id and a.status = 'ativo')
      or not exists (select 1 from public.acompanhamento a
        where a.aluno_id = v.id and a.status = 'ativo')
    )
  order by v.nome
  limit 8;
$$;

grant execute on function public.buscar_alunos_para_atendimento(text) to authenticated;

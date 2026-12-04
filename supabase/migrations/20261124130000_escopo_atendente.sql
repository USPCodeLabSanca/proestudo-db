-- Escopo definitivo: atendentes operam somente acompanhamentos sob sua responsabilidade;
-- supervisão e administração têm visão global.
create or replace function private.acompanhamentos_visiveis()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select a.id
  from public.acompanhamento a
  join private.eu() e on (
    e.papel in ('supervisor', 'administrador')
    or (e.papel = 'atendente' and a.responsavel_id = e.id)
  );
$$;

create or replace function private.acompanhamentos_sensiveis_visiveis()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select a.id
  from public.acompanhamento a
  join private.eu() e on (
    e.papel in ('supervisor', 'administrador')
    or (e.papel = 'atendente' and a.responsavel_id = e.id)
  );
$$;

-- Substitui o antigo acesso por polo. O vínculo de responsabilidade é a regra
-- que define o conjunto de alunos e atendimentos de cada atendente.
drop policy if exists "Polo ou responsável lê" on public.acompanhamento;
drop policy if exists "Polo ou responsável cadastra" on public.acompanhamento;
drop policy if exists "Polo ou responsável edita" on public.acompanhamento;
create policy "Responsável ou supervisão lê" on public.acompanhamento
  for select to authenticated using (id in (select private.acompanhamentos_visiveis()));
create policy "Responsável ou supervisão cadastra" on public.acompanhamento
  for insert to authenticated with check (
    (select private.eh_admin())
    or (responsavel_id = (select private.membro_atual_id()))
    or exists (select 1 from private.eu() e where e.papel = 'supervisor')
  );
create policy "Responsável ou supervisão edita" on public.acompanhamento
  for update to authenticated
  using (id in (select private.acompanhamentos_visiveis()))
  with check (id in (select private.acompanhamentos_visiveis()));

-- Aluno e vínculo acadêmico deixam de ser leitura irrestrita para atendentes.
drop policy if exists "Equipe ativa lê" on public.aluno;
create policy "Alunos dos casos visíveis" on public.aluno
  for select to authenticated
  using (
    (select private.eh_admin())
    or exists (select 1 from private.eu() e where e.papel = 'supervisor')
    or exists (select 1 from public.acompanhamento a where a.aluno_id = aluno.id
      and a.id in (select private.acompanhamentos_visiveis()))
  );

drop policy if exists "Equipe ativa lê" on public.vinculo_academico;
create policy "Vínculos dos casos visíveis" on public.vinculo_academico
  for select to authenticated
  using (
    (select private.eh_admin())
    or exists (select 1 from private.eu() e where e.papel = 'supervisor')
    or exists (select 1 from public.acompanhamento a where a.aluno_id = vinculo_academico.aluno_id
      and a.id in (select private.acompanhamentos_visiveis()))
  );

-- Busca controlada para a criação de um novo acompanhamento. A função retorna
-- somente os campos necessários e nunca expõe alunos com caso ativo de outra pessoa.
create or replace function public.buscar_alunos_para_atendimento(p_busca text)
returns table (id uuid, nome text, matricula text, curso text, situacao text)
language sql stable security definer
set search_path = ''
as $$
  select v.id, v.nome, v.matricula, v.curso, v.situacao
  from public.vw_alunos_lista v
  where exists (select 1 from private.eu())
    and length(btrim(p_busca)) between 2 and 100
    and v.busca ilike '%' || public.sem_acento(btrim(p_busca)) || '%'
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

-- Escritas em prontuário/vínculo: atendente edita apenas aluno com caso próprio.
drop policy if exists "Equipe ativa edita" on public.aluno;
create policy "Responsável ou supervisão edita aluno" on public.aluno
  for update to authenticated
  using (
    (select private.eh_admin())
    or exists (select 1 from private.eu() e where e.papel = 'supervisor')
    or exists (select 1 from public.acompanhamento a where a.aluno_id = aluno.id
      and a.id in (select private.acompanhamentos_visiveis()))
  )
  with check (
    (select private.eh_admin())
    or exists (select 1 from private.eu() e where e.papel = 'supervisor')
    or exists (select 1 from public.acompanhamento a where a.aluno_id = aluno.id
      and a.id in (select private.acompanhamentos_visiveis()))
  );

drop policy if exists "Equipe ativa cadastra" on public.vinculo_academico;
create policy "Equipe ativa cadastra vínculo permitido" on public.vinculo_academico
  for insert to authenticated
  with check (
    (select private.eh_admin())
    or exists (select 1 from private.eu() e where e.papel = 'supervisor')
    or not exists (select 1 from public.acompanhamento a where a.aluno_id = vinculo_academico.aluno_id and a.status = 'ativo')
    or exists (select 1 from public.acompanhamento a where a.aluno_id = vinculo_academico.aluno_id
      and a.id in (select private.acompanhamentos_visiveis()))
  );
drop policy if exists "Equipe ativa edita" on public.vinculo_academico;
create policy "Responsável ou supervisão edita vínculo" on public.vinculo_academico
  for update to authenticated
  using (
    (select private.eh_admin())
    or exists (select 1 from private.eu() e where e.papel = 'supervisor')
    or exists (select 1 from public.acompanhamento a where a.aluno_id = vinculo_academico.aluno_id
      and a.id in (select private.acompanhamentos_visiveis()))
  )
  with check (
    (select private.eh_admin())
    or exists (select 1 from private.eu() e where e.papel = 'supervisor')
    or exists (select 1 from public.acompanhamento a where a.aluno_id = vinculo_academico.aluno_id
      and a.id in (select private.acompanhamentos_visiveis()))
  );

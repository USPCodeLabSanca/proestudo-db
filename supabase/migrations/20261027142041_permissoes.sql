-- =====================================================================
-- ProEstudo · Sprint 2 · Permissões iniciais
--
-- Implementa a proposta da Sprint 1 para a pendência "Quem vê o quê?":
--   • quem não é membro ativo da equipe não vê nada, mesmo com login;
--   • catálogos e equipe: toda a equipe lê; só a administração altera;
--   • prontuário (aluno e vínculo acadêmico): toda a equipe lê e edita,
--     para buscar pelo e-mail antes de cadastrar e evitar duplicata;
--   • casos (solicitações, acompanhamentos, atendimentos, supervisões):
--     cada um vê os do seu polo e os casos de que é responsável;
--   • dados sensíveis (aluno_dados_sensiveis e anamnese): só o responsável
--     pelo caso, as supervisoras do polo e a administração;
--   • apagar registros: só a administração. Itens em uso não podem ser
--     apagados por ninguém (as chaves estrangeiras impedem).
--
-- Quando a ProEstudo responder a pendência, basta ajustar as funções do
-- passo 2 ou as políticas do passo 4.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Quem acessa as tabelas pela API
-- ---------------------------------------------------------------------

-- Visitantes sem login (papel "anon") não acessam nada. Usuários logados
-- ("authenticated") acessam só o que as políticas do passo 4 liberam.
revoke all on all tables    in schema public from anon, authenticated, service_role;
revoke all on all sequences in schema public from anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;

-- A visão de atendimentos numerados é só para leitura.
revoke insert, update, delete on public.atendimento_numerado from authenticated, service_role;

-- Tabelas criadas no futuro não ficam expostas automaticamente: cada
-- tabela nova precisa de GRANT e de políticas próprias.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke execute on functions from public;


-- ---------------------------------------------------------------------
-- 2. Quem está logado
--
-- A conta do Supabase Auth se liga ao cadastro da equipe pelo e-mail
-- (membro_equipe.email). Vale só e-mail confirmado e membro ativo: quem
-- sai da equipe é desativado e perde o acesso na hora.
--
-- As funções são SECURITY DEFINER (leem as tabelas sem passar pelas
-- políticas, o que evita recursão e deixa as consultas rápidas) e ficam
-- no schema "private", que a API não expõe.
-- ---------------------------------------------------------------------

create function private.eu()
returns table (id uuid, papel text, polo_id int)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.papel, m.polo_id
  from auth.users u
  join public.membro_equipe m on m.email = lower(u.email)
  where u.id = auth.uid()
    and u.email_confirmed_at is not null
    and m.ativo
$$;

create function private.membro_atual_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.id from private.eu() e
$$;

create function private.polo_atual()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select e.polo_id from private.eu() e
$$;

create function private.eh_membro()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.eu())
$$;

create function private.eh_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.eu() e where e.papel = 'administrador')
$$;

-- Casos que a pessoa logada pode ver: os do seu polo e os de que é responsável.
create function private.acompanhamentos_visiveis()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id
  from public.acompanhamento a
  join private.eu() e
    on e.papel = 'administrador'
    or a.polo_id = e.polo_id
    or a.responsavel_id = e.id
$$;

-- Casos cujos dados sensíveis a pessoa logada pode ver: os de que é
-- responsável e, para supervisoras, todos os do seu polo.
create function private.acompanhamentos_sensiveis_visiveis()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id
  from public.acompanhamento a
  join private.eu() e
    on e.papel = 'administrador'
    or a.responsavel_id = e.id
    or (e.papel = 'supervisor' and a.polo_id = e.polo_id)
$$;

create function private.atendimentos_visiveis()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.atendimento t
  where t.acompanhamento_id in (select private.acompanhamentos_visiveis())
$$;

create function private.alunos_sensiveis_visiveis()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.aluno_id
  from public.acompanhamento a
  where a.id in (select private.acompanhamentos_sensiveis_visiveis())
$$;

-- As políticas rodam como o usuário logado, que precisa poder chamar as funções.
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated, service_role;
grant execute on function
  private.eu(),
  private.membro_atual_id(),
  private.polo_atual(),
  private.eh_membro(),
  private.eh_admin(),
  private.acompanhamentos_visiveis(),
  private.acompanhamentos_sensiveis_visiveis(),
  private.atendimentos_visiveis(),
  private.alunos_sensiveis_visiveis()
to authenticated, service_role;


-- ---------------------------------------------------------------------
-- 3. Row Level Security ligado em todas as tabelas
-- Sem uma política que libere, a linha não aparece.
-- ---------------------------------------------------------------------

alter table public.polo enable row level security;
alter table public.unidade_academica enable row level security;
alter table public.curso enable row level security;
alter table public.forma_ingresso enable row level security;
alter table public.canal_divulgacao enable row level security;
alter table public.tema enable row level security;
alter table public.intervencao enable row level security;
alter table public.material enable row level security;
alter table public.membro_equipe enable row level security;
alter table public.aluno enable row level security;
alter table public.vinculo_academico enable row level security;
alter table public.aluno_dados_sensiveis enable row level security;
alter table public.solicitacao enable row level security;
alter table public.acompanhamento enable row level security;
alter table public.anamnese enable row level security;
alter table public.atendimento enable row level security;
alter table public.supervisao enable row level security;
alter table public.atendimento_tema enable row level security;
alter table public.atendimento_intervencao enable row level security;
alter table public.avaliacao_intervencao enable row level security;
alter table public.atendimento_material enable row level security;
alter table public.encaminhamento enable row level security;


-- ---------------------------------------------------------------------
-- 4. Políticas
-- Todas valem só para usuários logados (to authenticated).
-- ---------------------------------------------------------------------

-- Catálogos: toda a equipe lê; só a administração altera.

create policy "Equipe ativa lê" on public.polo
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Administração cadastra" on public.polo
  for insert to authenticated
  with check ((select private.eh_admin()));
create policy "Administração edita" on public.polo
  for update to authenticated
  using ((select private.eh_admin()))
  with check ((select private.eh_admin()));
create policy "Administração apaga" on public.polo
  for delete to authenticated
  using ((select private.eh_admin()));

create policy "Equipe ativa lê" on public.unidade_academica
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Administração cadastra" on public.unidade_academica
  for insert to authenticated
  with check ((select private.eh_admin()));
create policy "Administração edita" on public.unidade_academica
  for update to authenticated
  using ((select private.eh_admin()))
  with check ((select private.eh_admin()));
create policy "Administração apaga" on public.unidade_academica
  for delete to authenticated
  using ((select private.eh_admin()));

create policy "Equipe ativa lê" on public.curso
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Administração cadastra" on public.curso
  for insert to authenticated
  with check ((select private.eh_admin()));
create policy "Administração edita" on public.curso
  for update to authenticated
  using ((select private.eh_admin()))
  with check ((select private.eh_admin()));
create policy "Administração apaga" on public.curso
  for delete to authenticated
  using ((select private.eh_admin()));

create policy "Equipe ativa lê" on public.forma_ingresso
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Administração cadastra" on public.forma_ingresso
  for insert to authenticated
  with check ((select private.eh_admin()));
create policy "Administração edita" on public.forma_ingresso
  for update to authenticated
  using ((select private.eh_admin()))
  with check ((select private.eh_admin()));
create policy "Administração apaga" on public.forma_ingresso
  for delete to authenticated
  using ((select private.eh_admin()));

create policy "Equipe ativa lê" on public.canal_divulgacao
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Administração cadastra" on public.canal_divulgacao
  for insert to authenticated
  with check ((select private.eh_admin()));
create policy "Administração edita" on public.canal_divulgacao
  for update to authenticated
  using ((select private.eh_admin()))
  with check ((select private.eh_admin()));
create policy "Administração apaga" on public.canal_divulgacao
  for delete to authenticated
  using ((select private.eh_admin()));

create policy "Equipe ativa lê" on public.tema
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Administração cadastra" on public.tema
  for insert to authenticated
  with check ((select private.eh_admin()));
create policy "Administração edita" on public.tema
  for update to authenticated
  using ((select private.eh_admin()))
  with check ((select private.eh_admin()));
create policy "Administração apaga" on public.tema
  for delete to authenticated
  using ((select private.eh_admin()));

create policy "Equipe ativa lê" on public.intervencao
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Administração cadastra" on public.intervencao
  for insert to authenticated
  with check ((select private.eh_admin()));
create policy "Administração edita" on public.intervencao
  for update to authenticated
  using ((select private.eh_admin()))
  with check ((select private.eh_admin()));
create policy "Administração apaga" on public.intervencao
  for delete to authenticated
  using ((select private.eh_admin()));

create policy "Equipe ativa lê" on public.material
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Administração cadastra" on public.material
  for insert to authenticated
  with check ((select private.eh_admin()));
create policy "Administração edita" on public.material
  for update to authenticated
  using ((select private.eh_admin()))
  with check ((select private.eh_admin()));
create policy "Administração apaga" on public.material
  for delete to authenticated
  using ((select private.eh_admin()));


-- Equipe: toda a equipe lê (para escolher responsável e atendente); só a administração altera.

create policy "Equipe ativa lê" on public.membro_equipe
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Administração cadastra" on public.membro_equipe
  for insert to authenticated
  with check ((select private.eh_admin()));
create policy "Administração edita" on public.membro_equipe
  for update to authenticated
  using ((select private.eh_admin()))
  with check ((select private.eh_admin()));
create policy "Administração apaga" on public.membro_equipe
  for delete to authenticated
  using ((select private.eh_admin()));


-- Prontuário: toda a equipe lê e edita, para buscar pelo e-mail antes de cadastrar.
-- Os dados sensíveis do aluno ficam em outra tabela, com regra própria.

create policy "Equipe ativa lê" on public.aluno
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Equipe ativa cadastra" on public.aluno
  for insert to authenticated
  with check ((select private.eh_membro()));
create policy "Equipe ativa edita" on public.aluno
  for update to authenticated
  using ((select private.eh_membro()))
  with check ((select private.eh_membro()));
create policy "Administração apaga" on public.aluno
  for delete to authenticated
  using ((select private.eh_admin()));

create policy "Equipe ativa lê" on public.vinculo_academico
  for select to authenticated
  using ((select private.eh_membro()));
create policy "Equipe ativa cadastra" on public.vinculo_academico
  for insert to authenticated
  with check ((select private.eh_membro()));
create policy "Equipe ativa edita" on public.vinculo_academico
  for update to authenticated
  using ((select private.eh_membro()))
  with check ((select private.eh_membro()));
create policy "Administração apaga" on public.vinculo_academico
  for delete to authenticated
  using ((select private.eh_admin()));


-- Dados sensíveis do aluno: responsável por algum caso do aluno, supervisoras do polo e administração.

create policy "Responsável, supervisão e administração leem" on public.aluno_dados_sensiveis
  for select to authenticated
  using (aluno_id in (select private.alunos_sensiveis_visiveis()));
create policy "Responsável, supervisão e administração cadastram" on public.aluno_dados_sensiveis
  for insert to authenticated
  with check (aluno_id in (select private.alunos_sensiveis_visiveis()));
create policy "Responsável, supervisão e administração editam" on public.aluno_dados_sensiveis
  for update to authenticated
  using (aluno_id in (select private.alunos_sensiveis_visiveis()))
  with check (aluno_id in (select private.alunos_sensiveis_visiveis()));
create policy "Administração apaga" on public.aluno_dados_sensiveis
  for delete to authenticated
  using ((select private.eh_admin()));


-- Solicitações: cada polo vê e trata os pedidos que recebeu.

create policy "Polo da solicitação lê" on public.solicitacao
  for select to authenticated
  using ((select private.eh_admin()) or polo_id = (select private.polo_atual()));
create policy "Polo da solicitação cadastra" on public.solicitacao
  for insert to authenticated
  with check ((select private.eh_admin()) or polo_id = (select private.polo_atual()));
create policy "Polo da solicitação edita" on public.solicitacao
  for update to authenticated
  using ((select private.eh_admin()) or polo_id = (select private.polo_atual()))
  with check ((select private.eh_admin()) or polo_id = (select private.polo_atual()));
create policy "Administração apaga" on public.solicitacao
  for delete to authenticated
  using ((select private.eh_admin()));


-- Acompanhamentos: os do seu polo e os de que você é responsável.

create policy "Polo ou responsável lê" on public.acompanhamento
  for select to authenticated
  using ((select private.eh_admin())
    or polo_id = (select private.polo_atual())
    or responsavel_id = (select private.membro_atual_id()));
create policy "Polo ou responsável cadastra" on public.acompanhamento
  for insert to authenticated
  with check ((select private.eh_admin())
    or polo_id = (select private.polo_atual())
    or responsavel_id = (select private.membro_atual_id()));
create policy "Polo ou responsável edita" on public.acompanhamento
  for update to authenticated
  using ((select private.eh_admin())
    or polo_id = (select private.polo_atual())
    or responsavel_id = (select private.membro_atual_id()))
  with check ((select private.eh_admin())
    or polo_id = (select private.polo_atual())
    or responsavel_id = (select private.membro_atual_id()));
create policy "Administração apaga" on public.acompanhamento
  for delete to authenticated
  using ((select private.eh_admin()));


-- Anamnese (dados sensíveis): responsável pelo caso, supervisoras do polo e administração.

create policy "Responsável, supervisão e administração leem" on public.anamnese
  for select to authenticated
  using (acompanhamento_id in (select private.acompanhamentos_sensiveis_visiveis()));
create policy "Responsável, supervisão e administração cadastram" on public.anamnese
  for insert to authenticated
  with check (acompanhamento_id in (select private.acompanhamentos_sensiveis_visiveis()));
create policy "Responsável, supervisão e administração editam" on public.anamnese
  for update to authenticated
  using (acompanhamento_id in (select private.acompanhamentos_sensiveis_visiveis()))
  with check (acompanhamento_id in (select private.acompanhamentos_sensiveis_visiveis()));
create policy "Administração apaga" on public.anamnese
  for delete to authenticated
  using ((select private.eh_admin()));


-- Atendimentos e supervisões: quem vê o caso. Faltas e cancelamentos mudam o status;
-- apagar fica só com a administração.

create policy "Quem vê o caso lê" on public.atendimento
  for select to authenticated
  using (acompanhamento_id in (select private.acompanhamentos_visiveis()));
create policy "Quem vê o caso cadastra" on public.atendimento
  for insert to authenticated
  with check (acompanhamento_id in (select private.acompanhamentos_visiveis()));
create policy "Quem vê o caso edita" on public.atendimento
  for update to authenticated
  using (acompanhamento_id in (select private.acompanhamentos_visiveis()))
  with check (acompanhamento_id in (select private.acompanhamentos_visiveis()));
create policy "Administração apaga" on public.atendimento
  for delete to authenticated
  using ((select private.eh_admin()));

create policy "Quem vê o caso lê" on public.supervisao
  for select to authenticated
  using (acompanhamento_id in (select private.acompanhamentos_visiveis()));
create policy "Quem vê o caso cadastra" on public.supervisao
  for insert to authenticated
  with check (acompanhamento_id in (select private.acompanhamentos_visiveis()));
create policy "Quem vê o caso edita" on public.supervisao
  for update to authenticated
  using (acompanhamento_id in (select private.acompanhamentos_visiveis()))
  with check (acompanhamento_id in (select private.acompanhamentos_visiveis()));
create policy "Administração apaga" on public.supervisao
  for delete to authenticated
  using ((select private.eh_admin()));


-- Registro de cada sessão (temas, intervenções, resultados, materiais, encaminhamentos):
-- quem vê o caso. Desmarcar um tema, por exemplo, apaga a linha da ligação.

create policy "Quem vê o caso lê" on public.atendimento_tema
  for select to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso cadastra" on public.atendimento_tema
  for insert to authenticated
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso edita" on public.atendimento_tema
  for update to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()))
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso apaga" on public.atendimento_tema
  for delete to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));

create policy "Quem vê o caso lê" on public.atendimento_intervencao
  for select to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso cadastra" on public.atendimento_intervencao
  for insert to authenticated
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso edita" on public.atendimento_intervencao
  for update to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()))
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso apaga" on public.atendimento_intervencao
  for delete to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));

create policy "Quem vê o caso lê" on public.avaliacao_intervencao
  for select to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso cadastra" on public.avaliacao_intervencao
  for insert to authenticated
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso edita" on public.avaliacao_intervencao
  for update to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()))
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso apaga" on public.avaliacao_intervencao
  for delete to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));

create policy "Quem vê o caso lê" on public.atendimento_material
  for select to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso cadastra" on public.atendimento_material
  for insert to authenticated
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso edita" on public.atendimento_material
  for update to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()))
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso apaga" on public.atendimento_material
  for delete to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));

create policy "Quem vê o caso lê" on public.encaminhamento
  for select to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso cadastra" on public.encaminhamento
  for insert to authenticated
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso edita" on public.encaminhamento
  for update to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()))
  with check (atendimento_id in (select private.atendimentos_visiveis()));
create policy "Quem vê o caso apaga" on public.encaminhamento
  for delete to authenticated
  using (atendimento_id in (select private.atendimentos_visiveis()));
;
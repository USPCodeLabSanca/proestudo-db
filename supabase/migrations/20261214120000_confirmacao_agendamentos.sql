-- ProEstudo · Confirmação de agendamentos
-- A coluna atendimento.confirmacao_status já foi criada manualmente no projeto remoto.
-- Esta migration valida a presença da coluna/constraint e não as recria.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'atendimento'
      and column_name = 'confirmacao_status' and data_type = 'text'
      and is_nullable = 'NO' and column_default like '%nao_requerida%'
  ) then
    raise exception 'Pré-requisito ausente: public.atendimento.confirmacao_status TEXT NOT NULL DEFAULT nao_requerida.';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.atendimento'::regclass
      and conname = 'atendimento_confirmacao_status_valido'
  ) then
    raise exception 'Pré-requisito ausente: constraint atendimento_confirmacao_status_valido.';
  end if;
end;
$$;

alter table public.atendimento
  add column if not exists confirmacao_versao bigint not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.atendimento'::regclass
      and conname = 'atendimento_confirmacao_versao_nao_negativa'
  ) then
    alter table public.atendimento
      add constraint atendimento_confirmacao_versao_nao_negativa check (confirmacao_versao >= 0);
  end if;
end;
$$;

-- Dono sem LOGIN/BYPASSRLS das RPCs de resposta; credencial separada do worker de e-mail.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'proestudo_confirmacao_executor') then
    create role proestudo_confirmacao_executor nologin noinherit nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'proestudo_mail_worker') then
    create role proestudo_mail_worker login noinherit nobypassrls;
  end if;
end;
$$;

-- Não tenta alterar atributos de roles existentes: o executor do SQL Editor
-- pode não ter autoridade para isso. Falha com instrução clara se a configuração
-- encontrada não corresponder ao mínimo esperado pela migration.
do $$
declare
  v_role record;
  v_encontrados integer := 0;
begin
  for v_role in
    select rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication,
           rolcanlogin, rolinherit, rolbypassrls
    from pg_roles
    where rolname in ('proestudo_confirmacao_executor', 'proestudo_mail_worker')
  loop
    v_encontrados := v_encontrados + 1;

    if v_role.rolsuper
      or v_role.rolcreatedb
      or v_role.rolcreaterole
      or v_role.rolreplication
      or v_role.rolcanlogin is distinct from (v_role.rolname = 'proestudo_mail_worker')
      or v_role.rolinherit
      or v_role.rolbypassrls then
      raise exception
        'A role % tem atributos incompatíveis. Esperado: NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOINHERIT, NOBYPASSRLS e LOGIN somente para proestudo_mail_worker. Ajuste a role manualmente e reexecute a migration.',
        v_role.rolname
        using errcode = '42501';
    end if;
  end loop;

  if v_encontrados <> 2 then
    raise exception
      'Não foi possível validar as roles proestudo_confirmacao_executor e proestudo_mail_worker. Verifique sua existência e reexecute a migration.'
      using errcode = '42704';
  end if;
end;
$$;

-- A associação temporária ao executor será criada somente no bloco de transferência
-- de propriedade, imediatamente antes dos ALTER FUNCTION, e removida logo depois.
grant usage, create on schema public to proestudo_confirmacao_executor;

create table if not exists private.confirmacao_email_outbox (
  id                    uuid primary key default gen_random_uuid(),
  atendimento_id        uuid not null references public.atendimento(id) on delete cascade,
  confirmacao_versao    bigint not null,
  destinatario_id       uuid not null references public.membro_equipe(id),
  destinatario_email    text not null,
  destinatario_nome     text not null,
  inicio                timestamptz not null,
  modalidade            text not null,
  estado                text not null default 'pendente',
  tentativas            integer not null default 0,
  disponivel_em         timestamptz not null default now(),
  bloqueado_em          timestamptz,
  enviado_em            timestamptz,
  message_id            text,
  ultimo_erro           text,
  criado_em             timestamptz not null default now(),
  constraint confirmacao_email_estado_valido
    check (estado in ('pendente', 'processando', 'enviado', 'falhou', 'obsoleto')),
  constraint confirmacao_email_tentativas_nao_negativas check (tentativas >= 0),
  constraint confirmacao_email_versao_unica unique (atendimento_id, confirmacao_versao)
);

create index if not exists confirmacao_email_pendentes_idx
  on private.confirmacao_email_outbox (disponivel_em, criado_em)
  where estado in ('pendente', 'processando', 'falhou');
create index if not exists confirmacao_email_atendimento_idx
  on private.confirmacao_email_outbox (atendimento_id, confirmacao_versao);

alter table private.confirmacao_email_outbox enable row level security;

drop policy if exists "Worker lê outbox de confirmação" on private.confirmacao_email_outbox;
create policy "Worker lê outbox de confirmação" on private.confirmacao_email_outbox
  for select to proestudo_mail_worker using (true);
drop policy if exists "Worker atualiza outbox de confirmação" on private.confirmacao_email_outbox;
create policy "Worker atualiza outbox de confirmação" on private.confirmacao_email_outbox
  for update to proestudo_mail_worker using (true) with check (true);

revoke all on private.confirmacao_email_outbox from public, anon, authenticated, service_role;
grant usage on schema private to proestudo_mail_worker;
grant select (id, atendimento_id, confirmacao_versao, destinatario_email, destinatario_nome,
  inicio, modalidade, estado, tentativas, disponivel_em, bloqueado_em, criado_em)
  on private.confirmacao_email_outbox to proestudo_mail_worker;
grant update (estado, tentativas, disponivel_em, bloqueado_em, enviado_em, message_id, ultimo_erro)
  on private.confirmacao_email_outbox to proestudo_mail_worker;

-- Controle da confirmação, atribuição ao responsável atual e geração da versão vigente.
create or replace function private.preparar_confirmacao_atendimento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ator record;
  v_caso record;
  v_relevante boolean;
  v_exige boolean;
begin
  select e.id, e.papel into v_ator from private.eu() e limit 1;

  if new.status = 'agendado' then
    select a.status, a.responsavel_id into v_caso
    from public.acompanhamento a
    where a.id = new.acompanhamento_id;

    if not found or v_caso.status <> 'ativo' or v_caso.responsavel_id is null
      or new.atendente_id is distinct from v_caso.responsavel_id then
      raise exception 'O profissional do agendamento precisa ser o responsável atual de um acompanhamento ativo.'
        using errcode = '23514';
    end if;

    if v_ator.id is null
      or (v_ator.papel is distinct from 'administrador' and new.atendente_id is distinct from v_ator.id) then
      raise exception 'Somente a administração ou o profissional designado pode criar ou alterar este agendamento.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' then
    v_exige := new.status = 'agendado'
      and coalesce(v_ator.papel = 'administrador', false)
      and new.atendente_id is distinct from v_ator.id;
    new.confirmacao_status := case when v_exige then 'pendente' else 'nao_requerida' end;
    new.confirmacao_versao := case when v_exige then 1 else 0 end;
    return new;
  end if;

  v_relevante := old.atendente_id is distinct from new.atendente_id
    or old.inicio is distinct from new.inicio
    or old.modalidade is distinct from new.modalidade
    or old.acompanhamento_id is distinct from new.acompanhamento_id
    or old.duracao_minutos is distinct from new.duracao_minutos
    or (old.status is distinct from new.status and new.status = 'agendado');

  -- A coluna não tem grant de escrita para authenticated. A única transição permitida
  -- é a feita pela RPC SECURITY DEFINER, com identidade autenticada igual ao responsável.
  if new.confirmacao_status is distinct from old.confirmacao_status then
    if auth.uid() is not null
      and old.status = 'agendado' and new.status = 'agendado'
      and old.confirmacao_status = 'pendente'
      and new.confirmacao_status in ('confirmado', 'recusado')
      and old.atendente_id = private.membro_atual_id()
      and not v_relevante then
      new.confirmacao_versao := old.confirmacao_versao;
      return new;
    end if;
    raise exception 'O estado da confirmação só pode ser alterado pela operação de resposta autorizada.'
      using errcode = '42501';
  end if;

  if new.status <> 'agendado' then
    -- O status operacional não apaga o resultado da confirmação.
    -- As RPCs recusam respostas enquanto o atendimento não estiver agendado.
    new.confirmacao_status := old.confirmacao_status;
    new.confirmacao_versao := old.confirmacao_versao;
  elsif v_relevante then
    v_exige := (old.confirmacao_status <> 'nao_requerida'
      and not (v_ator.papel = 'administrador' and new.atendente_id = v_ator.id))
      or (v_ator.papel = 'administrador' and new.atendente_id is distinct from v_ator.id);
    new.confirmacao_status := case when v_exige then 'pendente' else 'nao_requerida' end;
    new.confirmacao_versao := old.confirmacao_versao + 1;
  else
    -- Ignora qualquer tentativa de modificar a coluna pelo UPDATE recebido.
    new.confirmacao_status := old.confirmacao_status;
    new.confirmacao_versao := old.confirmacao_versao;
  end if;
  return new;
end;
$$;

revoke all on function private.preparar_confirmacao_atendimento() from public, anon, authenticated, service_role;
drop trigger if exists atendimento_preparar_confirmacao on public.atendimento;
create trigger atendimento_preparar_confirmacao
  before insert or update on public.atendimento
  for each row execute function private.preparar_confirmacao_atendimento();

-- A outbox é preenchida na mesma transação da criação/alteração, inclusive por chamadas diretas ao PostgREST.
create or replace function private.registrar_email_confirmacao_atendimento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_destinatario record;
begin
  if tg_op = 'UPDATE' then
    update private.confirmacao_email_outbox
    set estado = 'obsoleto', bloqueado_em = null
    where atendimento_id = new.id
      and estado in ('pendente', 'processando', 'falhou')
      and (new.status <> 'agendado'
        or new.confirmacao_status <> 'pendente'
        or confirmacao_versao <> new.confirmacao_versao);
  end if;

  if new.status = 'agendado' and new.confirmacao_status = 'pendente' then
    select m.id, m.email, m.nome into v_destinatario
    from public.membro_equipe m
    where m.id = new.atendente_id and m.ativo and m.conta_configurada;

    if not found then
      raise exception 'O profissional designado não está ativo ou não concluiu a configuração da conta.'
        using errcode = '23514';
    end if;

    insert into private.confirmacao_email_outbox (
      atendimento_id, confirmacao_versao, destinatario_id, destinatario_email,
      destinatario_nome, inicio, modalidade
    ) values (
      new.id, new.confirmacao_versao, v_destinatario.id, v_destinatario.email,
      v_destinatario.nome, new.inicio, new.modalidade
    ) on conflict (atendimento_id, confirmacao_versao) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.registrar_email_confirmacao_atendimento() from public, anon, authenticated, service_role;
drop trigger if exists atendimento_registrar_email_confirmacao on public.atendimento;
create trigger atendimento_registrar_email_confirmacao
  after insert or update on public.atendimento
  for each row execute function private.registrar_email_confirmacao_atendimento();

-- O worker consulta só um booleano para descartar mensagens que ficaram obsoletas após o claim.
create or replace function private.confirmacao_email_evento_vigente(p_evento_id uuid, p_versao bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.confirmacao_email_outbox o
    join public.atendimento t on t.id = o.atendimento_id
    join public.acompanhamento a on a.id = t.acompanhamento_id
    where o.id = p_evento_id and o.confirmacao_versao = p_versao
      and o.estado = 'processando'
      and t.confirmacao_versao = o.confirmacao_versao
      and t.status = 'agendado' and t.confirmacao_status = 'pendente'
      and a.status = 'ativo' and a.responsavel_id = t.atendente_id
      and o.destinatario_id = t.atendente_id
  );
$$;
revoke all on function private.confirmacao_email_evento_vigente(uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function private.confirmacao_email_evento_vigente(uuid, bigint) to proestudo_mail_worker;

-- Trocar o responsável pelo acompanhamento reatribui os agendamentos que já participam do fluxo.
create or replace function private.reatribuir_agendamentos_confirmaveis()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status = 'ativo' and new.responsavel_id is not null
    and (old.responsavel_id is distinct from new.responsavel_id or old.status is distinct from 'ativo') then
    update public.atendimento t
    set atendente_id = new.responsavel_id
    where t.acompanhamento_id = new.id
      and t.status = 'agendado'
      and t.inicio > now()
      and t.atendente_id is distinct from new.responsavel_id;
  end if;
  return new;
end;
$$;

revoke all on function private.reatribuir_agendamentos_confirmaveis() from public, anon, authenticated, service_role;
-- Somente a administração pode trocar o responsável, inclusive por UPDATE direto via PostgREST.
create or replace function private.proteger_responsavel_acompanhamento()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.responsavel_id is distinct from old.responsavel_id
    and auth.uid() is not null
    and not private.eh_admin() then
    raise exception 'Somente a administração pode alterar o responsável pelo acompanhamento.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.proteger_responsavel_acompanhamento() from public, anon, authenticated, service_role;
drop trigger if exists acompanhamento_proteger_responsavel on public.acompanhamento;
create trigger acompanhamento_proteger_responsavel
  before update of responsavel_id on public.acompanhamento
  for each row execute function private.proteger_responsavel_acompanhamento();

drop trigger if exists acompanhamento_reatribuir_agendamentos_confirmaveis on public.acompanhamento;
create trigger acompanhamento_reatribuir_agendamentos_confirmaveis
  after update of responsavel_id, status on public.acompanhamento
  for each row execute function private.reatribuir_agendamentos_confirmaveis();

-- Somente o owner estreito das funções abaixo recebe acesso de escrita ao estado de confirmação.
grant usage, create on schema private to proestudo_confirmacao_executor;
grant usage on schema public to proestudo_confirmacao_executor;
grant usage on schema auth to authenticated, proestudo_confirmacao_executor;
grant execute on function auth.uid() to authenticated, proestudo_confirmacao_executor;
grant execute on function private.eu(), private.membro_atual_id(), private.eh_admin() to proestudo_confirmacao_executor;
grant select (id, acompanhamento_id, atendente_id, inicio, modalidade, status, confirmacao_status, confirmacao_versao)
  on public.atendimento to proestudo_confirmacao_executor;
grant update (confirmacao_status) on public.atendimento to proestudo_confirmacao_executor;
grant select (id, status, responsavel_id) on public.acompanhamento to proestudo_confirmacao_executor;
grant select (id, email, nome, ativo, conta_configurada) on public.membro_equipe to proestudo_confirmacao_executor;
grant select (id, atendimento_id, confirmacao_versao, destinatario_id, destinatario_email,
  destinatario_nome, inicio, modalidade, estado, tentativas, disponivel_em, bloqueado_em,
  enviado_em, message_id, ultimo_erro, criado_em)
  on private.confirmacao_email_outbox to proestudo_confirmacao_executor;
grant insert (atendimento_id, confirmacao_versao, destinatario_id, destinatario_email,
  destinatario_nome, inicio, modalidade, estado, tentativas, disponivel_em, bloqueado_em,
  enviado_em, message_id, ultimo_erro)
  on private.confirmacao_email_outbox to proestudo_confirmacao_executor;
grant update (estado, tentativas, disponivel_em, bloqueado_em, enviado_em, message_id,
  ultimo_erro, destinatario_id, destinatario_email, destinatario_nome, inicio, modalidade)
  on private.confirmacao_email_outbox to proestudo_confirmacao_executor;

drop policy if exists "Executor lê acompanhamento para confirmação" on public.acompanhamento;
create policy "Executor lê acompanhamento para confirmação" on public.acompanhamento
  for select to proestudo_confirmacao_executor
  using (
    (status = 'ativo' and (responsavel_id = (select private.membro_atual_id()) or (select private.eh_admin())))
    or exists (
      select 1 from public.atendimento t
      join private.confirmacao_email_outbox o on o.atendimento_id = t.id
        and o.confirmacao_versao = t.confirmacao_versao and o.estado = 'processando'
      where t.acompanhamento_id = public.acompanhamento.id and t.status = 'agendado'
        and t.confirmacao_status = 'pendente'
    )
  );
drop policy if exists "Executor lê destinatários ativos" on public.membro_equipe;
create policy "Executor lê destinatários ativos" on public.membro_equipe
  for select to proestudo_confirmacao_executor using (ativo and conta_configurada);
drop policy if exists "Executor lê outbox para controle" on private.confirmacao_email_outbox;
create policy "Executor lê outbox para controle" on private.confirmacao_email_outbox
  for select to proestudo_confirmacao_executor using (true);
drop policy if exists "Executor cria outbox de confirmação" on private.confirmacao_email_outbox;
create policy "Executor cria outbox de confirmação" on private.confirmacao_email_outbox
  for insert to proestudo_confirmacao_executor with check (true);
drop policy if exists "Executor atualiza outbox de confirmação" on private.confirmacao_email_outbox;
create policy "Executor atualiza outbox de confirmação" on private.confirmacao_email_outbox
  for update to proestudo_confirmacao_executor using (true) with check (true);

-- A rotina de preparação e a gravação da outbox rodam com o owner sem login e sem BYPASSRLS.

drop policy if exists "Executor lê confirmações próprias ou para reenvio admin" on public.atendimento;
create policy "Executor lê confirmações próprias ou para reenvio admin" on public.atendimento
  for select to proestudo_confirmacao_executor
  using (
    status = 'agendado' and confirmacao_status = 'pendente'
    and (atendente_id = (select private.membro_atual_id()) or (select private.eh_admin()))
  );
-- O worker chama o validador sem JWT de usuário: só vê eventos que estão no lease.
drop policy if exists "Executor valida evento em processamento" on public.atendimento;
create policy "Executor valida evento em processamento" on public.atendimento
  for select to proestudo_confirmacao_executor
  using (exists (
    select 1 from private.confirmacao_email_outbox o
    where o.atendimento_id = public.atendimento.id
      and o.confirmacao_versao = public.atendimento.confirmacao_versao
      and o.estado = 'processando'
  ));
drop policy if exists "Executor atualiza confirmação própria" on public.atendimento;
create policy "Executor atualiza confirmação própria" on public.atendimento
  for update to proestudo_confirmacao_executor
  using (
    status = 'agendado' and confirmacao_status = 'pendente'
    and atendente_id = (select private.membro_atual_id())
  )
  with check (
    status = 'agendado' and confirmacao_status in ('confirmado', 'recusado')
    and atendente_id = (select private.membro_atual_id())
  );

create or replace function public.responder_confirmacao_atendimento(p_id uuid, p_aceita boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membro uuid;
  v_status text;
begin
  v_membro := private.membro_atual_id();
  if auth.uid() is null or v_membro is null then
    raise exception 'Sessão inválida.' using errcode = '42501';
  end if;

  select t.confirmacao_status into v_status
  from public.atendimento t
  join public.acompanhamento a on a.id = t.acompanhamento_id
  where t.id = p_id
    and t.atendente_id = v_membro
    and a.status = 'ativo' and a.responsavel_id = v_membro
    and t.status = 'agendado'
    and t.confirmacao_status = 'pendente'
  for update of t;

  if not found then
    raise exception 'A solicitação não está pendente ou não pertence ao usuário autenticado.'
      using errcode = 'P0002';
  end if;
  if p_aceita is null then
    raise exception 'Informe aceitar ou recusar a solicitação.' using errcode = '22023';
  end if;

  update public.atendimento
  set confirmacao_status = case when p_aceita then 'confirmado' else 'recusado' end
  where id = p_id
    and atendente_id = v_membro
    and status = 'agendado'
    and confirmacao_status = 'pendente';

  if not found then
    raise exception 'A solicitação já foi respondida ou alterada.' using errcode = 'P0002';
  end if;
  return case when p_aceita then 'confirmado' else 'recusado' end;
end;
$$;

revoke all on function public.responder_confirmacao_atendimento(uuid, boolean) from public, anon, service_role;
grant execute on function public.responder_confirmacao_atendimento(uuid, boolean) to authenticated;

create or replace function public.reenviar_email_confirmacao_atendimento(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_atendimento record;
  v_destinatario record;
begin
  if auth.uid() is null or not private.eh_admin() then
    raise exception 'Somente a administração pode solicitar reenvio.' using errcode = '42501';
  end if;
  select t.id, t.confirmacao_versao, t.atendente_id, t.inicio, t.modalidade
    into v_atendimento
  from public.atendimento t
  where t.id = p_id and t.status = 'agendado' and t.confirmacao_status = 'pendente';
  if not found then
    raise exception 'O atendimento não está aguardando confirmação.' using errcode = 'P0002';
  end if;

  select m.id, m.email, m.nome into v_destinatario
  from public.membro_equipe m
  where m.id = v_atendimento.atendente_id and m.ativo and m.conta_configurada;
  if not found then
    raise exception 'O profissional designado não está ativo ou não concluiu a configuração da conta.'
      using errcode = '23514';
  end if;

  insert into private.confirmacao_email_outbox (
    atendimento_id, confirmacao_versao, destinatario_id, destinatario_email,
    destinatario_nome, inicio, modalidade, estado, tentativas, disponivel_em,
    bloqueado_em, enviado_em, message_id, ultimo_erro
  ) values (
    v_atendimento.id, v_atendimento.confirmacao_versao, v_destinatario.id,
    v_destinatario.email, v_destinatario.nome, v_atendimento.inicio,
    v_atendimento.modalidade, 'pendente', 0, now(), null, null, null, null
  ) on conflict (atendimento_id, confirmacao_versao) do update
    set destinatario_id = excluded.destinatario_id,
        destinatario_email = excluded.destinatario_email,
        destinatario_nome = excluded.destinatario_nome,
        inicio = excluded.inicio,
        modalidade = excluded.modalidade,
        estado = case when private.confirmacao_email_outbox.estado = 'processando'
          then 'processando' else 'pendente' end,
        tentativas = case when private.confirmacao_email_outbox.estado = 'processando'
          then private.confirmacao_email_outbox.tentativas else 0 end,
        disponivel_em = now(),
        bloqueado_em = case when private.confirmacao_email_outbox.estado = 'processando'
          then private.confirmacao_email_outbox.bloqueado_em else null end,
        enviado_em = null, message_id = null, ultimo_erro = null;
  return 'pendente';
end;
$$;

revoke all on function public.reenviar_email_confirmacao_atendimento(uuid) from public, anon, service_role;
grant execute on function public.reenviar_email_confirmacao_atendimento(uuid) to authenticated;

create or replace function public.estado_email_confirmacao_atendimento(p_id uuid)
returns table (estado text, tentativas integer, ultimo_erro text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.eh_admin() then
    raise exception 'Somente a administração pode consultar o estado do e-mail.' using errcode = '42501';
  end if;
  return query
    select o.estado, o.tentativas, o.ultimo_erro
    from private.confirmacao_email_outbox o
    join public.atendimento t on t.id = o.atendimento_id and t.confirmacao_versao = o.confirmacao_versao
    where t.id = p_id and t.status = 'agendado' and t.confirmacao_status = 'pendente'
    order by o.criado_em desc limit 1;
end;
$$;

revoke all on function public.estado_email_confirmacao_atendimento(uuid) from public, anon, service_role;
grant execute on function public.estado_email_confirmacao_atendimento(uuid) to authenticated;

-- Valida permissões, cria somente a membership temporária necessária,
-- transfere as seis funções e remove a membership criada por este bloco.
-- Não remove memberships preexistentes silenciosamente: memberships inesperadas
-- fazem a migration falhar de forma explícita.
do $$
declare
  v_actor_oid oid;
  v_executor_oid oid;
  v_worker_oid oid;
  v_actor_superuser boolean;
  v_actor_createrole boolean;
  v_can_set boolean;
  v_can_grant boolean;
  v_temp_membership boolean := false;
  v_server_version integer := current_setting('server_version_num')::integer;
  v_funcoes_encontradas integer;
  v_funcoes_de_outro_dono text;
begin
  select oid, rolsuper, rolcreaterole
    into v_actor_oid, v_actor_superuser, v_actor_createrole
  from pg_catalog.pg_roles
  where rolname = current_user;

  select oid into v_executor_oid
  from pg_catalog.pg_roles
  where rolname = 'proestudo_confirmacao_executor';

  select oid into v_worker_oid
  from pg_catalog.pg_roles
  where rolname = 'proestudo_mail_worker';

  if v_actor_oid is null or v_executor_oid is null or v_worker_oid is null then
    raise exception
      'Não foi possível identificar o usuário atual e as roles dedicadas da migration.'
      using errcode = '42704';
  end if;

  -- Não rejeita nem revoga memberships preexistentes de forma genérica.
  -- A única associação tratada por esta migration é a temporária ao executor,
  -- verificada e, se necessário, criada abaixo.

  if v_actor_oid <> v_executor_oid and not v_actor_superuser then
    if v_server_version >= 160000 then
      execute 'select pg_catalog.pg_has_role($1, $2, ''SET'')'
        into v_can_set using current_user, v_executor_oid;
    else
      execute 'select pg_catalog.pg_has_role($1, $2, ''MEMBER'')'
        into v_can_set using current_user, v_executor_oid;
    end if;

    if not coalesce(v_can_set, false) then
      select exists (
        select 1
        from pg_catalog.pg_auth_members m
        where m.roleid = v_executor_oid
          and m.member = v_actor_oid
          and m.admin_option
      ) into v_can_grant;

      if not v_actor_createrole and not coalesce(v_can_grant, false) then
        raise exception
          'O usuário % não tem autoridade para conceder a membership temporária necessária a proestudo_confirmacao_executor. A sessão precisa ser superuser, ter CREATEROLE ou ADMIN OPTION sobre essa role.',
          current_user
          using errcode = '42501';
      end if;

      begin
        if v_server_version >= 160000 then
          execute format(
            'grant %I to %I with set true, inherit false',
            'proestudo_confirmacao_executor', current_user
          );
        else
          execute format(
            'grant %I to %I',
            'proestudo_confirmacao_executor', current_user
          );
        end if;
        v_temp_membership := true;
      exception when insufficient_privilege then
        raise exception
          'O usuário % não conseguiu conceder a membership temporária a proestudo_confirmacao_executor. A sessão precisa ter autoridade para conceder essa membership.',
          current_user
          using errcode = '42501';
      end;
    end if;

    if v_server_version >= 160000 then
      execute 'select pg_catalog.pg_has_role($1, $2, ''SET'')'
        into v_can_set using current_user, v_executor_oid;
    else
      execute 'select pg_catalog.pg_has_role($1, $2, ''MEMBER'')'
        into v_can_set using current_user, v_executor_oid;
    end if;

    if not coalesce(v_can_set, false) then
      raise exception
        'A sessão atual não possui capacidade efetiva de SET ROLE para proestudo_confirmacao_executor.'
        using errcode = '42501';
    end if;
  end if;

  if not has_schema_privilege('proestudo_confirmacao_executor', 'public', 'CREATE')
    or not has_schema_privilege('proestudo_confirmacao_executor', 'private', 'CREATE') then
    raise exception
      'proestudo_confirmacao_executor precisa de CREATE nos schemas public e private durante a transferência de propriedade.'
      using errcode = '42501';
  end if;

  select count(*),
         string_agg(p.oid::regprocedure::text, ', ' order by p.oid::regprocedure::text)
           filter (where p.proowner <> v_actor_oid)
    into v_funcoes_encontradas, v_funcoes_de_outro_dono
  from pg_catalog.pg_proc p
  where p.oid in (
    to_regprocedure('private.confirmacao_email_evento_vigente(uuid,bigint)')::oid,
    to_regprocedure('private.preparar_confirmacao_atendimento()')::oid,
    to_regprocedure('private.registrar_email_confirmacao_atendimento()')::oid,
    to_regprocedure('public.responder_confirmacao_atendimento(uuid,boolean)')::oid,
    to_regprocedure('public.reenviar_email_confirmacao_atendimento(uuid)')::oid,
    to_regprocedure('public.estado_email_confirmacao_atendimento(uuid)')::oid
  );

  if v_funcoes_encontradas <> 6 then
    raise exception
      'Não foi possível validar a existência de todas as seis funções que serão transferidas ao executor.'
      using errcode = '42704';
  end if;

  if not v_actor_superuser and v_funcoes_de_outro_dono is not null then
    raise exception
      'O usuário % não é o dono atual destas funções: %. Execute a migration como o dono atual delas ou como superuser.',
      current_user, v_funcoes_de_outro_dono
      using errcode = '42501';
  end if;

  execute 'alter function private.confirmacao_email_evento_vigente(uuid, bigint) owner to proestudo_confirmacao_executor';
  execute 'alter function private.preparar_confirmacao_atendimento() owner to proestudo_confirmacao_executor';
  execute 'alter function private.registrar_email_confirmacao_atendimento() owner to proestudo_confirmacao_executor';
  execute 'alter function public.responder_confirmacao_atendimento(uuid, boolean) owner to proestudo_confirmacao_executor';
  execute 'alter function public.reenviar_email_confirmacao_atendimento(uuid) owner to proestudo_confirmacao_executor';
  execute 'alter function public.estado_email_confirmacao_atendimento(uuid) owner to proestudo_confirmacao_executor';

  -- Só revoga a membership se este bloco a criou. Uma membership preexistente
  -- e válida não é apagada nem modificada.
  if v_temp_membership then
    execute format(
      'revoke %I from %I',
      'proestudo_confirmacao_executor', current_user
    );
  end if;
end;
$$;

-- A coluna já existe remotamente. Só o RPC executor pode atualizá-la diretamente.
revoke insert, update on public.atendimento from public, anon, authenticated;
revoke insert (id, acompanhamento_id, atendente_id, inicio, duracao_minutos, modalidade, status,
  demanda_especifica, outras_demandas, resumo, observacoes, solicitou_retorno, criado_em, atualizado_em, criado_por,
  confirmacao_status, confirmacao_versao)
  on public.atendimento from public, anon, authenticated;
revoke update (id, acompanhamento_id, atendente_id, inicio, duracao_minutos, modalidade, status,
  demanda_especifica, outras_demandas, resumo, observacoes, solicitou_retorno, criado_em, atualizado_em, criado_por,
  confirmacao_status, confirmacao_versao)
  on public.atendimento from public, anon, authenticated;
grant insert (
  acompanhamento_id, atendente_id, inicio, duracao_minutos, modalidade, status,
  demanda_especifica, outras_demandas, resumo, observacoes, solicitou_retorno
) on public.atendimento to authenticated;
grant update (
  atendente_id, inicio, duracao_minutos, modalidade, status,
  demanda_especifica, outras_demandas, resumo, observacoes, solicitou_retorno
) on public.atendimento to authenticated;

-- Falha fechada se grants herdados ou de PUBLIC ainda deixarem a API escrever o estado.
do $$
begin
  if has_column_privilege('anon', 'public.atendimento', 'confirmacao_status', 'INSERT')
    or has_column_privilege('anon', 'public.atendimento', 'confirmacao_status', 'UPDATE')
    or has_column_privilege('authenticated', 'public.atendimento', 'confirmacao_status', 'INSERT')
    or has_column_privilege('authenticated', 'public.atendimento', 'confirmacao_status', 'UPDATE') then
    raise exception 'Privilégio efetivo de escrita em atendimento.confirmacao_status ainda concedido a anon/authenticated; verifique memberships e ACLs herdadas.';
  end if;
end;
$$;

-- CREATE é necessário somente para transferir a propriedade das RPCs; o papel executor
-- permanece sem capacidade de criar objetos depois da instalação.
revoke create on schema public from proestudo_confirmacao_executor;
revoke create on schema private from proestudo_confirmacao_executor;

-- EXECUTE da RPC existente registrar_atendimento(uuid,jsonb) permanece para authenticated.
-- Ela segue como SECURITY INVOKER e passa a depender dos grants de coluna acima.
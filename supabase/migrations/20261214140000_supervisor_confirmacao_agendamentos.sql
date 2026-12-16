-- Supervisores exercem, no fluxo de confirmação, as permissões administrativas
-- para criar e reagendar em nome do responsável atual, reenviar e consultar e-mail.
-- A resposta continua restrita ao profissional responsável.

-- A função de trigger e as RPCs pertencem à role dedicada. A sessão do SQL Editor
-- precisa assumir temporariamente essa role para substituí-las sem trocar seus owners.
-- A membership e o CREATE nos schemas são temporários e removidos ao final.
do $$
begin
  execute format(
    'grant proestudo_confirmacao_executor to %I with set true, inherit false',
    current_user
  );
end;
$$;
grant create on schema private, public to proestudo_confirmacao_executor;
set role proestudo_confirmacao_executor;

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
      or (v_ator.papel not in ('administrador', 'supervisor') and new.atendente_id is distinct from v_ator.id) then
      raise exception 'Somente a administração, a supervisão ou o profissional designado pode criar ou alterar este agendamento.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' then
    v_exige := new.status = 'agendado'
      and coalesce(v_ator.papel in ('administrador', 'supervisor'), false)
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
    new.confirmacao_status := old.confirmacao_status;
    new.confirmacao_versao := old.confirmacao_versao;
  elsif v_relevante then
    v_exige := (old.confirmacao_status <> 'nao_requerida'
      and not (v_ator.papel in ('administrador', 'supervisor') and new.atendente_id = v_ator.id))
      or (v_ator.papel in ('administrador', 'supervisor') and new.atendente_id is distinct from v_ator.id);
    new.confirmacao_status := case when v_exige then 'pendente' else 'nao_requerida' end;
    new.confirmacao_versao := old.confirmacao_versao + 1;
  else
    new.confirmacao_status := old.confirmacao_status;
    new.confirmacao_versao := old.confirmacao_versao;
  end if;
  return new;
end;
$$;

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
  if auth.uid() is null or not exists (
    select 1 from private.eu() e where e.papel in ('administrador', 'supervisor')
  ) then
    raise exception 'Somente a administração ou supervisão pode solicitar reenvio.' using errcode = '42501';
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

create or replace function public.estado_email_confirmacao_atendimento(p_id uuid)
returns table (estado text, tentativas integer, ultimo_erro text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from private.eu() e where e.papel in ('administrador', 'supervisor')
  ) then
    raise exception 'Somente a administração ou supervisão pode consultar o estado do e-mail.' using errcode = '42501';
  end if;

  return query
    select o.estado, o.tentativas, o.ultimo_erro
    from private.confirmacao_email_outbox o
    join public.atendimento t on t.id = o.atendimento_id and t.confirmacao_versao = o.confirmacao_versao
    where t.id = p_id and t.status = 'agendado' and t.confirmacao_status = 'pendente'
    order by o.criado_em desc limit 1;
end;
$$;

-- Retorna à role da sessão para alterar a policy da tabela.
reset role;
revoke create on schema private, public from proestudo_confirmacao_executor;
do $$
begin
  execute format('revoke proestudo_confirmacao_executor from %I', session_user);
end;
$$;

-- O executor precisa ler a solicitação para os RPCs administrativos de reenvio
-- e consulta. A RPC de resposta continua autorizando somente o responsável atual,
-- e a policy de UPDATE correspondente permanece restrita a esse profissional.
drop policy if exists "Executor lê confirmações próprias ou para reenvio admin" on public.atendimento;
create policy "Executor lê confirmações próprias ou para reenvio admin" on public.atendimento
  for select to proestudo_confirmacao_executor
  using (
    status = 'agendado' and confirmacao_status = 'pendente'
    and (
      atendente_id = (select private.membro_atual_id())
      or exists (
        select 1 from private.eu() e
        where e.papel in ('administrador', 'supervisor')
      )
    )
  );
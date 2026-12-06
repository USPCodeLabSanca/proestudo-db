-- Contas convidadas só entram nos fluxos da equipe após definir a própria senha.
alter table public.membro_equipe
  add column conta_configurada boolean not null default true;

-- A criação de novos membros marca explicitamente false na API. O default true
-- preserva o acesso dos membros que já existiam antes desta migração.

create function private.exigir_conta_configurada()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_membro uuid;
begin
  if tg_table_name = 'acompanhamento' then v_membro := new.responsavel_id;
  else v_membro := new.atendente_id;
  end if;
  if v_membro is not null and not exists (
    select 1 from public.membro_equipe m
    where m.id = v_membro and m.ativo and m.conta_configurada
  ) then
    raise exception 'O membro ainda não concluiu a configuração da conta.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger acompanhamento_responsavel_configurado
  before insert or update of responsavel_id on public.acompanhamento
  for each row execute function private.exigir_conta_configurada();
create trigger atendimento_atendente_configurado
  before insert or update of atendente_id on public.atendimento
  for each row execute function private.exigir_conta_configurada();

create function private.proteger_configuracao_conta()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.conta_configurada is distinct from old.conta_configurada
    and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'A configuração da conta só pode ser alterada pelo backend de autenticação.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger membro_configuracao_conta_protegida
  before update of conta_configurada on public.membro_equipe
  for each row execute function private.proteger_configuracao_conta();

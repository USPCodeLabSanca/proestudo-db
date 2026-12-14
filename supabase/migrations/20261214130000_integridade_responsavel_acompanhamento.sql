-- Garante que acompanhamentos ativos tenham um responsável elegível.
-- Registros encerrados preservam o responsável histórico sem revalidação.

-- Reutiliza o trigger existente. A validação de acompanhamento roda em todo
-- INSERT/UPDATE para também cobrir reativação e impedir que alterações em
-- outros campos preservem uma inconsistência ativa. Acompanhamentos encerrados
-- não são validados, preservando o responsável histórico.
create or replace function private.exigir_conta_configurada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membro uuid;
begin
  if tg_table_name = 'acompanhamento' then
    if new.status = 'ativo' then
      if new.responsavel_id is null then
        raise exception
          'Acompanhamento ativo exige responsável que seja atendente ativo e com conta configurada.'
          using errcode = '23514';
      end if;

      -- O lock serializa a validação com alterações concorrentes no cadastro
      -- do responsável, evitando que ambas as operações confirmem estados
      -- incompatíveis em transações simultâneas.
      select m.id into v_membro
      from public.membro_equipe m
      where m.id = new.responsavel_id
        and m.papel = 'atendente'
        and m.ativo is true
        and m.conta_configurada is true
      for update;

      if not found then
        raise exception
          'Acompanhamento ativo exige responsável que seja atendente ativo e com conta configurada.'
          using errcode = '23514';
      end if;
    end if;
    return new;
  end if;

  -- Mantém a validação existente para atendimentos.
  v_membro := new.atendente_id;
  if v_membro is not null and not exists (
    select 1
    from public.membro_equipe m
    where m.id = v_membro and m.ativo and m.conta_configurada
  ) then
    raise exception 'O membro ainda não concluiu a configuração da conta.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.exigir_conta_configurada()
  from public, anon, authenticated, service_role;

drop trigger if exists acompanhamento_responsavel_configurado
  on public.acompanhamento;
create trigger acompanhamento_responsavel_configurado
  before insert or update on public.acompanhamento
  for each row execute function private.exigir_conta_configurada();

-- Impede que mudanças no cadastro do membro invalidem acompanhamentos ativos.
-- SECURITY DEFINER permite verificar todas as referências mesmo quando a
-- atualização parte de outra função SECURITY DEFINER com RLS mais restrita.
create or replace function private.proteger_responsavel_ativo_acompanhamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.acompanhamento a
    where a.responsavel_id = new.id
      and a.status = 'ativo'
  ) and (
    new.ativo is distinct from true
    or new.papel is distinct from 'atendente'
    or new.conta_configurada is distinct from true
  ) then
    raise exception
      'Reatribua primeiro os acompanhamentos ativos deste membro antes de inativá-lo, alterar seu papel ou desconfigurar sua conta.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.proteger_responsavel_ativo_acompanhamento()
  from public, anon, authenticated, service_role;

-- Prefixo numérico garante que esta validação rode antes de
-- membro_configuracao_conta_protegida, preservando a mensagem de reatribuição.
drop trigger if exists "00_membro_responsavel_acompanhamento_protegido"
  on public.membro_equipe;
create trigger "00_membro_responsavel_acompanhamento_protegido"
  before update of ativo, papel, conta_configurada on public.membro_equipe
  for each row execute function private.proteger_responsavel_ativo_acompanhamento();

-- Executada depois de instalar os triggers para que a verificação veja todas
-- as escritas anteriores e não exista intervalo sem proteção durante a
-- aplicação. A migration não corrige os dados automaticamente.
do $$
begin
  if exists (
    select 1
    from public.acompanhamento a
    left join public.membro_equipe m on m.id = a.responsavel_id
    where a.status = 'ativo'
      and (
        a.responsavel_id is null
        or m.id is null
        or m.papel is distinct from 'atendente'
        or m.ativo is distinct from true
        or m.conta_configurada is distinct from true
      )
  ) then
    raise exception
      'Há acompanhamentos ativos com responsável inválido. Corrija-os manualmente antes de aplicar esta migration.'
      using errcode = '23514';
  end if;
end;
$$;

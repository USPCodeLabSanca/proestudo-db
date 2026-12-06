-- =====================================================================
-- ProEstudo · Exclusão segura e arquivamento
--
-- Regra:
--   • aluno ou membro da equipe SEM nenhum registro ligado a ele pode ser
--     excluído de verdade (serve para desfazer um cadastro feito por engano);
--   • quem já tem atividade NÃO é apagado (registro de acompanhamento não
--     pode ser destruído): é arquivado e some da plataforma, mas continua no
--     banco e pode ser restaurado.
--
-- Arquivamento do aluno: coluna aluno.arquivado_em.
-- Arquivamento do membro: membro_equipe.ativo = false (já existia; também
-- bloqueia o login).
--
-- As funções são security invoker: rodam com as permissões de quem chama,
-- então o RLS continua valendo. Além disso, conferem que o chamador é admin.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Arquivamento de aluno
-- ---------------------------------------------------------------------
alter table public.aluno add column arquivado_em timestamptz;
create index aluno_arquivado_em_idx on public.aluno (arquivado_em) where arquivado_em is not null;
comment on column public.aluno.arquivado_em is 'Quando o aluno foi arquivado (some das listas, mas o histórico permanece). Nulo = visível.';


-- ---------------------------------------------------------------------
-- 2. Visões: aluno arquivado não aparece na lista nem nos retornos pendentes
--    (mesmas colunas de antes, só acrescenta o filtro)
-- ---------------------------------------------------------------------
create or replace view public.vw_retornos_pendentes
with (security_invoker = true)
as
select
  a.id                 as acompanhamento_id,
  a.aluno_id,
  al.nome              as aluno_nome,
  al.nome_social       as aluno_nome_social,
  a.responsavel_id,
  m.nome               as responsavel_nome,
  u.inicio             as ultimo_atendimento
from public.acompanhamento a
join public.aluno al on al.id = a.aluno_id and al.arquivado_em is null
left join public.membro_equipe m on m.id = a.responsavel_id
join lateral (
  select t.inicio, t.solicitou_retorno
  from public.atendimento t
  where t.acompanhamento_id = a.id and t.status = 'realizado'
  order by t.inicio desc
  limit 1
) u on true
where a.status = 'ativo'
  and u.solicitou_retorno is true
  and not exists (
    select 1 from public.atendimento f
    where f.acompanhamento_id = a.id and f.status = 'agendado' and f.inicio > now()
  );

create or replace view public.vw_alunos_lista
with (security_invoker = true)
as
select
  x.*,
  public.sem_acento(concat_ws(' ', x.nome, x.nome_social, x.email, x.matricula, x.curso)) as busca
from (
  select
    al.id, al.nome, al.nome_social, al.email, al.criado_em,
    vp.matricula, vp.curso, vp.unidade_sigla, vp.instituicao,
    case
      when exists (select 1 from public.vw_retornos_pendentes r where r.aluno_id = al.id)
        then 'aguardando_retorno'
      when exists (select 1 from public.acompanhamento a where a.aluno_id = al.id and a.status = 'ativo')
        then 'em_acompanhamento'
      when exists (select 1 from public.acompanhamento a where a.aluno_id = al.id)
        then 'finalizado'
      else 'sem_acompanhamento'
    end as situacao,
    (
      select max(t.inicio)
      from public.atendimento t
      join public.acompanhamento a on a.id = t.acompanhamento_id
      where a.aluno_id = al.id and t.status = 'realizado'
    ) as ultimo_atendimento
  from public.aluno al
  left join lateral (
    select v.matricula, c.nome as curso, ua.sigla as unidade_sigla, ua.instituicao
    from public.vinculo_academico v
    join public.curso c on c.id = v.curso_id
    join public.unidade_academica ua on ua.id = c.unidade_academica_id
    where v.aluno_id = al.id
    order by v.ano_ingresso desc nulls last, v.criado_em desc
    limit 1
  ) vp on true
  where al.arquivado_em is null
) x;


-- ---------------------------------------------------------------------
-- 3. excluir_aluno: exclui se estiver vazio; senão arquiva
--    Devolve: 'excluido' | 'arquivado' | 'ja_arquivado' | 'acompanhamento_ativo'
--             | 'sem_permissao' | 'nao_encontrado'
--
--    "Vazio" = sem acompanhamento e sem solicitação. O vínculo acadêmico
--    criado junto com o cadastro é apagado junto (antes ele impedia
--    qualquer exclusão, porque a chave do vínculo não tem cascade).
-- ---------------------------------------------------------------------
create or replace function public.excluir_aluno(p_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_arquivado timestamptz;
begin
  if not private.eh_admin() then
    return 'sem_permissao';
  end if;

  select arquivado_em into v_arquivado from public.aluno where id = p_id;
  if not found then
    return 'nao_encontrado';
  end if;

  if exists (select 1 from public.acompanhamento where aluno_id = p_id)
     or exists (select 1 from public.solicitacao where aluno_id = p_id) then
    if v_arquivado is not null then
      return 'ja_arquivado';
    end if;
    if exists (select 1 from public.acompanhamento where aluno_id = p_id and status = 'ativo') then
      return 'acompanhamento_ativo';
    end if;
    update public.aluno set arquivado_em = now() where id = p_id;
    return 'arquivado';
  end if;

  delete from public.vinculo_academico where aluno_id = p_id;
  delete from public.aluno where id = p_id;  -- aluno_dados_sensiveis sai por cascade
  return 'excluido';
end;
$$;

create or replace function public.restaurar_aluno(p_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not private.eh_admin() then
    return 'sem_permissao';
  end if;
  update public.aluno set arquivado_em = null where id = p_id and arquivado_em is not null;
  if not found then
    return 'nao_encontrado';
  end if;
  return 'restaurado';
end;
$$;


-- ---------------------------------------------------------------------
-- 4. excluir_membro: exclui se não tiver nenhuma ligação; senão arquiva
--    Devolve: 'excluido' | 'arquivado' | 'ja_arquivado' | 'proprio'
--             | 'sem_permissao' | 'nao_encontrado'
--
--    O erro antigo ("já tem acompanhamento" num atendente recém-criado)
--    vinha de o back-end tentar o DELETE e traduzir QUALQUER violação de
--    chave estrangeira como "tem atendimentos ou acompanhamentos". Agora a
--    função confere cada tabela que referencia o membro antes de apagar,
--    e só apaga se nenhuma tiver linha dele.
-- ---------------------------------------------------------------------
create or replace function public.membro_tem_registros(p_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
       exists (select 1 from public.acompanhamento       where responsavel_id = p_id or criado_por = p_id)
    or exists (select 1 from public.atendimento          where atendente_id   = p_id or criado_por = p_id)
    or exists (select 1 from public.supervisao           where supervisor_id  = p_id or criado_por = p_id)
    or exists (select 1 from public.solicitacao          where criado_por = p_id)
    or exists (select 1 from public.aluno                where criado_por = p_id)
    or exists (select 1 from public.aluno_dados_sensiveis where criado_por = p_id)
    or exists (select 1 from public.vinculo_academico    where criado_por = p_id)
    or exists (select 1 from public.anamnese             where criado_por = p_id)
    or exists (select 1 from public.encaminhamento       where criado_por = p_id)
    or exists (select 1 from public.membro_equipe        where criado_por = p_id and id <> p_id)
    or exists (select 1 from public.log_acesso           where membro_id  = p_id);
$$;

create or replace function public.excluir_membro(p_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ativo boolean;
begin
  if not private.eh_admin() then
    return 'sem_permissao';
  end if;
  if p_id = private.membro_atual_id() then
    return 'proprio';
  end if;

  select ativo into v_ativo from public.membro_equipe where id = p_id;
  if not found then
    return 'nao_encontrado';
  end if;

  if public.membro_tem_registros(p_id) then
    if not v_ativo then
      return 'ja_arquivado';
    end if;
    update public.membro_equipe set ativo = false where id = p_id;
    return 'arquivado';
  end if;

  delete from public.membro_equipe where id = p_id;
  return 'excluido';
end;
$$;

grant execute on function public.excluir_aluno(uuid)         to authenticated;
grant execute on function public.restaurar_aluno(uuid)       to authenticated;
grant execute on function public.membro_tem_registros(uuid)  to authenticated;
grant execute on function public.excluir_membro(uuid)        to authenticated;

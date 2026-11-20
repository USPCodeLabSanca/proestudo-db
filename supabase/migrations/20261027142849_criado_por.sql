-- =====================================================================
-- ProEstudo · Sprint 2 · Quem criou cada registro
--
-- O dicionário de dados da Sprint 1 prevê três colunas de controle nas
-- tabelas de registro: criado_em, atualizado_em e criado_por. As duas
-- primeiras já estão na estrutura; esta migração acrescenta criado_por.
--
-- O banco preenche criado_por sozinho com o membro da equipe logado, e o
-- valor não muda depois. Quando não há ninguém logado (SQL Editor,
-- importação de planilhas antigas), fica o valor informado, que pode ser
-- vazio.
-- =====================================================================

create function private.definir_criado_por()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := coalesce(private.membro_atual_id(), new.criado_por);
  else
    new.criado_por := old.criado_por;
  end if;
  return new;
end;
$$;

revoke all on function private.definir_criado_por() from public;


alter table public.membro_equipe add column criado_por uuid references public.membro_equipe (id);
create index membro_equipe_criado_por_idx on public.membro_equipe (criado_por);
create trigger membro_equipe_criado_por
  before insert or update on public.membro_equipe
  for each row execute function private.definir_criado_por();

alter table public.aluno add column criado_por uuid references public.membro_equipe (id);
create index aluno_criado_por_idx on public.aluno (criado_por);
create trigger aluno_criado_por
  before insert or update on public.aluno
  for each row execute function private.definir_criado_por();

alter table public.aluno_dados_sensiveis add column criado_por uuid references public.membro_equipe (id);
create index aluno_dados_sensiveis_criado_por_idx on public.aluno_dados_sensiveis (criado_por);
create trigger aluno_dados_sensiveis_criado_por
  before insert or update on public.aluno_dados_sensiveis
  for each row execute function private.definir_criado_por();

alter table public.vinculo_academico add column criado_por uuid references public.membro_equipe (id);
create index vinculo_academico_criado_por_idx on public.vinculo_academico (criado_por);
create trigger vinculo_academico_criado_por
  before insert or update on public.vinculo_academico
  for each row execute function private.definir_criado_por();

alter table public.solicitacao add column criado_por uuid references public.membro_equipe (id);
create index solicitacao_criado_por_idx on public.solicitacao (criado_por);
create trigger solicitacao_criado_por
  before insert or update on public.solicitacao
  for each row execute function private.definir_criado_por();

alter table public.acompanhamento add column criado_por uuid references public.membro_equipe (id);
create index acompanhamento_criado_por_idx on public.acompanhamento (criado_por);
create trigger acompanhamento_criado_por
  before insert or update on public.acompanhamento
  for each row execute function private.definir_criado_por();

alter table public.anamnese add column criado_por uuid references public.membro_equipe (id);
create index anamnese_criado_por_idx on public.anamnese (criado_por);
create trigger anamnese_criado_por
  before insert or update on public.anamnese
  for each row execute function private.definir_criado_por();

alter table public.supervisao add column criado_por uuid references public.membro_equipe (id);
create index supervisao_criado_por_idx on public.supervisao (criado_por);
create trigger supervisao_criado_por
  before insert or update on public.supervisao
  for each row execute function private.definir_criado_por();

alter table public.atendimento add column criado_por uuid references public.membro_equipe (id);
create index atendimento_criado_por_idx on public.atendimento (criado_por);
create trigger atendimento_criado_por
  before insert or update on public.atendimento
  for each row execute function private.definir_criado_por();

alter table public.encaminhamento add column criado_por uuid references public.membro_equipe (id);
create index encaminhamento_criado_por_idx on public.encaminhamento (criado_por);
create trigger encaminhamento_criado_por
  before insert or update on public.encaminhamento
  for each row execute function private.definir_criado_por();


comment on column public.membro_equipe.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
comment on column public.aluno.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
comment on column public.aluno_dados_sensiveis.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
comment on column public.vinculo_academico.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
comment on column public.solicitacao.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
comment on column public.acompanhamento.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
comment on column public.anamnese.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
comment on column public.supervisao.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
comment on column public.atendimento.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
comment on column public.encaminhamento.criado_por is 'Membro da equipe que criou o registro. Preenchido pelo banco.';
;
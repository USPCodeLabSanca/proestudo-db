# Gráficos da tela de Relatórios

Gráficos do relatório anual do ProEstudo que o banco atual comporta, na tela `/relatorios` (branch `graficos`).
A numeração é a da lista do ProEstudo; ela também é o N da legenda "Figura N." na tela.

Cada gráfico segue o padrão do gráfico 1 (ver `CLAUDE.md`): uma função SQL `public.relatorio_*` de agregação, uma função em `frontend/src/services/relatorioService.js` e uma entrada em `frontend/src/pages/Relatorios/graficosRelatorio.js`, desenhada pelos componentes de `frontend/src/components/Relatorios/`.

> **Situação:** as migrations abaixo **ainda não foram aplicadas** no Supabase. Até serem aplicadas, a tela mostra "Não foi possível carregar o gráfico." nos gráficos novos. O gráfico 1 continua funcionando como antes.

## 1. Gráficos feitos e migrations, na ordem para aplicar

Pré-requisito: `20261202120000_relatorio_estudantes_atendidos.sql` (gráfico 1, já existia).

| Ordem | Gráfico | Função | Migration (`supabase/migrations/`) |
|---|---|---|---|
| 1 | 2. Atendimentos realizados por mês | `relatorio_atendimentos_por_mes` | `20261204120000_relatorio_atendimentos_por_mes.sql` |
| 2 | 5. Atendimentos por status | `relatorio_atendimentos_por_status` | `20261204120100_relatorio_atendimentos_por_status.sql` |
| 3 | 7. Agendados × realizados por semana, por estagiário | `relatorio_agendados_realizados_por_semana` | `20261204120200_relatorio_agendados_realizados_por_semana.sql` |
| 4 | 3. Solicitações recebidas por mês | `relatorio_solicitacoes_por_mes` | `20261204120300_relatorio_solicitacoes_por_mes.sql` |
| 5 | 8. Estudantes por quantidade de atendimentos realizados | `relatorio_estudantes_por_qtd_atendimentos` | `20261204120400_relatorio_estudantes_por_qtd_atendimentos.sql` |
| 6 | 20. Principais temas | `relatorio_temas` | `20261204120500_relatorio_temas.sql` |
| 7 | 15. Estudantes atendidos por centro/instituto | `relatorio_perfil_unidade_academica` | `20261204120600_relatorio_perfil_unidade_academica.sql` |
| 8 | 16. Estudantes atendidos por ano de ingresso | `relatorio_perfil_ano_ingresso` | `20261204120700_relatorio_perfil_ano_ingresso.sql` |
| 9 | 17. Estudantes atendidos por forma de ingresso | `relatorio_perfil_forma_ingresso` | `20261204120800_relatorio_perfil_forma_ingresso.sql` |
| 10 | 19. Como os estudantes atendidos conheceram o ProEstudo | `relatorio_perfil_canal_divulgacao` | `20261204120900_relatorio_perfil_canal_divulgacao.sql` |
| 11 | 13. Estudantes atendidos que cursaram outra graduação | `relatorio_perfil_outra_graduacao` | `20261204121000_relatorio_perfil_outra_graduacao.sql` |
| 12 | 14. Estudantes atendidos que vieram de transferência | `relatorio_perfil_transferencia` | `20261204121100_relatorio_perfil_transferencia.sql` |
| 13 | 9. Estudantes atendidos por nível do curso | `relatorio_perfil_nivel_curso` | `20261204121200_relatorio_perfil_nivel_curso.sql` |

Cada migration só cria uma função (`create function`, `revoke`, `grant`, `comment`); nenhuma mexe em tabela, dado ou política. Todas são `language sql stable security invoker set search_path = ''`, recebem `(p_polo_id int, p_inicio timestamptz, p_fim timestamptz)`, contam o período `[p_inicio, p_fim)`, devolvem só números agregados e não usam SQL dinâmico. Elas não dependem umas das outras, mas a ordem acima é a dos commits.

## 2. Consultas de conferência

Uma consulta por gráfico, escrita direto nas tabelas (sem chamar a função), para rodar no SQL Editor e comparar com a tela. Logo abaixo de cada uma está a chamada da própria função, com os mesmos parâmetros.

Como usar:

- Troque os valores do bloco `params` no começo: `polo_id` (veja `select id, nome from public.polo;`), `inicio` = primeiro dia do período e `fim` = **dia seguinte** ao último. Ano todo 2026: `'2026-01-01'` e `'2027-01-01'`. 1º semestre 2026: `'2026-01-01'` e `'2026-07-01'`. São as mesmas datas que a tela usa (fuso de São Paulo).
- **O SQL Editor roda sem RLS** (vê tudo). Para os números baterem com a tela, entre no sistema como **administração**. Supervisão vê todos os atendimentos, mas só as solicitações do próprio polo (gráfico 3). Atendente só vê os próprios casos, então os gráficos dele são parciais.
- Nos gráficos por mês e por semana (2, 3 e 7), a tela e a função mostram também os meses/semanas com 0; a consulta de conferência lista só os que têm dado. No gráfico 8, a função preenche com 0 as quantidades que ninguém teve; a consulta lista só as que existem.
- Nos gráficos de perfil (9, 13 a 17 e 19), a soma de "estudantes" tem que dar o número de "estudantes atendidos" do gráfico 1 no mesmo filtro. A soma do gráfico 8 também.

### Gráfico 1. Estudantes atendidos × atendimentos realizados (já existia)

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
select count(distinct c.aluno_id)::int as estudantes_atendidos,
       count(*)::int                   as atendimentos_realizados
from params p
join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
where a.status = 'realizado';
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_estudantes_atendidos(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 2. Atendimentos realizados por mês

Barras por mês ("Jan" a "Dez"; no 1º semestre, "Jan" a "Jun").

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
select date_trunc('month', a.inicio at time zone 'America/Sao_Paulo')::date as mes,
       count(*)::int as atendimentos_realizados
from params p
join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
where a.status = 'realizado'
group by 1
order by 1;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_atendimentos_por_mes(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 5. Atendimentos por status

Barras na ordem Agendados, Realizados, Faltas, Reagendados, Cancelados. A tela mostra os nomes no plural; a consulta mostra o valor gravado em `atendimento.status`.

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
select a.status, count(*)::int as atendimentos
from params p
join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
group by a.status
order by a.status;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_atendimentos_por_status(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 7. Agendados × realizados por semana, por estagiário

Barras agrupadas por semana (cinza = agendados, preto = realizados), com o filtro **Estagiário** na tela ("Todos os estagiários" soma todos). O rótulo da semana é a segunda-feira (`dd/mm`). Para conferir "todos os estagiários", some as linhas da mesma semana.

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
select a.atendente_id,
       m.nome as atendente_nome,
       date_trunc('week', a.inicio at time zone 'America/Sao_Paulo')::date as semana,
       count(*)::int                                          as agendados,
       (count(*) filter (where a.status = 'realizado'))::int  as realizados
from params p
join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
join public.membro_equipe m   on m.id = a.atendente_id
group by a.atendente_id, m.nome, 3
order by m.nome, 3;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_agendados_realizados_por_semana(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 3. Solicitações recebidas por mês

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
select date_trunc('month', s.recebida_em at time zone 'America/Sao_Paulo')::date as mes,
       count(*)::int as solicitacoes
from params p
join public.solicitacao s on s.polo_id = p.polo_id
                         and s.recebida_em >= p.inicio and s.recebida_em < p.fim
group by 1
order by 1;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_solicitacoes_por_mes(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 8. Estudantes por quantidade de atendimentos realizados

Barras "1, 2, 3..." = quantos estudantes tiveram exatamente essa quantidade de atendimentos realizados no período.

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
select x.quantidade as atendimentos, count(*)::int as estudantes
from (
  select c.aluno_id, count(*)::int as quantidade
  from params p
  join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
  join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
  where a.status = 'realizado'
  group by c.aluno_id
) x
group by x.quantidade
order by x.quantidade;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_estudantes_por_qtd_atendimentos(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 20. Principais temas

Em quantos atendimentos realizados cada tema foi trabalhado, do mais frequente para o menos.

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
select t.nome as tema, count(*)::int as atendimentos
from params p
join public.atendimento a        on a.inicio >= p.inicio and a.inicio < p.fim
join public.acompanhamento c     on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
join public.atendimento_tema atm on atm.atendimento_id = a.id
join public.tema t               on t.id = atm.tema_id
where a.status = 'realizado'
group by t.nome
order by atendimentos desc, t.nome;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_temas(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 15. Estudantes atendidos por centro/instituto

Os gráficos de perfil (15, 16, 17, 19, 13, 14 e 9) contam estudantes distintos com pelo menos 1 atendimento realizado no período, pelo acompanhamento do atendimento realizado **mais recente** (ver decisões). Na tela, "Não informado" fica sempre por último.

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
, atendidos as (
  select c.aluno_id, c.vinculo_academico_id, c.canal_divulgacao_id,
         row_number() over (partition by c.aluno_id order by a.inicio desc, a.id desc) as ordem
  from params p
  join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
  join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
  where a.status = 'realizado'
)
select coalesce(u.sigla, 'Não informado') as categoria, count(*)::int as estudantes
from atendidos e
left join public.vinculo_academico v on v.id = e.vinculo_academico_id
left join public.curso cu            on cu.id = v.curso_id
left join public.unidade_academica u on u.id = cu.unidade_academica_id
where e.ordem = 1
group by 1
order by 2 desc, 1;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_perfil_unidade_academica(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 16. Estudantes atendidos por ano de ingresso

Na tela, anos em ordem crescente.

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
, atendidos as (
  select c.aluno_id, c.vinculo_academico_id, c.canal_divulgacao_id,
         row_number() over (partition by c.aluno_id order by a.inicio desc, a.id desc) as ordem
  from params p
  join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
  join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
  where a.status = 'realizado'
)
select coalesce(v.ano_ingresso::text, 'Não informado') as categoria, count(*)::int as estudantes
from atendidos e
left join public.vinculo_academico v on v.id = e.vinculo_academico_id
where e.ordem = 1
group by 1
order by 2 desc, 1;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_perfil_ano_ingresso(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 17. Estudantes atendidos por forma de ingresso

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
, atendidos as (
  select c.aluno_id, c.vinculo_academico_id, c.canal_divulgacao_id,
         row_number() over (partition by c.aluno_id order by a.inicio desc, a.id desc) as ordem
  from params p
  join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
  join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
  where a.status = 'realizado'
)
select coalesce(fi.nome, 'Não informado') as categoria, count(*)::int as estudantes
from atendidos e
left join public.vinculo_academico v on v.id = e.vinculo_academico_id
left join public.forma_ingresso fi    on fi.id = v.forma_ingresso_id
where e.ordem = 1
group by 1
order by 2 desc, 1;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_perfil_forma_ingresso(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 19. Como os estudantes atendidos conheceram o ProEstudo

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
, atendidos as (
  select c.aluno_id, c.vinculo_academico_id, c.canal_divulgacao_id,
         row_number() over (partition by c.aluno_id order by a.inicio desc, a.id desc) as ordem
  from params p
  join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
  join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
  where a.status = 'realizado'
)
select coalesce(cd.nome, 'Não informado') as categoria, count(*)::int as estudantes
from atendidos e
left join public.canal_divulgacao cd on cd.id = e.canal_divulgacao_id
where e.ordem = 1
group by 1
order by 2 desc, 1;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_perfil_canal_divulgacao(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 13. Estudantes atendidos que cursaram outra graduação

Na tela, "Sim" e "Não" aparecem sempre (com 0 se for o caso); "Não informado" só se houver.

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
, atendidos as (
  select c.aluno_id, c.vinculo_academico_id, c.canal_divulgacao_id,
         row_number() over (partition by c.aluno_id order by a.inicio desc, a.id desc) as ordem
  from params p
  join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
  join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
  where a.status = 'realizado'
)
select case v.cursou_outra_graduacao when true then 'Sim' when false then 'Não' else 'Não informado' end as categoria, count(*)::int as estudantes
from atendidos e
left join public.vinculo_academico v on v.id = e.vinculo_academico_id
where e.ordem = 1
group by 1
order by 2 desc, 1;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_perfil_outra_graduacao(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 14. Estudantes atendidos que vieram de transferência

Mesma regra do gráfico 13.

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
, atendidos as (
  select c.aluno_id, c.vinculo_academico_id, c.canal_divulgacao_id,
         row_number() over (partition by c.aluno_id order by a.inicio desc, a.id desc) as ordem
  from params p
  join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
  join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
  where a.status = 'realizado'
)
select case v.veio_transferencia when true then 'Sim' when false then 'Não' else 'Não informado' end as categoria, count(*)::int as estudantes
from atendidos e
left join public.vinculo_academico v on v.id = e.vinculo_academico_id
where e.ordem = 1
group by 1
order by 2 desc, 1;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_perfil_transferencia(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

### Gráfico 9. Estudantes atendidos por nível do curso

Na tela, ordem Graduação, Pós-graduação, Outro, Não informado (só os que têm estudante).

```sql
with params as (
  select 1 as polo_id,  -- id do polo (select id, nome from public.polo;)
         timestamp '2026-01-01' at time zone 'America/Sao_Paulo' as inicio,  -- 1º dia do período
         timestamp '2027-01-01' at time zone 'America/Sao_Paulo' as fim     -- dia seguinte ao último (1º semestre: '2026-07-01')
)
, atendidos as (
  select c.aluno_id, c.vinculo_academico_id, c.canal_divulgacao_id,
         row_number() over (partition by c.aluno_id order by a.inicio desc, a.id desc) as ordem
  from params p
  join public.atendimento a     on a.inicio >= p.inicio and a.inicio < p.fim
  join public.acompanhamento c  on c.id = a.acompanhamento_id and c.polo_id = p.polo_id
  where a.status = 'realizado'
)
select case cu.nivel when 'graduacao' then 'Graduação' when 'pos_graduacao' then 'Pós-graduação' when 'outro' then 'Outro' else 'Não informado' end as categoria, count(*)::int as estudantes
from atendidos e
left join public.vinculo_academico v on v.id = e.vinculo_academico_id
left join public.curso cu            on cu.id = v.curso_id
where e.ordem = 1
group by 1
order by 2 desc, 1;
```

Chamada da função, para comparar:

```sql
select * from public.relatorio_perfil_nivel_curso(
  1,
  timestamp '2026-01-01' at time zone 'America/Sao_Paulo',
  timestamp '2027-01-01' at time zone 'America/Sao_Paulo'
);
```

## 3. Decisões tomadas sem consulta

Escolhi sempre a opção mais conservadora. Se alguma não servir, é só avisar.

**Tela e visual**

- **Número da figura:** "Figura N." usa a numeração da lista do ProEstudo (o gráfico 1 já era "Figura 1."), não a posição no seletor. O seletor "Gráfico" lista os gráficos nessa numeração, em ordem crescente; o padrão continua sendo o gráfico 1.
- **Gráfico 1 igual:** o componente `BarrasComparativoChart` virou o genérico `BarrasChart` (e o CSS virou `GraficoRelatorio.css`). Conferi que o SVG do gráfico 1 sai idêntico, caractere por caractere, ao da `main` (mesmo título, legenda, eixos, nome do PNG).
- **Componentes novos:** `BarrasAgrupadasChart` (várias séries, em preto e cinzas) e `BarrasPeriodoChart` (mês ou semana). Os três usam a mesma moldura (`MolduraGrafico`): barras pretas de cantos retos, grade horizontal cinza, linha do zero preta, títulos dos eixos, valor acima de cada barra, Arial.
- **Chave das séries no PNG:** no gráfico 7, a chave "Agendados / Realizados" fica dentro do desenho e vai junto no PNG, porque sem ela o gráfico não se lê. O que fica fora do PNG continua sendo só o título e a legenda "Figura N.".
- **Rótulos compridos:** quando o nome não cabe embaixo da barra, ele quebra em até 3 linhas; se nem uma palavra cabe (temas, formas de ingresso, canais), os rótulos ficam inclinados a 45°. Nada é cortado ou abreviado.
- **Muitas barras:** quando as barras ficariam finas demais para o valor caber em cima (ex.: 53 semanas no gráfico 7), o gráfico fica mais largo que 820 px e a área rola na horizontal; o PNG sai na largura inteira.
- **Gráfico 7, forma:** filtro "Estagiário" + barras agrupadas por semana, em vez de um gráfico com todos os estagiários juntos (com 53 semanas ficaria ilegível). O filtro começa em "Todos os estagiários" (soma de todos).
- **Gráfico 7, quem entra no filtro:** todo atendente com pelo menos um atendimento no polo e no período, de qualquer vínculo (estagiário, bolsista, voluntário, docente), porque o banco não garante que só estagiários atendem.

**Números**

- **"Agendados" muda de sentido entre os gráficos 5 e 7.** No 5 é o status `agendado` (atendimentos ainda não marcados como realizado, falta etc.), porque o gráfico mostra cada status separado. No 7 é **todo atendimento marcado para a semana**, qualquer status (inclusive falta, reagendado e cancelado), que é o "agendados × realizados" da planilha de agendamento. A legenda do 7 diz isso.
- **Fuso:** mês e semana são contados no fuso `America/Sao_Paulo`, fixo nas funções, o mesmo dos filtros da tela.
- **Semana:** de segunda a domingo (`date_trunc('week')`). A primeira semana do período pode começar no ano anterior (ex.: 29/12/2025 para 2026), mas só conta atendimentos de dentro do período.
- **Meses e semanas vazios** aparecem com 0, para a série ficar completa.
- **Gráfico 3:** conta todas as solicitações recebidas, qualquer status (pendente, agendada, sem retorno, cancelada). O polo é o da própria solicitação (`solicitacao.polo_id`). Pelo RLS atual, só a administração vê solicitações de outro polo.
- **Gráfico 8:** conta por aluno (somando todos os acompanhamentos dele no polo), não por acompanhamento. As quantidades vão de 1 até a maior, com 0 nas que ninguém teve.
- **Gráfico 20:** conta atendimentos (um atendimento com 3 temas conta nos 3), não estudantes. Temas com 0 não aparecem. Temas desativados ainda aparecem se foram usados no período. Empate fica em ordem alfabética.
- **Perfil (9, 13–17, 19):** estudantes distintos com pelo menos 1 atendimento realizado no período e no polo. Se o estudante teve atendimentos realizados em mais de um acompanhamento no período (ex.: um encerrado e um novo, em cursos diferentes), vale o acompanhamento do atendimento realizado mais recente. Curso, ano e forma de ingresso, outra graduação e transferência vêm de `acompanhamento.vinculo_academico_id`; o canal (gráfico 19) vem de `acompanhamento.canal_divulgacao_id`. Valor nulo ou acompanhamento sem vínculo vira "Não informado".
- **Gráfico 15:** agrupa pela sigla da unidade acadêmica (CCET, EESC...), que é o que aparece no gráfico.
- **Ordem na tela:** quem ordena é o front (`relatorioService.js` e `graficosRelatorio.js`), não a ordem que o RPC devolve.
- **RLS:** todas as funções são `security invoker`, então cada pessoa só conta o que pode ver. Para um atendente, os gráficos mostram só os próprios casos.

## 4. O que ficou de fora e por quê

- **4:** provável duplicata do 8 (instrução da tarefa).
- **6, 10, 11, 12, 18 e 21 a 25:** sem dado no banco ou dado sensível (instrução da tarefa). Nenhum deles foi feito nem tem migration.
- **Período personalizado e "todos os tempos":** a tela de Relatórios continua só com 1º semestre e ano todo, como antes.

## 5. Como foi testado e o que não foi

Testado:

- `npm run lint` e `npm run build` em `frontend/` antes de cada commit.
- Gráfico 1: o SVG gerado pelo componente novo é idêntico ao da `main` em 6 conjuntos de valores (renderização no servidor do Vite).
- SQL: as 14 funções (a do gráfico 1 e as 13 novas) foram criadas num Postgres 17 em memória (PGlite), fora do Supabase, com o schema de `20261027141857_estrutura.sql`, os catálogos e **dados fictícios** (90 alunos, 110 acompanhamentos, 4 atendentes, ~560 atendimentos, 180 solicitações, inclusive atendimentos às 00:00 e às 23:30 nas viradas de ano e de semestre, alunos com dois acompanhamentos e campos nulos). Para 2 polos × 4 períodos, cada função bateu com a consulta de conferência acima, e as somas dos gráficos 8, 9, 13–17 e 19 bateram com o gráfico 1. As consultas deste documento são as mesmas que foram executadas nesse teste.
- Visual: os componentes foram desenhados com dados fictícios numa página separada e conferidos em capturas do Chrome sem interface (rótulos quebrados e inclinados, 53 semanas com rolagem, chave das séries).

**Não testado no navegador:** a tela `/relatorios` de verdade (com backend, login e Supabase), porque as funções ainda não existem no banco; o botão Baixar PNG dos gráficos novos; o RLS por papel (administração, supervisão, atendente); e o filtro Estagiário com dados reais.

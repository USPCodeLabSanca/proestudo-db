# ProEstudo DB

Sistema de registro de atendimentos do **ProEstudo UFSCar**, desenvolvido por uma equipe do **CodeLabs USP São Carlos** (Dev.Boost 2026.2).

## O problema

O ProEstudo é um programa do Departamento de Psicologia da UFSCar que ajuda estudantes de graduação e pós a desenvolver hábitos e estratégias de estudo, com atendimentos individuais na UFSCar e na USP São Carlos.

Hoje os atendimentos são registrados em formulários do Google, com um formulário por campus e por ano. Isso gera três problemas:

- **Histórico fragmentado:** quando um aluno volta ao programa em outro ano, o histórico dele fica espalhado ou se perde.
- **Dados inconsistentes:** campos digitados à mão (como o nome do aluno) e preenchimento não padronizado dificultam juntar e comparar os dados.
- **Relatório anual manual:** os números e gráficos do relatório são consolidados à mão no fim do ano.

## O objetivo

- Registro único por aluno, com histórico contínuo entre anos, como um prontuário
- Formulário de atendimento padronizado, com menos campos digitados à mão
- Relatórios gerados direto dos dados, sem consolidação manual
- Estrutura que aceite novos temas e intervenções sem refazer o banco

## Stack

| Camada | Ferramenta |
| --- | --- |
| Banco de dados | PostgreSQL, hospedado no Supabase (região São Paulo) |
| Entrada de dados | NocoDB |
| Relatórios | Power BI |

## Estrutura do repositório

```
docs/              decisões, requisitos e documentação
modelagem/         diagrama ER e scripts SQL
dados-ficticios/   dataset fictício compartilhado para testes
relatorios/        arquivos de dashboard e relatório
```

## Equipe

| Frente | Responsável |
| --- | --- |
| Modelagem do banco | a definir |
| Supabase | a definir |
| NocoDB (formulário) | a definir |
| Power BI | a definir |
| LGPD e testes | a definir |

Liderança: [Davi](https://github.com/davivi-py)

## Regras do repositório

O ProEstudo lida com dados sensíveis de estudantes (saúde mental, identidade de gênero, orientação sexual, situação socioeconômica), protegidos pela LGPD e pelo sigilo profissional da Psicologia. Por isso:

1. **Só dados fictícios.** Nenhum dado real de aluno entra aqui, nem anonimizado, nem "só pra testar".
2. **Nenhuma chave ou senha no código.** Credenciais ficam no arquivo `.env`, que já está no `.gitignore`.
3. **Nenhum documento interno do ProEstudo.** Relatórios, prints de formulários preenchidos e resumos de caso ficam fora do repositório.
4. **Arquivos `.pbix` guardam uma cópia dos dados.** Só commitar os que foram feitos com dados fictícios.
5. **Nunca usar "Publish to web" no Power BI**, porque ele gera um link público.

## Status

Fase inicial: definição do modelo de dados e primeiras configurações de cada ferramenta.

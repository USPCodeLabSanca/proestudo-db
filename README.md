# ProEstudo DB

Sistema de registro de atendimentos do **ProEstudo UFSCar**, desenvolvido por uma equipe do **CodeLabs USP São Carlos** (Dev.Boost 2026.2).

## O problema

O ProEstudo é um programa do Departamento de Psicologia da UFSCar que ajuda estudantes de graduação e pós a desenvolver hábitos e estratégias de estudo, com atendimentos individuais na UFSCar e na USP São Carlos.

Hoje os atendimentos são registrados em formulários do Google, com um formulário por campus e por ano. Isso gera três problemas:

- **Histórico fragmentado:** cada atendimento vira uma resposta solta de formulário. Juntar o histórico de um aluno é trabalho manual, e quando ele volta ao programa em outro ano o histórico se espalha ou se perde.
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
| Autenticação | Supabase Auth |
| API e regras de acesso | Backend Node.js + Express, com RLS do Supabase |
| Interface | React + Vite |
| Hospedagem do front | Vercel (planejado) |
| Relatórios | Power BI |

O frontend não consulta tabelas do Supabase diretamente. Login e recuperação de senha usam Supabase Auth; operações e leituras de dados passam pela API. A chave `service_role` não é utilizada.

## Estrutura do repositório

```
frontend/          interface web (React + Vite)
modelagem/         diagrama do modelo de dados e scripts SQL
docs/              decisões, requisitos e documentação
dados-ficticios/   dataset fictício compartilhado para testes
relatorios/        arquivos de dashboard e relatório (Power BI)
```

## Modelo de dados

22 tabelas, organizadas em módulos: prontuário do aluno, acompanhamento, atendimento, equipe e catálogos. Dados sensíveis (identidade de gênero, orientação sexual, anamnese) ficam em tabelas separadas, com acesso restrito.

![Modelo de dados](modelagem/schema_bd_proestudo.webp)

## Como executar localmente

Pré-requisitos: Node.js 20+ e acesso ao projeto Supabase.

1. Aplique as migrations de `supabase/migrations/` em ordem.
2. Configure `backend/.env` a partir de `backend/.env.example`, preenchendo `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `CORS_ORIGINS=http://localhost:5173`.
3. Inicie a API:

```bash
cd backend
npm install
npm run dev
```

Para enviar avisos de confirmação de agendamento, configure `RESEND_API_KEY`, `RESEND_SENDER_EMAIL` e `RESEND_SENDER_NAME` em `backend/.env`, junto com `FRONT_URL` e `OUTBOX_DATABASE_URL`. No painel do Resend, verifique um domínio próprio, publique os registros DNS solicitados e cadastre um remetente desse domínio. Os detalhes estão em [backend/README.md](backend/README.md).

4. Em outro terminal, inicie o frontend (não é necessário criar `.env` nele):

```bash
cd frontend
npm install
npm run dev
```

O Vite encaminha `/api` para o backend local. A configuração pública necessária ao Supabase Auth é fornecida pela API em runtime; nenhuma chave privada é enviada ao navegador.

## Status

**MVP em desenvolvimento.** Prazos do Dev.Boost: MVP em 25/11/2026, apresentação final em 02/12/2026.

**Pronto**
- Banco criado no Supabase, com RLS ligado em todas as tabelas
- Catálogos populados (cursos, temas, intervenções etc.)
- Backend REST com autenticação por token, validação, auditoria e acesso ao banco sob o contexto do usuário
- Telas de alunos, atendimentos, agenda e visão geral integradas à API

**Próximos passos**
- Aplicar e validar as migrations no projeto Supabase real
- Publicar frontend e backend
- Conectar o Power BI ao banco

**Em definição com o ProEstudo**
- Hospedagem definitiva e quem contrata
- Quem mantém o sistema depois do Dev.Boost

## Regras do repositório

O ProEstudo lida com dados sensíveis de estudantes (saúde mental, identidade de gênero, orientação sexual, situação socioeconômica), protegidos pela LGPD e pelo sigilo profissional da Psicologia. Por isso:

1. **Só dados fictícios.** Nenhum dado real de aluno entra aqui, nem anonimizado, nem "só pra testar".
2. **Nenhuma chave ou senha no código.** Credenciais do servidor ficam em `backend/.env`, ignorado pelo Git. A chave `service_role` do Supabase nunca vai pro front.
3. **Nenhum documento interno do ProEstudo.** Relatórios, prints de formulários preenchidos e resumos de caso ficam fora do repositório.
4. **Arquivos `.pbix` guardam uma cópia dos dados.** Só commitar os que foram feitos com dados fictícios.
5. **Nunca usar "Publish to web" no Power BI**, porque ele gera um link público.
6. **Nunca desligar o RLS de uma tabela**, nem pra testar.

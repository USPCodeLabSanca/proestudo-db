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
| Login, API e regras de acesso | Supabase (Auth, API e RLS), sem servidor próprio |
| Interface das estagiárias | Front-end próprio em React + Vite |
| Hospedagem do front | Vercel (planejado) |
| Relatórios | Power BI |

> O NocoDB fazia parte da stack original, mas saiu em novembro/2026 por falta de onde hospedá-lo. O front próprio fala direto com o Supabase.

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

## Como rodar o front-end

Pré-requisito: [Node.js](https://nodejs.org/) instalado.

```bash
cd frontend
npm install
```

Crie um arquivo `frontend/.env` com as chaves do projeto no Supabase (botão **Connect** no painel do projeto). Peça acesso ao projeto pra liderança se ainda não tiver.

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Depois:

```bash
npm run dev
```

O endereço local aparece no terminal (normalmente `http://localhost:5173`).

## Equipe

| Frente | Responsável |
| --- | --- |
| Liderança, LGPD e Power BI | [Davi](https://github.com/davivi-py) |
| Modelagem e banco (Supabase) | Matheus Gregório |
| Front-end | Pedro Sarni, Laís Fiori |
| Catálogos do banco | João Victor Simplício |

## Status

**MVP em desenvolvimento.** Prazos do Dev.Boost: MVP em 25/11/2026, apresentação final em 02/12/2026.

**Pronto**
- Banco criado no Supabase, com RLS ligado em todas as tabelas
- Catálogos populados (cursos, temas, intervenções etc.)
- Login, sessão e recuperação de senha no front
- Telas de alunos (lista, detalhe, cadastro) e de atendimentos (lista, novo atendimento), ainda com dados fictícios em memória

**Próximos passos**
- Ligar as telas de alunos e atendimentos ao Supabase (hoje usam `frontend/src/services/mock`)
- Regras de acesso (policies de RLS) por papel e por polo
- Publicar o front na Vercel
- Subir as migrations do banco para `modelagem/`
- Conectar o Power BI ao banco

**Em definição com o ProEstudo**
- Hospedagem definitiva e quem contrata
- Quem pode ver os dados de quem
- Quem mantém o sistema depois do Dev.Boost

## Regras do repositório

O ProEstudo lida com dados sensíveis de estudantes (saúde mental, identidade de gênero, orientação sexual, situação socioeconômica), protegidos pela LGPD e pelo sigilo profissional da Psicologia. Por isso:

1. **Só dados fictícios.** Nenhum dado real de aluno entra aqui, nem anonimizado, nem "só pra testar".
2. **Nenhuma chave ou senha no código.** Credenciais ficam no arquivo `.env`, que já está no `.gitignore`. A chave `service_role` do Supabase nunca vai pro front.
3. **Nenhum documento interno do ProEstudo.** Relatórios, prints de formulários preenchidos e resumos de caso ficam fora do repositório.
4. **Arquivos `.pbix` guardam uma cópia dos dados.** Só commitar os que foram feitos com dados fictícios.
5. **Nunca usar "Publish to web" no Power BI**, porque ele gera um link público.
6. **Nunca desligar o RLS de uma tabela**, nem pra testar.

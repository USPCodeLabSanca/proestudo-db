# ProEstudo — Back-end (Node.js)

API REST em Node 20+ (Express 5) que liga o frontend ao banco no Supabase.

## Como funciona

```
React ──login──▶ Supabase Auth ──(token)──┐
  └── Authorization: Bearer <token> ──▶ API Node ──(mesmo token)──▶ Supabase (Postgres + RLS)
```

- O login continua no **Supabase Auth**. O frontend manda o token em toda chamada.
- A API confirma o token e exige que a pessoa esteja **ativa em `membro_equipe`** (a ligação é pelo **e-mail**, igual ao RLS do banco).
- A API fala com o banco **como o próprio usuário** (usa o token dele). Assim o **RLS e os gatilhos que vocês já escreveram continuam valendo**: cada pessoa só enxerga o que as políticas liberam, e o `criado_por` é preenchido pelo banco. A API **não usa a `service_role`** para dados.
- O que a API acrescenta: validação rígida de entrada, regras de negócio, operações atômicas (uma função no banco grava o atendimento com todas as listas de uma vez), mensagens de erro em português, registro de acessos (LGPD) e um único endereço para o frontend.
- Listas de apoio (temas, intervenções, materiais, polos, cursos…) vêm **sempre do banco** (`GET /catalogos`).

## Como rodar

1. **Banco:** aplique todas as migrations em ordem, incluindo `20261124120000_backend.sql` e `20261124130000_escopo_atendente.sql`.
2. **Variáveis:** `cp .env.example .env` e preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY` (a configuração Auth do frontend é entregue em runtime pela API) e `CORS_ORIGINS` (endereço do frontend).
3. `npm install` e `npm run dev` (porta 3333). Teste: `GET http://localhost:3333/health`.
4. **Frontend:** não crie `.env`. O Vite encaminha `/api` para `http://localhost:3333` em desenvolvimento; em produção, configure o proxy/rewrite de `/api` para o backend.
5. **Acesso:** a pessoa precisa ter (a) uma conta em Authentication > Users com e-mail **confirmado** e (b) uma linha ativa em `membro_equipe` com o **mesmo e-mail**.

`npm test` roda os testes das funções auxiliares (tradução de erros do banco, busca, datas).

## Endpoints (todas as rotas de dados em `/api/v1` exigem token; configuração pública é exceção)

| Recurso | Rotas |
|---|---|
| Configuração pública | `GET /api/public-config` (somente URL e anon key; nunca service_role) |
| Sessão | `GET /me` |
| Listas de apoio | `GET /catalogos` · admin: `GET/POST /catalogos/:nome`, `PATCH /catalogos/:nome/:id` (`polos`, `unidades-academicas`, `cursos`, `formas-ingresso`, `canais-divulgacao`, `temas`, `intervencoes`, `materiais`) |
| Equipe | `GET /equipe/basico` · `GET /equipe/atendentes` · admin: `GET/POST /equipe`, `PATCH /equipe/:id` |
| Alunos | `GET /alunos` (busca, filtros, paginação) · `GET /alunos/resumo` · `GET /alunos/buscar?q=` · `POST /alunos` · `GET /alunos/:id` (prontuário) · `GET /alunos/:id/resumo` · `PATCH /alunos/:id` · `GET/PUT /alunos/:id/dados-sensiveis` · `POST/PATCH /alunos/:id/vinculos[/:vid]` |
| Solicitações | `GET/POST /solicitacoes` · `GET/PATCH /solicitacoes/:id` · `POST /solicitacoes/:id/converter` |
| Acompanhamentos | `GET/POST /acompanhamentos` · `GET/PATCH /acompanhamentos/:id` · `POST …/encerrar` · `POST …/reabrir` · `GET/PUT …/anamnese` · `GET/POST …/supervisoes` · `PATCH …/supervisoes/:sid` |
| Atendimentos | `GET/POST /atendimentos` · `GET /atendimentos/resumo` · `GET /atendimentos/retornos-pendentes` · `GET/PATCH /atendimentos/:id` |
| Visão geral e agenda | `GET /dashboard` · `GET /agenda?de=AAAA-MM-DD&ate=AAAA-MM-DD` |

Listas paginadas: `?pagina=1&limite=20` → `{ dados, total, pagina, limite }`.
Erros: `{ "erro": { "codigo", "mensagem", "detalhes?" } }` — 401 sem sessão, 403 sem permissão, 404 não encontrado (ou fora do seu alcance), 409 conflito, 422 validação/regra.

### Regras do banco que a API respeita
- Só **um acompanhamento ativo por aluno** (`ACOMPANHAMENTO_ATIVO_EXISTE`).
- Só atendimento **realizado** tem duração, demandas, resumo, retorno, temas, intervenções, materiais e encaminhamentos. Agendado/falta/cancelado não.
- Um atendimento por horário em cada acompanhamento (`HORARIO_OCUPADO`).
- E-mail de aluno é único: `POST /alunos` com e-mail existente responde `409 ALUNO_JA_EXISTE` com `detalhes.aluno_id` (registro único por aluno).
- **Retorno:** `POST /atendimentos` com `solicitou_retorno: true` deixa o retorno *pendente*; com `retorno_agendado: { inicio, modalidade }` já cria a consulta de retorno (status `agendado`) na mesma operação.
- Atendente só registra atendimentos e acompanhamentos em seu próprio nome e no próprio polo. O RLS restringe as linhas visíveis aos acompanhamentos sob sua responsabilidade; supervisores e administradores têm visão global. A busca para iniciar um novo acompanhamento usa uma função SQL restrita que só retorna alunos sem acompanhamento ativo ou já atribuídos ao próprio atendente.

## Segurança e LGPD
- Permissões por papel e responsabilidade ficam no **RLS do banco** e são reforçadas nos endpoints: atendentes acessam apenas acompanhamentos sob sua responsabilidade; supervisores e administradores têm visão global.
- **Registro de acessos** (`log_acesso`): quem leu/alterou o quê, quando e de qual IP, **sem gravar o conteúdo**. Falha fechada: se não conseguir registrar, a ação não acontece. Só a administração lê; ninguém edita ou apaga.
- Entrada validada com Zod (campos desconhecidos são rejeitados), Helmet, CORS restrito, limite de requisições, corpo máximo de 100 KB, `Cache-Control: no-store`.
- Erros nunca devolvem SQL, stack nem valores dos dados; logs só com códigos.
- Dados sensíveis (`aluno_dados_sensiveis`, `anamnese`) têm rotas próprias, sempre auditadas, e o banco restringe à pessoa responsável, a supervisores e à administração.

## Limites desta versão
- A API e as migrations precisam ser aplicadas e validadas no projeto Supabase do ambiente antes de produção.
- O frontend usa Supabase Auth para login/sessão; toda leitura e escrita de dados da aplicação passa pela API.
- A cada chamada a API consulta o Supabase Auth para validar o token. Se o volume justificar, a validação local do JWT pode ser avaliada posteriormente.

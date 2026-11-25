# ProEstudo — Frontend

Interface React + Vite. Todas as leituras e gravações de dados de alunos, acompanhamentos, atendimentos, agenda, catálogos e indicadores passam pela API Node em `/api/v1`.

O frontend usa `@supabase/supabase-js` exclusivamente para Supabase Auth (login, sessão, logout e recuperação de senha). A URL do projeto e a anon key são obtidas em runtime por `GET /api/public-config`; não crie `.env` neste diretório. A anon key é pública e não substitui as políticas RLS. A chave `service_role` nunca deve ser enviada ao navegador.

## Desenvolvimento local

1. Inicie o backend em `http://localhost:3333` (consulte `../backend/README.md`).
2. Instale e inicie o frontend:

```bash
npm install
npm run dev
```

O `vite.config.js` encaminha `/api/*` para o backend local. Para produção, configure um rewrite/proxy do mesmo caminho para o endereço da API.

## Comandos

- `npm run dev`: servidor de desenvolvimento.
- `npm run build`: build de produção.
- `npm run lint`: ESLint.

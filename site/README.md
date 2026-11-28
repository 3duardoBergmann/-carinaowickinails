# Carina Owicki Nail Designer — site e agenda própria

Landing page da Carina Owicki (Espaço Owicki, Cachoeirinha/RS) com **sistema de agendamento próprio**:
catálogo, profissionais, calendário, horários calculados no banco, vários serviços por reserva,
consulta pela cliente e painel administrativo. Não há integração com o Simples Agenda.

## Abrir no Windows

Dê dois cliques em **`abrir-site.bat`**. Ele instala dependências (se faltar), prepara o banco local,
inicia o servidor (uma única instância) e abre http://localhost:3000. Painel: http://localhost:3000/admin.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento (porta 3000) |
| `npm run db:migrate` | aplica migrações em `supabase/migrations` |
| `npm run db:seed` | migra + catálogo inicial (só em banco novo) · `-- --demo-open` abre a agenda no banco local |
| `npm run admin:create -- --email x --password y` | cria administradora (login local) · só `--email` libera usuária do Supabase Auth |
| `npm test` | testes do motor de agendamento (PostgreSQL isolado em memória) |
| `npm run build` e `PLAYWRIGHT_HTML_OPEN=never npx playwright test` | testes ponta a ponta no build de produção, com banco isolado novo |
| `npm run typecheck` | checagem TypeScript |

## Arquitetura

- **Next.js 16 + React 19 + TypeScript**, CSS Modules com design system próprio (`src/app/globals.css`).
- **PostgreSQL** é a fonte oficial das reservas:
  - produção: **Supabase** via `DATABASE_URL` (conexão só no servidor);
  - local/testes: **PGlite** (PostgreSQL 17 embutido) com as **mesmas migrações SQL**.
- Regras de disponibilidade em SQL (`supabase/migrations/20261128000200_booking_functions.sql`):
  jornada, intervalo, folgas/horários especiais, bloqueios, antecedência mínima, janela de dias,
  tempo entre atendimentos e sequência de serviços.
- **Proteção contra conflito**: restrição de exclusão `booking_items_no_overlap` (GiST) + trava por
  profissional (`pg_advisory_xact_lock`) + revalidação transacional em `create_booking`.
  Envio repetido não duplica (chave de idempotência única).
- **RLS** em todas as tabelas; papel público só lê catálogo ativo; funções de escrita revogadas de `public`.
- **Autenticação do painel**: Supabase Auth quando `NEXT_PUBLIC_SUPABASE_*` está configurado
  (e-mail precisa estar em `admin_users`); sem Supabase, login local com senha scrypt + cookie assinado.
- **Meus agendamentos**: link secreto enviado na confirmação (`/reserva/<token>`, guardado como hash)
  e consulta por celular com código de 6 dígitos (SMS Twilio ou e-mail Resend). A resposta não revela
  se o celular tem cadastro. Limite de tentativas no banco.

```
src/app            páginas (landing, /reserva, /meus-agendamentos, /privacidade, /admin) e APIs (/api/*)
src/components     brand (logo vetorizado), landing, booking (agendador), motion (Lenis/GSAP)
src/lib            db (driver), booking (motor + regras), auth, security, admin, format, phone
supabase           migrations/*.sql e seed.sql (catálogo real)
tests              vitest (motor) e e2e (Playwright)
scripts            migrate, seed, create-admin, e2e-server
```

## Colocar em produção (Supabase + hospedagem Node, ex. Vercel)

1. Crie um projeto no Supabase (região São Paulo).
2. Rode as migrações: `supabase db push` (CLI) **ou** cole os arquivos de `supabase/migrations` em ordem
   no SQL Editor. Depois rode `supabase/seed.sql` uma vez.
3. Configure as variáveis (ver `.env.example`): `DATABASE_URL` (Transaction pooler), `SESSION_SECRET`,
   `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e um provedor de
   código (Twilio ou Resend).
4. Em Authentication › Users, crie a usuária da Carina; rode
   `DATABASE_URL=... npm run admin:create -- --email email-da-carina` para liberar o painel.
5. No painel: confirmar jornada, revisar serviços/descrições, **migrar ou bloquear** as reservas do sistema
   antigo (Migração), e só então marcar "Aceitar reservas pelo site" em Configurações.
6. Desativar o link de agendamento antigo no mesmo dia.

Detalhes do que ainda depende da cliente: `PENDENCIAS.md`.

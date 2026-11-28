# Pendências antes de publicar

## Confirmar com a Carina
- [ ] **Jornada real de atendimento.** Cadastrada provisoriamente: terça a sábado, 09:00–20:00, sem intervalo.
      (O sistema antigo mostrava horários irregulares, até 21:30 em alguns dias.) Ajustar em Painel › Profissionais.
- [ ] **Descrições dos serviços.** Nomes, preços e durações vieram da página pública atual (28/11/2026);
      as descrições curtas foram redigidas para o site e precisam de revisão.
- [ ] **Política de cancelamento.** Valor inicial: cancelar/reagendar pelo site até 24 h antes. Editar em Configurações.
- [ ] **Massagens e depilação** aparecem na bio do Instagram, mas não estavam na agenda antiga: incluir como serviços?
- [ ] Autorização para **importar nome e celular** das clientes do sistema antigo (ou apenas bloquear os horários).
- [ ] Texto da política de privacidade (revisão jurídica recomendada) e e-mail de contato, se houver.
- [ ] Fotos em alta resolução e uma foto da Carina/espaço (hoje o site usa 9 fotos públicas do Instagram, 1080 px).
- [ ] Logotipo vetorial original (o atual foi vetorizado de arquivos de 150–400 px; antenas da borboleta redesenhadas).

## Configuração técnica
- [ ] Projeto Supabase + `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- [ ] `SESSION_SECRET` forte na hospedagem.
- [ ] Provedor de código para "Meus agendamentos": Twilio (SMS) ou Resend (e-mail, só para quem informou e-mail).
      Sem provedor, a cliente usa o link recebido na confirmação.
- [ ] Domínio definitivo em `NEXT_PUBLIC_SITE_URL` (SEO, Open Graph, sitemap).
- [ ] Usuária administradora no Supabase Auth + `npm run admin:create -- --email ...`.

## Virada do sistema antigo (não manter duas agendas abertas)
1. Listar reservas futuras no Simples Agenda.
2. Painel › Migração: pré-visualizar, depois importar ou só bloquear.
3. Configurações › marcar "Aceitar reservas pelo site" (exige confirmar a migração).
4. Desativar o link antigo e atualizar o link da bio do Instagram.

## Banco local de desenvolvimento
- Fica em `%LOCALAPPDATA%\carina-owicki-nails\pglite` (fora do OneDrive). A agenda foi aberta nele só para testes
  (`db:seed -- --demo-open`) e contém uma reserva de teste ("Cliente Teste Site", 01/12 10:00).

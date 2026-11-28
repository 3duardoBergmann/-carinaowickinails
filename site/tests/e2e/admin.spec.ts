import { expect, test } from '@playwright/test';
import { CARINA, SVC, addDays, adminLogin, firstOpenDay, flash, readOtp, skipIntro, slotsOn, testPhone } from './helpers';

test.describe('painel administrativo', () => {
  test('acesso protegido', async ({ page, request }) => {
    await page.goto('/admin/reservas');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.getByLabel('E-mail').fill('ninguem@teste.test');
    await page.getByLabel('Senha').fill('senha-errada-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.locator('form [role="alert"]')).toContainText('E-mail ou senha incorretos');
    // cookie forjado não passa da checagem do servidor
    await page.context().addCookies([{ name: 'co_admin', value: 'forjado.assinatura', url: 'http://localhost:3100' }]);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login$/);
    // APIs de cliente exigem verificação
    expect((await request.get('/api/my/bookings')).status()).toBe(401);
    expect((await request.get('/api/manage/token-inexistente-0000000000')).status()).toBe(404);
  });

  test('serviço: cadastro, alteração de preço sem afetar reservas antigas', async ({ page, request }) => {
    await adminLogin(page);
    await page.goto('/admin/servicos');
    const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Cadastrar serviço' }) });
    await form.getByLabel('Nome').fill('Serviço Teste E2E');
    await form.getByLabel('Categoria').fill('Testes');
    await form.getByLabel('Preço (R$)').fill('55,00');
    await form.getByLabel('Duração (min)').fill('30');
    await form.getByRole('button', { name: 'Cadastrar serviço' }).click();
    await expect(page.getByText('Serviço cadastrado.')).toBeVisible();

    const catalog = await (await request.get('/api/catalog')).json();
    const svc = catalog.services.find((s: { name: string }) => s.name === 'Serviço Teste E2E');
    expect(svc.priceCents).toBe(5500);

    // reserva com o preço atual
    const chain = [{ serviceId: svc.id, professionalId: CARINA }];
    const day = await firstOpenDay(request, chain, 9);
    const [slot] = await slotsOn(request, chain, day);
    const booked = await (
      await request.post('/api/bookings', {
        data: { idempotencyKey: `svc-${Date.now()}-abcdef`, items: chain, startsAt: slot, consent: true, customer: { name: 'Cliente Serviço Teste', phone: testPhone() } },
      })
    ).json();
    expect(booked.booking.totalCents).toBe(5500);

    // altera o preço
    const row = page.locator('tr').filter({ hasText: 'Serviço Teste E2E' });
    await row.getByText('Editar').click();
    await row.getByLabel('Preço (R$)').fill('70,00');
    await row.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText(/Serviço atualizado/)).toBeVisible();
    const after = await (await request.get('/api/catalog')).json();
    expect(after.services.find((s: { id: string }) => s.id === svc.id).priceCents).toBe(7000);
    const manage = await (await request.get(`/api/manage/${booked.manageToken}`)).json();
    expect(manage.totalCents).toBe(5500);
  });

  test('profissional: cadastro, jornada e serviços aparecem no agendamento', async ({ page, request }) => {
    await adminLogin(page);
    await page.goto('/admin/profissionais');
    await page.getByLabel('Nome').fill('Profissional Teste E2E');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText('Profissional cadastrada.')).toBeVisible();
    // jornada: só quarta, 13h às 17h
    for (let d = 0; d < 7; d++) {
      const box = page.locator(`input[name="on_${d}"]`);
      if (d === 3) await box.check();
      else await box.uncheck();
    }
    await page.locator('input[name="start_3"]').fill('13:00');
    await page.locator('input[name="end_3"]').fill('17:00');
    await page.getByRole('button', { name: 'Salvar jornada' }).click();
    await expect(page.getByText('Jornada salva.')).toBeVisible();
    // habilita um serviço
    await page.getByRole('checkbox', { name: 'Esmaltação em gel', exact: true }).check();
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Profissional atualizada.')).toBeVisible();

    const catalog = await (await request.get('/api/catalog')).json();
    const pro = catalog.professionals.find((p: { name: string }) => p.name === 'Profissional Teste E2E');
    const chain = [{ serviceId: SVC.gel, professionalId: pro.id }];
    const day = await firstOpenDay(request, chain, 3);
    expect(new Date(`${day}T12:00:00Z`).getUTCDay()).toBe(3);
    const slots = await slotsOn(request, chain, day);
    const fmt = (iso: string) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
    expect(fmt(slots[0])).toBe('13:00');
    expect(fmt(slots.at(-1)!)).toBe('16:00');

    // com duas profissionais, o site mostra a etapa de escolha
    await skipIntro(page);
    await page.goto('/#agendar');
    const widget = page.locator('[data-widget]');
    await widget.getByRole('checkbox', { name: /^Esmaltação em gel\s*1h/ }).check();
    await widget.getByRole('button', { name: 'Escolher horário' }).click();
    await expect(widget.getByRole('heading', { name: 'Com quem?' })).toBeVisible();
    await expect(widget.getByRole('button', { name: /Etapa 2: Profissional/ })).toBeVisible();
  });

  test('bloqueio de horário remove a disponibilidade', async ({ page, request }) => {
    const chain = [{ serviceId: SVC.gel, professionalId: CARINA }];
    const day = await firstOpenDay(request, chain, 40);
    const before = await slotsOn(request, chain, day);
    await adminLogin(page);
    await page.goto('/admin/bloqueios');
    await page.getByLabel('Data inicial').fill(day);
    await page.getByLabel('Das').fill('09:00');
    await page.getByLabel('Até').fill('12:00');
    await page.getByLabel('Motivo').fill('Curso');
    await page.getByRole('button', { name: 'Bloquear' }).click();
    await expect(page.getByText('Horário bloqueado.')).toBeVisible();
    const after = await slotsOn(request, chain, day);
    expect(after.length).toBeLessThan(before.length);
    const fmt = (iso: string) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
    expect(after.map(fmt)).not.toContain('10:00');
    expect(after.map(fmt)).toContain('12:00');
  });

  test('reserva manual, reagendamento e cancelamento pelo painel', async ({ page }) => {
    await adminLogin(page);
    await page.goto('/admin/reservas/nova');
    await page.getByLabel('Nome completo').fill('Cliente Manual Teste');
    await page.getByLabel('Celular').fill(testPhone());
    await page.getByRole('checkbox', { name: /^Banho de gel/ }).check();
    await page.getByLabel('Data').fill(addDays(45));
    await page.getByLabel('Hora de início').fill('21:00');
    await page.getByRole('button', { name: 'Criar reserva' }).click();
    // 21h está fora da jornada: recusa sem a opção de encaixe
    await page.waitForURL(/erro=/);
    await expect(flash(page)).toBeVisible();

    await page.getByLabel('Nome completo').fill('Cliente Manual Teste');
    await page.getByLabel('Celular').fill(testPhone());
    await page.getByRole('checkbox', { name: /^Banho de gel/ }).check();
    await page.getByLabel('Data').fill(addDays(45));
    await page.getByLabel('Hora de início').fill('21:00');
    await page.getByRole('checkbox', { name: /Permitir fora da jornada/ }).check();
    await page.getByRole('button', { name: 'Criar reserva' }).click();
    await expect(page.getByText(/Reserva [A-Z0-9]{6} criada/)).toBeVisible();

    // reagenda para um horário ocupado? usa 21:30 do mesmo dia (sobreposição consigo mesma é ignorada)
    await page.getByLabel('Novo horário').fill('19:00');
    await page.getByRole('checkbox', { name: /Permitir fora da jornada/ }).first().check();
    await page.getByRole('button', { name: 'Reagendar' }).click();
    await expect(page.getByText('Agendamento reagendado.')).toBeVisible();

    await page.getByLabel('Motivo do cancelamento (opcional)').fill('Teste');
    await page.getByRole('button', { name: 'Cancelar reserva' }).click();
    await expect(page.getByText('Agendamento cancelado.')).toBeVisible();
    await expect(page.getByText('Histórico')).toBeVisible();
    await expect(page.getByText('Reagendada')).toBeVisible();
  });

  test('migração: pré-visualiza, detecta conflito e só bloqueia horários', async ({ page, request }) => {
    const day = addDays(14);
    const [y, m, d] = day.split('-');
    await adminLogin(page);
    await page.goto('/admin/importar');
    const csv = `data;hora;servicos;nome;celular;email;observacoes
${d}/${m}/${y};10:00;Esmaltação em gel;Cliente Importada;(51) 98888-7777;;
${d}/${m}/${y};10:30;Spa dos Pés;Outra Cliente;(51) 98888-6666;;
${d}/${m}/${y};10:00;Serviço Inexistente;X;;;`;
    await page.getByLabel('Cole as linhas aqui').fill(csv);
    await page.getByRole('button', { name: 'Pré-visualizar' }).click();
    await expect(page.getByText(/3 linha\(s\)/)).toBeVisible();
    await expect(page.getByText('Serviço não encontrado')).toBeVisible();

    await page.getByLabel('Cole as linhas aqui').fill(csv.split('\n').slice(0, 2).join('\n'));
    await page.getByRole('button', { name: 'Só bloquear horários' }).click();
    await expect(page.getByText(/1 horário\(s\) bloqueado/)).toBeVisible();
    const chain = [{ serviceId: SVC.gel, professionalId: CARINA }];
    const fmt = (iso: string) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
    expect((await slotsOn(request, chain, day)).map(fmt)).not.toContain('10:00');
  });

  test('meus agendamentos com código de verificação', async ({ page, request }) => {
    const phone = testPhone();
    const chain = [{ serviceId: SVC.gelPe, professionalId: CARINA }];
    const day = await firstOpenDay(request, chain, 11);
    const [slot] = await slotsOn(request, chain, day);
    await request.post('/api/bookings', {
      data: { idempotencyKey: `otp-${Date.now()}-abcdef`, items: chain, startsAt: slot, consent: true, customer: { name: 'Cliente Código Teste', phone } },
    });
    await page.goto('/meus-agendamentos');
    await page.getByLabel('Celular usado no agendamento').fill(phone);
    await page.getByRole('button', { name: 'Enviar código' }).click();
    await expect(page.getByText(/Se este celular tiver agendamentos/)).toBeVisible();
    const otp = readOtp();
    expect(otp.phone).toBe(`55${phone.replace(/\D/g, '')}`);
    await page.getByLabel('Código de 6 números').fill(otp.code === '000000' ? '111111' : '000000');
    await page.getByRole('button', { name: 'Ver agendamentos' }).click();
    await expect(page.locator('main [role="alert"]')).toContainText('Código incorreto');
    await page.getByLabel('Código de 6 números').fill(otp.code);
    await page.getByRole('button', { name: 'Ver agendamentos' }).click();
    await expect(page.getByText('Esmaltação em gel Pé')).toBeVisible();
    // código já usado não serve de novo
    const reuse = await request.post('/api/my/verify', { data: { phone, code: otp.code } });
    expect(reuse.status()).toBe(401);
  });
});

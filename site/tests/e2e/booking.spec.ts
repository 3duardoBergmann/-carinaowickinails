import { expect, test } from '@playwright/test';
import { CARINA, SVC, firstOpenDay, pickCarinaIfAsked, pickDay, skipIntro, slotsOn, testPhone } from './helpers';

test.describe('agendamento pelo site', () => {
  test('abertura animada roda a cada carregamento e o recarregar volta ao início', async ({ page }) => {
    await page.goto('/');
    const overlay = page.locator('[data-intro-overlay]');
    await expect(overlay).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'done', { timeout: 15_000 });
    await expect(overlay).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('borboleta');

    // rola até uma seção (com #hash na URL) e recarrega
    await page.getByRole('link', { name: 'Serviços', exact: true }).first().click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'play');
    await expect(overlay).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(new URL(page.url()).hash).toBe('');
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'done', { timeout: 15_000 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('fluxo completo com dois serviços, link de gestão, reagendamento e cancelamento', async ({ page, request }) => {
    await skipIntro(page);
    const chain = [
      { serviceId: SVC.gel, professionalId: CARINA },
      { serviceId: SVC.spa, professionalId: CARINA },
    ];
    const day = await firstOpenDay(request, chain, 4);
    expect(day).toBeTruthy();

    await page.goto('/');
    // escolhe na lista de serviços da página
    await page.getByRole('button', { name: 'Adicionar Esmaltação em gel', exact: true }).click();
    await page.getByRole('button', { name: 'Adicionar Spa dos Pés' }).click();
    await page.getByRole('button', { name: 'Adicionar Banho de gel', exact: true }).click();
    await page.getByRole('button', { name: 'Remover Banho de gel' }).click(); // remover também funciona
    await expect(page.getByText('2 serviços · 2h · R$ 150,00')).toBeVisible();

    const widget = page.locator('[data-widget]');
    await page.locator('#agendar').scrollIntoViewIfNeeded();
    await widget.getByRole('button', { name: 'Escolher horário' }).click();
    await page.waitForTimeout(400);
    await pickCarinaIfAsked(page);

    await pickDay(widget, day);
    const first = (await slotsOn(request, chain, day))[0];
    const hhmm = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(first));
    await widget.getByRole('button', { name: hhmm, exact: true }).click();
    await widget.getByRole('button', { name: 'Revisar' }).click();

    await expect(widget.getByText('Confira antes de confirmar')).toBeVisible();
    await expect(widget.getByText('R$ 150,00').first()).toBeVisible();
    await widget.getByRole('button', { name: 'Continuar para seus dados' }).click();

    // validação
    await widget.getByRole('button', { name: 'Confirmar agendamento' }).click();
    await expect(widget.getByText('Informe nome e sobrenome.')).toBeVisible();

    await widget.getByLabel('Nome completo').fill('Cliente Teste Automatizado');
    await widget.getByLabel('Celular (WhatsApp)').fill(testPhone());
    await expect(widget.getByLabel('Celular (WhatsApp)')).toHaveValue(/^\(51\) 9\d{4}-\d{4}$/);
    await widget.getByRole('checkbox').check();
    await widget.getByRole('button', { name: 'Confirmar agendamento' }).click();

    await expect(widget.getByRole('heading', { name: 'Agendamento confirmado' })).toBeVisible();
    await expect(widget.getByText(/Código [A-Z0-9]{6}/)).toBeVisible();

    // o horário saiu da disponibilidade
    expect(await slotsOn(request, chain, day)).not.toContain(first);

    // link da reserva
    const manageHref = await widget.getByRole('link', { name: 'da sua reserva' }).getAttribute('href');
    expect(manageHref).toMatch(/^\/reserva\//);
    await page.goto(manageHref!);
    await expect(page.getByText('Confirmado')).toBeVisible();

    // reagenda para outro dia livre
    await page.getByRole('button', { name: 'Reagendar' }).click();
    const otherDay = await firstOpenDay(request, chain, 8);
    await pickDay(page.locator('article'), otherDay);
    await page.locator('[aria-pressed]').first().click();
    await page.getByRole('button', { name: 'Confirmar novo horário' }).click();
    await expect(page.getByText('Novo horário confirmado.')).toBeVisible();
    // o horário antigo voltou a ficar livre
    expect(await slotsOn(request, chain, day)).toContain(first);

    // cancela
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Confirmar cancelamento' }).click();
    await expect(page.getByText('Agendamento cancelado.')).toBeVisible();
    await expect(page.getByText('Cancelado', { exact: true })).toBeVisible();
  });

  test('envios simultâneos no mesmo horário: apenas uma reserva é aceita', async ({ request }) => {
    const chain = [{ serviceId: SVC.alongamento, professionalId: CARINA }];
    const day = await firstOpenDay(request, chain, 5);
    const [slot] = await slotsOn(request, chain, day);
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        request.post('/api/bookings', {
          headers: { origin: 'http://localhost:3100' },
          data: {
            idempotencyKey: `concorrencia-${Date.now()}-${i}`,
            items: chain,
            startsAt: slot,
            customer: { name: `Concorrente Teste ${i}`, phone: testPhone(), email: '' },
            notes: '',
            consent: true,
          },
        }),
      ),
    );
    const statuses = results.map((r) => r.status());
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(5);
    const conflict = await results.find((r) => r.status() === 409)!.json();
    expect(conflict.error).toBe('SLOT_UNAVAILABLE');
  });

  test('reenvio do mesmo pedido não duplica a reserva', async ({ request }) => {
    const chain = [{ serviceId: SVC.gel, professionalId: CARINA }];
    const day = await firstOpenDay(request, chain, 6);
    const [slot] = await slotsOn(request, chain, day);
    const body = {
      idempotencyKey: `repetido-${Date.now()}-abcdef`,
      items: chain,
      startsAt: slot,
      customer: { name: 'Cliente Repetida Teste', phone: testPhone(), email: '' },
      notes: '',
      consent: true,
    };
    const a = await (await request.post('/api/bookings', { data: body })).json();
    const b = await (await request.post('/api/bookings', { data: body })).json();
    expect(b.booking.id).toBe(a.booking.id);
    expect(b.duplicate).toBe(true);
    expect(b.manageToken).toBeNull();
  });

  test('servidor recusa dados inválidos e valores vindos do navegador não são usados', async ({ request }) => {
    const chain = [{ serviceId: SVC.gel, professionalId: CARINA }];
    const day = await firstOpenDay(request, chain, 7);
    const [slot] = await slotsOn(request, chain, day);
    const bad = await request.post('/api/bookings', {
      data: { idempotencyKey: `x-${Date.now()}-invalid`, items: chain, startsAt: slot, customer: { name: 'A', phone: '123' }, consent: true },
    });
    expect(bad.status()).toBe(422);
    const ok = await request.post('/api/bookings', {
      data: {
        idempotencyKey: `preco-${Date.now()}-abcdef`, items: chain, startsAt: slot, consent: true,
        customer: { name: 'Cliente Preço Teste', phone: testPhone() }, totalCents: 1, priceCents: 1,
      },
    });
    expect(ok.status()).toBe(200);
    expect((await ok.json()).booking.totalCents).toBe(9000);
    const past = await request.post('/api/bookings', {
      data: {
        idempotencyKey: `passado-${Date.now()}-abcdef`, items: chain, startsAt: '2020-01-07T12:00:00.000Z', consent: true,
        customer: { name: 'Cliente Passado Teste', phone: testPhone() },
      },
    });
    expect((await past.json()).error).toBe('TOO_SOON');
  });
});

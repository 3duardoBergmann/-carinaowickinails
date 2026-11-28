import { expect, test } from '@playwright/test';
import { CARINA, SVC, adminLogin, firstOpenDay, pickCarinaIfAsked, pickDay, skipIntro, slotsOn, testPhone } from './helpers';

const sizes = [
  { name: 'mobile-pequeno', width: 360, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'mobile-grande', width: 430, height: 932 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'full-hd', width: 1920, height: 1080 },
  { name: '2k', width: 2560, height: 1440 },
  { name: '4k', width: 3840, height: 2160 },
];

async function noHorizontalOverflow(page: import('@playwright/test').Page) {
  const r = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    offenders: [...document.querySelectorAll('body *')]
      .filter((e) => {
        const b = e.getBoundingClientRect();
        const style = getComputedStyle(e);
        if (style.position === 'fixed') return false;
        // faixas com rolagem lateral própria (galeria no celular) não contam
        if (e.closest('[class*="track"]') && innerWidth < 1024) return false;
        return b.right > innerWidth + 1 && b.width > 0;
      })
      .slice(0, 5)
      .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`),
  }));
  expect(r.sw, `overflow: ${r.offenders.join(', ')}`).toBeLessThanOrEqual(r.cw);
}

for (const s of sizes) {
  test(`landing sem overflow em ${s.name} (${s.width}×${s.height})`, async ({ page }) => {
    await page.setViewportSize({ width: s.width, height: s.height });
    await skipIntro(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(1500);
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `test-results/telas/${s.name}-hero.png` });
    for (const id of ['servicos', 'agendar', 'visita']) {
      await page.evaluate((i) => document.getElementById(i)!.scrollIntoView(), id);
      await page.waitForTimeout(600);
      await noHorizontalOverflow(page);
      await page.screenshot({ path: `test-results/telas/${s.name}-${id}.png` });
    }
    // container proporcional em telas grandes
    if (s.width >= 1920) {
      const w = await page.locator('#servicos .container').first().evaluate((e) => e.getBoundingClientRect().width);
      expect(w / s.width).toBeLessThan(0.75);
    }
  });
}

test('menu mobile e fluxo completo no celular (390×844)', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await skipIntro(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  const sheet = page.getByRole('dialog', { name: 'Menu' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('link', { name: 'Agendar' }).click();
  await expect(sheet).toBeHidden();

  const chain = [{ serviceId: SVC.spa, professionalId: CARINA }];
  const day = await firstOpenDay(request, chain, 13);
  const [slot] = await slotsOn(request, chain, day);
  const widget = page.locator('[data-widget]');
  await widget.getByRole('checkbox', { name: /^Spa dos Pés/ }).check();
  await widget.getByRole('button', { name: 'Escolher horário' }).click();
  await page.waitForTimeout(400);
  await pickCarinaIfAsked(page);
  await pickDay(widget, day);
  const hhmm = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(slot));
  await widget.getByRole('button', { name: hhmm, exact: true }).click();
  await widget.getByRole('button', { name: 'Revisar' }).click();
  await widget.getByRole('button', { name: 'Continuar para seus dados' }).click();
  await widget.getByLabel('Nome completo').fill('Cliente Celular Teste');
  await widget.getByLabel('Celular (WhatsApp)').fill(testPhone());
  await widget.getByRole('checkbox').check();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: 'test-results/telas/mobile-dados.png', fullPage: false });
  await widget.getByRole('button', { name: 'Confirmar agendamento' }).click();
  await expect(widget.getByRole('heading', { name: 'Agendamento confirmado' })).toBeVisible();
  await page.screenshot({ path: 'test-results/telas/mobile-confirmado.png' });
});

for (const s of [sizes[1], sizes[3], sizes[4]]) {
  test(`painel sem overflow em ${s.name}`, async ({ page }) => {
    await page.setViewportSize({ width: s.width, height: s.height });
    await adminLogin(page);
    for (const p of ['/admin', '/admin/agenda', '/admin/reservas', '/admin/servicos', '/admin/configuracoes']) {
      await page.goto(p);
      await noHorizontalOverflow(page);
      await page.screenshot({ path: `test-results/telas/admin-${s.name}${p.replace(/\//g, '-')}.png` });
    }
  });
}

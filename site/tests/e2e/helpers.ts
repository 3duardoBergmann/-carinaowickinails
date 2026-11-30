import fs from 'node:fs';
import path from 'node:path';
import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

export const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? 'e2e-admin@carinaowicki.test',
  password: process.env.E2E_ADMIN_PASSWORD ?? 'E2e-senha-de-teste-123',
};

export const CARINA = '7c0d1a52-3f7e-4a43-9a51-0c5d8f1a0001';
export const SVC = {
  alongamento: '5e1f0a11-0000-4000-8000-000000000001',
  gel: '5e1f0a11-0000-4000-8000-000000000005',
  gelPe: '5e1f0a11-0000-4000-8000-000000000006',
  spa: '5e1f0a11-0000-4000-8000-000000000011',
};

/** Desliga a abertura animada (só para os testes automatizados). */
export async function skipIntro(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem('co-intro-off', '1'));
}

let phoneSeq = Math.floor(Math.random() * 9000);
/** Celular fictício e válido, diferente a cada chamada. */
export function testPhone() {
  phoneSeq += 1;
  return `51 9${String(80000000 + phoneSeq).slice(0, 8)}`;
}

export function addDays(n: number) {
  const d = new Date(Date.now() + n * 86_400_000);
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

/** Primeiro dia (a partir de `minDays` adiante) com horários livres para a sequência. */
export async function firstOpenDay(request: APIRequestContext, items: { serviceId: string; professionalId: string }[], minDays = 3) {
  const r = await request.post('/api/availability', { data: { items, from: addDays(minDays), to: addDays(minDays + 30) } });
  const { days } = (await r.json()) as { days: string[] };
  return days[0];
}

export async function slotsOn(request: APIRequestContext, items: { serviceId: string; professionalId: string }[], date: string) {
  const r = await request.post('/api/availability', { data: { items, date } });
  return ((await r.json()) as { slots: string[] }).slots;
}

export function readOtp(): { phone: string; code: string } {
  const cur = JSON.parse(fs.readFileSync(path.resolve('.data', 'e2e-current.json'), 'utf8'));
  return JSON.parse(fs.readFileSync(cur.otpFile, 'utf8'));
}

/** Navega o calendário até o mês do dia e clica nele. */
export async function pickDay(scope: Locator, iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d, 12));
  const month = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc);
  const title = month.charAt(0).toUpperCase() + month.slice(1);
  const label = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(utc);
  // o calendário pode pular sozinho para o primeiro mês com horário: espera assentar
  // e anda para frente ou para trás conforme o mês exibido
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const target = y * 12 + (m - 1);
  const calendar = scope.locator('[aria-busy]').filter({ has: scope.page().getByRole('grid') }).first();
  for (let i = 0; i < 8; i++) {
    await expect(calendar).toHaveAttribute('aria-busy', 'false');
    await scope.page().waitForTimeout(250);
    const shown = (await calendar.locator('p[aria-live]').innerText()).trim().toLowerCase();
    const [mn, , yr] = shown.split(' ');
    const current = Number(yr) * 12 + MONTHS.indexOf(mn);
    if (current === target) break;
    await scope.getByRole('button', { name: current < target ? 'Próximo mês' : 'Mês anterior' }).click();
  }
  await expect(scope.getByText(title, { exact: true })).toBeVisible();
  const cell = scope.getByRole('gridcell', { name: label, exact: true });
  await expect(cell).toBeEnabled();
  await cell.click();
}

/** Se a etapa "Com quem?" aparecer, escolhe a Carina em todos os serviços. */
export async function pickCarinaIfAsked(page: Page) {
  const widget = page.locator('[data-widget]');
  if (await widget.getByRole('heading', { name: 'Com quem?' }).isVisible().catch(() => false)) {
    for (const r of await widget.getByRole('radio', { name: /Carina Owicki/ }).all()) await r.check();
    await widget.getByRole('button', { name: 'Continuar' }).click();
  }
}

export const flash = (page: Page) => page.locator('main [role="alert"], main [role="status"]').first();

export async function adminLogin(page: Page) {
  await page.goto('/admin/login');
  await page.getByLabel('E-mail').fill(ADMIN.email);
  await page.getByLabel('Senha').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL('**/admin');
}

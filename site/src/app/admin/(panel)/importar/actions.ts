'use server';

import { revalidatePath } from 'next/cache';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/admin';
import { createBooking } from '@/lib/booking/engine';
import { BookingError, fromDbError } from '@/lib/booking/errors';
import { normalizePhone } from '@/lib/phone';
import { localToISO } from '@/lib/format';

export type ImportRow = {
  line: number;
  raw: string;
  date?: string;
  time?: string;
  services?: string;
  name?: string;
  status: 'ok' | 'conflict' | 'error' | 'imported' | 'blocked';
  message: string;
};

export type ImportState = { rows: ImportRow[]; mode: 'preview' | 'import' | 'block' | null; summary: string };

function parseDate(v: string): string | null {
  const t = v.trim();
  let m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? t : null;
}

/**
 * Migração do sistema anterior. Formato (uma reserva por linha, separador ; ):
 *   data;hora;servicos;nome;celular;email;observacoes
 *   05/12/2026;14:00;Esmaltação em gel + Spa dos Pés;Nome da Cliente;(51) 99999-9999;;
 * Modos: pré-visualizar (só valida), importar (cria reservas) ou só bloquear horários (sem dados pessoais).
 */
export async function importAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const admin = await requireAdmin();
  const mode = (String(form.get('mode')) as ImportState['mode']) ?? 'preview';
  let text = String(form.get('csv') ?? '');
  const file = form.get('file');
  if (file && typeof file === 'object' && 'text' in file && (file as File).size > 0) {
    if ((file as File).size > 512_000) return { rows: [], mode, summary: 'Arquivo muito grande (máx. 500 KB).' };
    text = await (file as File).text();
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const db = await getDb();
  const services = await db.query<{ id: string; name: string; duration_min: number }>(`select id, name, duration_min from services`);
  const pros = await db.query<{ id: string; name: string; active: boolean }>(`select id, name, active from professionals order by sort, name`);
  const proServices = await db.query<{ professional_id: string; service_id: string }>(`select * from professional_services`);
  const byName = new Map(services.map((s) => [s.name.toLowerCase(), s]));

  const rows: ImportRow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw || raw.startsWith('#') || /^data\s*;/i.test(raw)) continue;
    const [d, t, svcs, name, phoneRaw, email, notes, proName] = raw.split(';').map((x) => (x ?? '').trim());
    const row: ImportRow = { line: i + 1, raw, date: d, time: t, services: svcs, name, status: 'ok', message: '' };
    rows.push(row);
    try {
      const date = parseDate(d ?? '');
      if (!date) throw new BookingError('VALIDATION', 'Data inválida (use dd/mm/aaaa).');
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t ?? '')) throw new BookingError('VALIDATION', 'Hora inválida (use hh:mm).');
      const names = (svcs ?? '').split('+').map((x) => x.trim().toLowerCase()).filter(Boolean);
      if (!names.length) throw new BookingError('VALIDATION', 'Informe ao menos um serviço.');
      const items = names.map((n) => {
        const svc = byName.get(n);
        if (!svc) throw new BookingError('VALIDATION', `Serviço não encontrado: "${n}". Use o nome exato do catálogo.`);
        const pro = proName
          ? pros.find((p) => p.name.toLowerCase() === proName.toLowerCase())
          : pros.find((p) => proServices.some((ps) => ps.professional_id === p.id && ps.service_id === svc.id)) ?? pros[0];
        if (!pro) throw new BookingError('VALIDATION', 'Profissional não encontrada.');
        return { serviceId: svc.id, professionalId: pro.id };
      });
      const startsAt = localToISO(date, t!);

      if (mode === 'block') {
        const plan = await planChainLoose(items, startsAt, services);
        for (const p of plan) {
          await db.query(
            `insert into time_blocks (professional_id, starts_at, ends_at, reason, created_by) values ($1, $2, $3, 'Reserva do sistema anterior', $4)`,
            [p.professionalId, p.startsAt, p.endsAt, `admin:${admin.email}`],
          );
        }
        row.status = 'blocked';
        row.message = 'Horário bloqueado (sem dados pessoais).';
        continue;
      }

      // checa conflito com a agenda atual
      const plan = await planChainLoose(items, startsAt, services);
      for (const p of plan) {
        const [{ free }] = await db.query<{ free: boolean }>(
          `select is_slot_free($1::uuid, $2::timestamptz, $3::timestamptz, $3::timestamptz, false, null) as free`,
          [p.professionalId, p.startsAt, p.endsAt],
        );
        if (!free) {
          row.status = 'conflict';
          row.message = 'Conflita com uma reserva ou bloqueio já cadastrado.';
        }
      }
      if (row.status === 'conflict') continue;

      if (mode === 'import') {
        const phone = normalizePhone(phoneRaw ?? '');
        if (!phone) throw new BookingError('INVALID_PHONE');
        if (!name || name.length < 2) throw new BookingError('INVALID_NAME');
        const explicit = plan.map((p) => ({ serviceId: p.serviceId, professionalId: p.professionalId, startsAt: p.startsAt }));
        const r = await createBooking(db, {
          items, startsAt, explicitItems: explicit, customer: { name, phone, email: email || null }, notes: notes ?? '',
          admin: true, skipHours: true, source: 'import', actor: `admin:${admin.email} (importação)`,
        });
        row.status = 'imported';
        row.message = `Reserva ${r.code} criada.`;
      } else {
        const phoneOk = !!normalizePhone(phoneRaw ?? '');
        row.message = phoneOk ? 'Pronta para importar.' : 'Sem celular válido: só poderá ser bloqueada.';
      }
    } catch (e) {
      row.status = 'error';
      row.message = e instanceof BookingError ? e.message : fromDbError(e).message;
    }
  }
  if (mode !== 'preview') {
    revalidatePath('/admin', 'layout');
    revalidatePath('/');
  }
  const count = (st: ImportRow['status']) => rows.filter((r) => r.status === st).length;
  const summary =
    mode === 'preview'
      ? `${rows.length} linha(s): ${count('ok')} prontas, ${count('conflict')} com conflito, ${count('error')} com erro.`
      : mode === 'import'
        ? `${count('imported')} reserva(s) importada(s), ${count('conflict')} conflito(s), ${count('error')} erro(s).`
        : `${count('blocked')} horário(s) bloqueado(s), ${count('error')} erro(s).`;
  return { rows, mode, summary };
}

/** Sequência de serviços sem exigir que estejam ativos (dados antigos). */
async function planChainLoose(
  items: { serviceId: string; professionalId: string }[],
  startsAt: string,
  services: { id: string; duration_min: number }[],
) {
  let t = new Date(startsAt).getTime();
  return items.map((i) => {
    const d = services.find((s) => s.id === i.serviceId)!.duration_min;
    const out = { ...i, startsAt: new Date(t).toISOString(), endsAt: new Date(t + d * 60_000).toISOString() };
    t += d * 60_000;
    return out;
  });
}


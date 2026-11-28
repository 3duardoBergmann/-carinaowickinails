import 'server-only';
import { getDb } from '@/lib/db';
import { localToISO, addDaysISO } from '@/lib/format';

export type AgendaItem = {
  item_id: string;
  booking_id: string;
  code: string;
  status: string;
  contact_name: string;
  service_name: string;
  professional_id: string;
  professional_name: string;
  starts_at: Date;
  ends_at: Date;
  source: string;
};

export type Block = {
  id: string;
  professional_id: string | null;
  professional_name: string | null;
  starts_at: Date;
  ends_at: Date;
  reason: string;
};

export async function agendaItems(fromDate: string, toDateExclusive: string, proId?: string) {
  const db = await getDb();
  return db.query<AgendaItem>(
    `select i.id as item_id, b.id as booking_id, b.code, b.status, b.contact_name, i.service_name,
            i.professional_id, p.name as professional_name, i.starts_at, i.ends_at, b.source
       from booking_items i
       join bookings b on b.id = i.booking_id
       join professionals p on p.id = i.professional_id
      where i.starts_at >= $1::timestamptz and i.starts_at < $2::timestamptz
        and b.status <> 'cancelled'
        and ($3::uuid is null or i.professional_id = $3::uuid)
      order by i.starts_at`,
    [localToISO(fromDate, '00:00'), localToISO(toDateExclusive, '00:00'), proId ?? null],
  );
}

export async function blocksBetween(fromDate: string, toDateExclusive: string, proId?: string) {
  const db = await getDb();
  return db.query<Block>(
    `select t.id, t.professional_id, p.name as professional_name, t.starts_at, t.ends_at, t.reason
       from time_blocks t left join professionals p on p.id = t.professional_id
      where t.ends_at > $1::timestamptz and t.starts_at < $2::timestamptz
        and ($3::uuid is null or t.professional_id is null or t.professional_id = $3::uuid)
      order by t.starts_at`,
    [localToISO(fromDate, '00:00'), localToISO(toDateExclusive, '00:00'), proId ?? null],
  );
}

/** Janelas de atendimento por dia (jornada/exceções), para sombrear horários fechados. */
export async function windowsFor(proId: string, dates: string[]) {
  const db = await getDb();
  const out: Record<string, { win_start: Date; win_end: Date }[]> = {};
  for (const d of dates) {
    out[d] = await db.query<{ win_start: Date; win_end: Date }>(`select * from pro_day_windows($1::uuid, $2::date)`, [proId, d]);
  }
  return out;
}

export async function professionalsList(includeInactive = true) {
  const db = await getDb();
  return db.query<{ id: string; name: string; active: boolean; bio: string; sort: number; photo_url: string | null }>(
    `select id, name, active, bio, sort, photo_url from professionals where $1 or active order by sort, name`,
    [includeInactive],
  );
}

export async function dashboardStats(today: string) {
  const db = await getDb();
  const tomorrow = addDaysISO(today, 1);
  const in7 = addDaysISO(today, 7);
  const [row] = await db.query<{
    today_count: number; week_count: number; upcoming_total: number; customers: number; created_7d: number; cancelled_30d: number;
  }>(
    `select
       (select count(distinct b.id)::int from bookings b join booking_items i on i.booking_id = b.id
         where b.status = 'confirmed' and i.starts_at >= $1 and i.starts_at < $2) as today_count,
       (select count(distinct b.id)::int from bookings b join booking_items i on i.booking_id = b.id
         where b.status = 'confirmed' and i.starts_at >= $1 and i.starts_at < $3) as week_count,
       (select count(distinct b.id)::int from bookings b join booking_items i on i.booking_id = b.id
         where b.status = 'confirmed' and i.starts_at >= now()) as upcoming_total,
       (select count(*)::int from customers) as customers,
       (select count(*)::int from bookings where created_at >= now() - interval '7 days') as created_7d,
       (select count(*)::int from bookings where status = 'cancelled' and cancelled_at >= now() - interval '30 days') as cancelled_30d`,
    [localToISO(today, '00:00'), localToISO(tomorrow, '00:00'), localToISO(in7, '00:00')],
  );
  const topServices = await db.query<{ service_name: string; n: number }>(
    `select i.service_name, count(*)::int as n from booking_items i join bookings b on b.id = i.booking_id
      where b.status <> 'cancelled' and i.starts_at >= now() - interval '30 days' and i.starts_at < now() + interval '30 days'
      group by 1 order by 2 desc limit 5`,
  );
  return { ...row, topServices };
}

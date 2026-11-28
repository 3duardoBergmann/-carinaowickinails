export const TZ = 'America/Sao_Paulo';

export function money(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function duration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, ...o });
const timeF = fmt({ hour: '2-digit', minute: '2-digit' });
const dateLongF = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const dateShortF = fmt({ weekday: 'short', day: '2-digit', month: '2-digit' });
const dateNumF = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' });
const isoDateF = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const isoTimeF = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export const fmtTime = (d: Date | string) => timeF.format(new Date(d));
export const fmtDateLong = (d: Date | string) => dateLongF.format(new Date(d));
export const fmtDateShort = (d: Date | string) => dateShortF.format(new Date(d)).replace(/\./g, '');
export const fmtDate = (d: Date | string) => dateNumF.format(new Date(d));
/** Data local do estúdio em YYYY-MM-DD */
export const localISODate = (d: Date | string = new Date()) => isoDateF.format(new Date(d));
/** Hora local do estúdio em HH:MM */
export const localTime = (d: Date | string) => isoTimeF.format(new Date(d));

/** "2026-12-01" -> Date às 12:00 UTC (seguro para exibir o dia sem deslocamento) */
export const dateFromISO = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** Data + hora locais do estúdio (UTC−3, sem horário de verão desde 2019) -> ISO UTC */
export function localToISO(date: string, time: string): string {
  return new Date(`${date}T${time}:00-03:00`).toISOString();
}

export function addDaysISO(iso: string, days: number): string {
  const d = dateFromISO(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

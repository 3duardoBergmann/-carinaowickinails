export type CatalogService = {
  id: string;
  name: string;
  description: string;
  category: string;
  priceCents: number;
  durationMin: number;
  professionalIds: string[];
};

export type CatalogProfessional = { id: string; name: string; photoUrl: string | null; bio: string };

export type PublicSettings = {
  booking_enabled: boolean;
  slot_interval_min: number;
  min_notice_min: number;
  booking_window_days: number;
  cancel_notice_hours: number;
  allow_client_cancel: boolean;
  allow_client_reschedule: boolean;
  cancellation_policy: string;
  timezone: string;
};

export type PublicBooking = {
  id: string;
  code: string;
  status: 'confirmed' | 'cancelled' | 'completed' | 'no_show';
  name: string;
  startsAt: string;
  endsAt: string;
  totalCents: number;
  items: {
    serviceId: string;
    professionalId: string;
    service: string;
    professional: string;
    startsAt: string;
    endsAt: string;
    priceCents: number;
    durationMin: number;
  }[];
  can: { cancel: boolean; reschedule: boolean };
  policy: string;
  noticeHours: number;
};

export async function api<T>(url: string, body?: unknown, method?: string): Promise<T> {
  const res = await fetch(url, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message ?? 'Não foi possível concluir. Tente de novo.') as Error & {
      code?: string;
      fields?: Record<string, string>;
      status?: number;
    };
    err.code = data.error;
    err.fields = data.fields;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const statusLabel: Record<PublicBooking['status'], string> = {
  confirmed: 'Confirmado',
  cancelled: 'Cancelado',
  completed: 'Concluído',
  no_show: 'Não compareceu',
};

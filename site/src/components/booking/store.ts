'use client';

import { useSyncExternalStore } from 'react';

/**
 * Estado do fluxo de agendamento, compartilhado entre a lista de serviços da
 * página e o agendador. Persistido na sessão para não perder escolhas.
 */
export type Step = 'services' | 'professional' | 'datetime' | 'review' | 'details' | 'done';

export type Selection = { serviceId: string; professionalId: string | null };

export type BookingState = {
  selected: Selection[];
  date: string | null;
  startsAt: string | null;
  customer: { name: string; phone: string; email: string; notes: string };
  consent: boolean;
  step: Step;
  idempotencyKey: string;
  result: { code: string; manageToken: string | null; booking: unknown } | null;
};

const KEY = 'co-booking-v1';

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

const initial = (): BookingState => ({
  selected: [],
  date: null,
  startsAt: null,
  customer: { name: '', phone: '', email: '', notes: '' },
  consent: false,
  step: 'services',
  idempotencyKey: '',
  result: null,
});

let state: BookingState = initial();
let hydrated = false;
const listeners = new Set<() => void>();

function hydrate() {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as BookingState;
      state = { ...initial(), ...saved };
    }
  } catch {
    /* sessão indisponível */
  }
  if (!state.idempotencyKey) state = { ...state, idempotencyKey: newKey() };
}

function emit() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignora */
  }
  listeners.forEach((l) => l());
}

export const bookingStore = {
  get: () => {
    hydrate();
    return state;
  },
  set(patch: Partial<BookingState> | ((s: BookingState) => Partial<BookingState>)) {
    hydrate();
    const p = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...p };
    emit();
  },
  /** qualquer mudança de serviço/horário gera uma nova chave de idempotência */
  touchSelection(patch: Partial<BookingState>) {
    bookingStore.set({ ...patch, idempotencyKey: newKey() });
  },
  toggleService(serviceId: string, defaultProfessional: string | null) {
    if (bookingStore.get().step === 'done') bookingStore.reset();
    const s = bookingStore.get();
    const exists = s.selected.some((x) => x.serviceId === serviceId);
    bookingStore.touchSelection({
      selected: exists
        ? s.selected.filter((x) => x.serviceId !== serviceId)
        : [...s.selected, { serviceId, professionalId: defaultProfessional }],
      startsAt: null,
    });
  },
  reset(keepCustomer = true) {
    const c = state.customer;
    state = { ...initial(), idempotencyKey: newKey(), customer: keepCustomer ? c : initial().customer };
    emit();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

const serverSnapshot = initial();

export function useBooking(): BookingState {
  return useSyncExternalStore(bookingStore.subscribe, bookingStore.get, () => serverSnapshot);
}

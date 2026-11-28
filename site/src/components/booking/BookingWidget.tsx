'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { bookingStore, useBooking, type Step } from './store';
import { Calendar, monthBounds } from './Calendar';
import { api, type CatalogProfessional, type CatalogService, type PublicBooking, type PublicSettings } from './types';
import { addDaysISO, capitalize, duration, fmtDateLong, fmtTime, localISODate, money } from '@/lib/format';
import { maskPhoneInput, normalizePhone } from '@/lib/phone';
import { business } from '@/content/business';
import { Butterfly } from '@/components/brand/Logo';
import styles from './Booking.module.css';

type Props = { services: CatalogService[]; professionals: CatalogProfessional[]; settings: PublicSettings };

const STEP_LABEL: Record<Exclude<Step, 'done'>, string> = {
  services: 'Serviços',
  professional: 'Profissional',
  datetime: 'Data e horário',
  review: 'Revisão',
  details: 'Seus dados',
};

const ease = [0.22, 1, 0.36, 1] as const;

export function BookingWidget({ services, professionals, settings }: Props) {
  const b = useBooking();
  const [dir, setDir] = useState(1);
  const topRef = useRef<HTMLDivElement>(null);

  const byId = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const proById = useMemo(() => new Map(professionals.map((p) => [p.id, p])), [professionals]);
  const eligible = useCallback(
    (serviceId: string) => professionals.filter((p) => byId.get(serviceId)?.professionalIds.includes(p.id)),
    [professionals, byId],
  );

  // remove escolhas que deixaram de existir no catálogo
  useEffect(() => {
    const valid = b.selected.filter((s) => byId.has(s.serviceId));
    if (valid.length !== b.selected.length) bookingStore.touchSelection({ selected: valid, startsAt: null });
  }, [b.selected, byId]);

  const chosen = b.selected.map((s) => ({ sel: s, svc: byId.get(s.serviceId)! })).filter((x) => x.svc);
  const needsProStep = chosen.some(({ svc }) => eligible(svc.id).length > 1);
  const steps: Step[] = needsProStep
    ? ['services', 'professional', 'datetime', 'review', 'details']
    : ['services', 'datetime', 'review', 'details'];

  const allProsChosen = chosen.every(({ sel }) => !!sel.professionalId);
  const totalCents = chosen.reduce((a, x) => a + x.svc.priceCents, 0);
  const totalMin = chosen.reduce((a, x) => a + x.svc.durationMin, 0);
  const chain = chosen.map(({ sel }) => ({ serviceId: sel.serviceId, professionalId: sel.professionalId! }));

  const go = (step: Step) => {
    const cur = steps.indexOf(b.step);
    setDir(steps.indexOf(step) >= cur ? 1 : -1);
    bookingStore.set({ step });
    requestAnimationFrame(() => {
      const top = topRef.current?.getBoundingClientRect().top ?? 0;
      if (top < 0 || top > window.innerHeight * 0.5) {
        if (window.__lenis) window.__lenis.scrollTo(topRef.current!, { offset: -24, duration: 0.8 });
        else topRef.current?.scrollIntoView({ block: 'start' });
      }
    });
  };

  // se o passo salvo não faz sentido (ex.: sem serviços), volta ao início
  useEffect(() => {
    if (b.step !== 'services' && b.step !== 'done' && chosen.length === 0) bookingStore.set({ step: 'services' });
    if (b.step === 'professional' && !needsProStep && chosen.length) bookingStore.set({ step: 'datetime' });
    if ((b.step === 'review' || b.step === 'details') && !b.startsAt) bookingStore.set({ step: chosen.length ? 'datetime' : 'services' });
  }, [b.step, chosen.length, needsProStep, b.startsAt]);

  const next = () => {
    const i = steps.indexOf(b.step);
    if (i >= 0 && i < steps.length - 1) go(steps[i + 1]);
  };
  const back = () => {
    const i = steps.indexOf(b.step);
    if (i > 0) go(steps[i - 1]);
  };

  if (!settings.booking_enabled) {
    return (
      <div className={styles.closed}>
        <Butterfly className={styles.closedIcon} />
        <h3>A agenda online abre em breve</h3>
        <p>
          Enquanto isso, os horários são marcados direto com a Carina pelo WhatsApp {business.whatsapp.display}.
        </p>
        <a className="btn btn-rose" href={business.whatsapp.url} target="_blank" rel="noreferrer">
          Chamar no WhatsApp
        </a>
      </div>
    );
  }

  const stepIndex = steps.indexOf(b.step);

  return (
    <div ref={topRef} className={styles.widget} data-widget>
      {b.step !== 'done' && (
        <ol className={styles.stepper} aria-label="Etapas do agendamento">
          {steps.map((s, i) => (
            <li key={s} data-state={i < stepIndex ? 'done' : i === stepIndex ? 'current' : 'todo'} aria-current={i === stepIndex ? 'step' : undefined}>
              <button type="button" disabled={i >= stepIndex} onClick={() => go(s)} aria-label={`Etapa ${i + 1}: ${STEP_LABEL[s as Exclude<Step, 'done'>]}`}>
                <span className={styles.stepNum}>{i + 1}</span>
                <span className={styles.stepLabel}>{STEP_LABEL[s as Exclude<Step, 'done'>]}</span>
              </button>
            </li>
          ))}
        </ol>
      )}

      <div className={styles.body}>
        <div className={styles.stage}>
          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.div
              key={b.step}
              custom={dir}
              initial={{ opacity: 0, x: dir * 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -20 }}
              transition={{ duration: 0.32, ease }}
            >
              {b.step === 'services' && (
                <ServicesStep services={services} selected={new Set(b.selected.map((s) => s.serviceId))} eligible={eligible} onNext={next} canNext={chosen.length > 0} />
              )}
              {b.step === 'professional' && (
                <ProfessionalStep chosen={chosen} eligible={eligible} onNext={next} onBack={back} canNext={allProsChosen} />
              )}
              {b.step === 'datetime' && (
                <DateTimeStep chain={chain} settings={settings} totalMin={totalMin} onNext={next} onBack={back} />
              )}
              {b.step === 'review' && (
                <ReviewStep chosen={chosen} proById={proById} totalCents={totalCents} totalMin={totalMin} onNext={next} go={go} />
              )}
              {b.step === 'details' && <DetailsStep chain={chain} onBack={back} onConflict={() => go('datetime')} policy={settings.cancellation_policy} />}
              {b.step === 'done' && <DoneStep />}
            </motion.div>
          </AnimatePresence>
        </div>

        {b.step !== 'done' && (
          <aside className={styles.summary} aria-label="Resumo">
            <p className={styles.summaryTitle}>Seu horário</p>
            {chosen.length === 0 ? (
              <p className={styles.muted}>Nenhum serviço escolhido ainda.</p>
            ) : (
              <ul className={styles.summaryList}>
                <AnimatePresence initial={false}>
                  {chosen.map(({ svc, sel }) => (
                    <motion.li
                      key={svc.id}
                      layout
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.28, ease }}
                    >
                      <span>
                        {svc.name}
                        {sel.professionalId && <small>com {proById.get(sel.professionalId)?.name}</small>}
                      </span>
                      <span className="tabular">{money(svc.priceCents)}</span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
            {b.startsAt && (
              <p className={styles.summaryWhen}>
                {capitalize(fmtDateLong(b.startsAt))}
                <br />
                <span className="tabular">
                  {fmtTime(b.startsAt)} às {fmtTime(new Date(new Date(b.startsAt).getTime() + totalMin * 60_000))}
                </span>
              </p>
            )}
            <div className={styles.summaryTotal}>
              <span>Total{totalMin ? ` · ${duration(totalMin)}` : ''}</span>
              <strong className="tabular">{money(totalCents)}</strong>
            </div>
            <p className={styles.muted}>Pagamento no atendimento.</p>
          </aside>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ passos */

function StepHead({ title, text }: { title: string; text?: string }) {
  return (
    <header className={styles.stepHead}>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
    </header>
  );
}

function Nav({ onBack, onNext, nextLabel = 'Continuar', canNext = true, busy = false }: { onBack?: () => void; onNext?: () => void; nextLabel?: string; canNext?: boolean; busy?: boolean }) {
  return (
    <div className={styles.nav}>
      {onBack ? (
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          Voltar
        </button>
      ) : (
        <span />
      )}
      {onNext && (
        <button type="button" className="btn btn-rose" onClick={onNext} disabled={!canNext || busy}>
          {busy && <span className={styles.spinner} aria-hidden />}
          {nextLabel}
        </button>
      )}
    </div>
  );
}

function ServicesStep({
  services, selected, eligible, onNext, canNext,
}: {
  services: CatalogService[];
  selected: Set<string>;
  eligible: (id: string) => CatalogProfessional[];
  onNext: () => void;
  canNext: boolean;
}) {
  const groups = useMemo(() => {
    const m = new Map<string, CatalogService[]>();
    for (const s of services) m.set(s.category, [...(m.get(s.category) ?? []), s]);
    return [...m.entries()];
  }, [services]);
  return (
    <div>
      <StepHead title="Quais serviços você quer?" text="Pode escolher mais de um. Eles são feitos em sequência, no mesmo horário." />
      <div className={styles.svcGroups}>
        {groups.map(([cat, items]) => (
          <fieldset key={cat} className={styles.svcGroup}>
            <legend>{cat}</legend>
            <div className={styles.svcGrid}>
              {items.map((s) => {
                const pros = eligible(s.id);
                const on = selected.has(s.id);
                const disabled = pros.length === 0;
                return (
                  <label key={s.id} className={styles.svcCard} data-on={on || undefined} data-disabled={disabled || undefined}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={disabled}
                      onChange={() => bookingStore.toggleService(s.id, pros.length === 1 ? pros[0].id : null)}
                    />
                    <span className={styles.svcCheck} aria-hidden>
                      <svg viewBox="0 0 16 16" width="12" height="12">
                        <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className={styles.svcName}>{s.name}</span>
                    <span className={`${styles.svcMeta} tabular`}>
                      {duration(s.durationMin)} · {money(s.priceCents)}
                    </span>
                    {disabled && <span className={styles.muted}>Indisponível no momento</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
      <Nav onNext={onNext} canNext={canNext} nextLabel="Escolher horário" />
    </div>
  );
}

function ProfessionalStep({
  chosen, eligible, onNext, onBack, canNext,
}: {
  chosen: { sel: { serviceId: string; professionalId: string | null }; svc: CatalogService }[];
  eligible: (id: string) => CatalogProfessional[];
  onNext: () => void;
  onBack: () => void;
  canNext: boolean;
}) {
  const setPro = (serviceId: string, professionalId: string) =>
    bookingStore.touchSelection({
      selected: bookingStore.get().selected.map((s) => (s.serviceId === serviceId ? { ...s, professionalId } : s)),
      startsAt: null,
    });
  return (
    <div>
      <StepHead title="Com quem?" text="Mostramos apenas as profissionais que fazem cada serviço." />
      <div className={styles.proList}>
        {chosen.map(({ svc, sel }) => (
          <fieldset key={svc.id} className={styles.svcGroup}>
            <legend>{svc.name}</legend>
            <div className={styles.proGrid}>
              {eligible(svc.id).map((p) => (
                <label key={p.id} className={styles.proCard} data-on={sel.professionalId === p.id || undefined}>
                  <input type="radio" name={`pro-${svc.id}`} checked={sel.professionalId === p.id} onChange={() => setPro(svc.id, p.id)} />
                  <span className={styles.proAvatar} aria-hidden>
                    {p.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
                  </span>
                  <span>
                    <strong>{p.name}</strong>
                    {p.bio && <small>{p.bio}</small>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <Nav onBack={onBack} onNext={onNext} canNext={canNext} />
    </div>
  );
}

function DateTimeStep({
  chain, settings, totalMin, onNext, onBack,
}: {
  chain: { serviceId: string; professionalId: string }[];
  settings: PublicSettings;
  totalMin: number;
  onNext: () => void;
  onBack: () => void;
}) {
  const b = useBooking();
  const today = localISODate();
  const lastDay = addDaysISO(today, settings.booking_window_days);
  const [month, setMonth] = useState((b.date ?? today).slice(0, 7));
  const [days, setDays] = useState<Set<string>>(new Set());
  const [loadingDays, setLoadingDays] = useState(true);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chainKey = JSON.stringify(chain);
  const autoPicked = useRef(false);

  useEffect(() => {
    let alive = true;
    const { first, last } = monthBounds(month);
    const from = first < today ? today : first;
    const to = last > lastDay ? lastDay : last;
    setLoadingDays(true);
    setError(null);
    if (from > to) {
      setDays(new Set());
      setLoadingDays(false);
      return;
    }
    api<{ days: string[] }>('/api/availability', { items: chain, from, to })
      .then((r) => {
        if (!alive) return;
        setDays(new Set(r.days));
        // primeiro acesso: abre no primeiro mês com horário
        if (!autoPicked.current && r.days.length === 0 && !b.date && month === today.slice(0, 7)) {
          autoPicked.current = true;
          const nextMonth = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 1)).toISOString().slice(0, 7);
          if (nextMonth <= lastDay.slice(0, 7)) setMonth(nextMonth);
        }
        autoPicked.current = true;
      })
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoadingDays(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, chainKey]);

  const loadSlots = useCallback(
    (date: string) => {
      setLoadingSlots(true);
      setSlots(null);
      setError(null);
      return api<{ slots: string[] }>('/api/availability', { items: chain, date })
        .then((r) => setSlots(r.slots))
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoadingSlots(false));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chainKey],
  );

  useEffect(() => {
    if (b.date) loadSlots(b.date);
  }, [b.date, loadSlots]);

  const pickDate = (d: string) => {
    bookingStore.touchSelection({ date: d, startsAt: null });
  };

  const groups = useMemo(() => {
    const g: { label: string; items: string[] }[] = [
      { label: 'Manhã', items: [] },
      { label: 'Tarde', items: [] },
      { label: 'Noite', items: [] },
    ];
    for (const s of slots ?? []) {
      const h = Number(fmtTime(s).slice(0, 2));
      g[h < 12 ? 0 : h < 18 ? 1 : 2].items.push(s);
    }
    return g.filter((x) => x.items.length);
  }, [slots]);

  return (
    <div>
      <StepHead title="Escolha o dia e o horário" text={`Seu atendimento leva ${duration(totalMin)}. Só aparecem horários em que tudo cabe.`} />
      <div className={styles.dtGrid}>
        <Calendar
          month={month}
          today={today}
          lastDay={lastDay}
          available={days}
          loading={loadingDays}
          selected={b.date}
          onSelect={pickDate}
          onMonth={setMonth}
        />
        <div className={styles.slots} aria-live="polite">
          {!b.date && <p className={styles.muted}>Escolha um dia marcado com um ponto rosa.</p>}
          {b.date && (
            <p className={styles.slotsDate}>{capitalize(fmtDateLong(`${b.date}T12:00:00Z`))}</p>
          )}
          {loadingSlots && (
            <div className={styles.slotSkeleton} aria-label="Carregando horários">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} />
              ))}
            </div>
          )}
          {slots && slots.length === 0 && <p className={styles.muted}>Esse dia acabou de lotar. Escolha outro.</p>}
          {groups.map((g) => (
            <div key={g.label} className={styles.slotGroup}>
              <p className={styles.slotLabel}>{g.label}</p>
              <div className={styles.slotGrid}>
                {g.items.map((s, i) => (
                  <motion.button
                    key={s}
                    type="button"
                    className={styles.slot}
                    aria-pressed={b.startsAt === s}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.02, 0.2), duration: 0.25 }}
                    onClick={() => bookingStore.touchSelection({ startsAt: s })}
                  >
                    {fmtTime(s)}
                  </motion.button>
                ))}
              </div>
            </div>
          ))}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      <Nav onBack={onBack} onNext={onNext} canNext={!!b.startsAt} nextLabel="Revisar" />
    </div>
  );
}

function ReviewStep({
  chosen, proById, totalCents, totalMin, onNext, go,
}: {
  chosen: { sel: { serviceId: string; professionalId: string | null }; svc: CatalogService }[];
  proById: Map<string, CatalogProfessional>;
  totalCents: number;
  totalMin: number;
  onNext: () => void;
  go: (s: Step) => void;
}) {
  const b = useBooking();
  let offset = 0;
  const start = new Date(b.startsAt!).getTime();
  return (
    <div>
      <StepHead title="Confira antes de confirmar" />
      <p className={styles.reviewWhen}>
        {capitalize(fmtDateLong(b.startsAt!))}, das{' '}
        <span className="tabular">
          {fmtTime(b.startsAt!)} às {fmtTime(new Date(start + totalMin * 60_000))}
        </span>
      </p>
      <ul className={styles.reviewList}>
        {chosen.map(({ svc, sel }) => {
          const s = new Date(start + offset * 60_000);
          offset += svc.durationMin;
          const e = new Date(start + offset * 60_000);
          return (
            <li key={svc.id}>
              <span className={`${styles.reviewTime} tabular`}>
                {fmtTime(s)}–{fmtTime(e)}
              </span>
              <span>
                <strong>{svc.name}</strong>
                <small>
                  com {proById.get(sel.professionalId!)?.name} · {duration(svc.durationMin)}
                </small>
              </span>
              <span className="tabular">{money(svc.priceCents)}</span>
              <button
                type="button"
                className={styles.remove}
                aria-label={`Remover ${svc.name}`}
                onClick={() => {
                  bookingStore.toggleService(svc.id, null);
                  go(chosen.length > 1 ? 'datetime' : 'services');
                }}
              >
                Remover
              </button>
            </li>
          );
        })}
      </ul>
      <div className={styles.reviewTotal}>
        <span>Total · {duration(totalMin)}</span>
        <strong className="tabular">{money(totalCents)}</strong>
      </div>
      <div className={styles.reviewEdit}>
        <button type="button" className="link-draw" onClick={() => go('services')}>
          Adicionar ou trocar serviços
        </button>
        <button type="button" className="link-draw" onClick={() => go('datetime')}>
          Trocar dia ou horário
        </button>
      </div>
      <Nav onBack={() => go('datetime')} onNext={onNext} nextLabel="Continuar para seus dados" />
    </div>
  );
}

function DetailsStep({
  chain, onBack, onConflict, policy,
}: {
  chain: { serviceId: string; professionalId: string }[];
  onBack: () => void;
  onConflict: () => void;
  policy: string;
}) {
  const b = useBooking();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);

  const setField = (k: keyof typeof b.customer, v: string) => bookingStore.set({ customer: { ...bookingStore.get().customer, [k]: v } });

  const validate = () => {
    const e: Record<string, string> = {};
    const name = b.customer.name.trim();
    if (name.length < 5 || name.split(/\s+/).length < 2) e.name = 'Informe nome e sobrenome.';
    if (!normalizePhone(b.customer.phone)) e.phone = 'Informe um celular com DDD, como (51) 99999-9999.';
    if (b.customer.email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(b.customer.email.trim())) e.email = 'Confira o e-mail.';
    if (!b.consent) e.consent = 'É preciso concordar para continuar.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    if (!validate()) return;
    setBusy(true);
    try {
      const r = await api<{ booking: PublicBooking; manageToken: string | null }>('/api/bookings', {
        idempotencyKey: b.idempotencyKey,
        items: chain,
        startsAt: b.startsAt,
        customer: { name: b.customer.name, phone: b.customer.phone, email: b.customer.email },
        notes: b.customer.notes,
        consent: b.consent,
        website: honeypot.current?.value ?? '',
      });
      bookingStore.set({ step: 'done', result: { code: r.booking.code, manageToken: r.manageToken, booking: r.booking } });
      const w = (ev.target as HTMLElement).closest('[data-widget]') as HTMLElement | null;
      if (w) requestAnimationFrame(() => (window.__lenis ? window.__lenis.scrollTo(w, { offset: -24, duration: 0.9 }) : w.scrollIntoView({ block: 'start' })));
    } catch (e) {
      const err = e as Error & { code?: string; fields?: Record<string, string> };
      if (err.code === 'SLOT_UNAVAILABLE' || err.code === 'TOO_SOON') {
        bookingStore.touchSelection({ startsAt: null });
        setFormError(err.message);
        setTimeout(onConflict, 1600);
      } else if (err.fields) {
        const map: Record<string, string> = {};
        for (const [k, v] of Object.entries(err.fields)) map[k.replace('customer.', '')] = v;
        setErrors(map);
        setFormError(err.message);
      } else {
        setFormError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <StepHead title="Seus dados" text="Usamos apenas para confirmar e organizar o seu atendimento." />
      <div className={styles.form}>
        <div className="field">
          <label htmlFor="bk-name">Nome completo</label>
          <input
            id="bk-name"
            className="input"
            autoComplete="name"
            value={b.customer.name}
            onChange={(e) => setField('name', e.target.value)}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'bk-name-err' : undefined}
            required
          />
          {errors.name && <p id="bk-name-err" className="error">{errors.name}</p>}
        </div>
        <div className="field">
          <label htmlFor="bk-phone">Celular (WhatsApp)</label>
          <input
            id="bk-phone"
            className="input tabular"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="(51) 99999-9999"
            value={b.customer.phone}
            onChange={(e) => setField('phone', maskPhoneInput(e.target.value))}
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? 'bk-phone-err' : undefined}
            required
          />
          {errors.phone && <p id="bk-phone-err" className="error">{errors.phone}</p>}
        </div>
        <div className="field">
          <label htmlFor="bk-email">
            E-mail <span className={styles.optional}>(opcional)</span>
          </label>
          <input
            id="bk-email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={b.customer.email}
            onChange={(e) => setField('email', e.target.value)}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'bk-email-err' : undefined}
          />
          {errors.email && <p id="bk-email-err" className="error">{errors.email}</p>}
        </div>
        <div className={`field ${styles.full}`}>
          <label htmlFor="bk-notes">
            Observações <span className={styles.optional}>(opcional)</span>
          </label>
          <textarea
            id="bk-notes"
            className="input"
            maxLength={1000}
            placeholder="Ex.: quero repetir a cor da última vez"
            value={b.customer.notes}
            onChange={(e) => setField('notes', e.target.value)}
          />
        </div>
        <div className={styles.hp} aria-hidden>
          <label htmlFor="bk-website">Site</label>
          <input id="bk-website" ref={honeypot} tabIndex={-1} autoComplete="off" />
        </div>
        <div className={`${styles.full} ${styles.consent}`}>
          <label>
            <input type="checkbox" checked={b.consent} onChange={(e) => bookingStore.set({ consent: e.target.checked })} aria-invalid={!!errors.consent} />
            <span>
              Concordo com o uso dos meus dados para este agendamento, conforme a{' '}
              <a href="/privacidade" target="_blank" className="link-draw">
                política de privacidade
              </a>
              .
            </span>
          </label>
          {errors.consent && <p className="error">{errors.consent}</p>}
          {policy && <p className={styles.policy}>{policy}</p>}
        </div>
      </div>
      {formError && (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      )}
      <div className={styles.nav}>
        <button type="button" className="btn btn-ghost" onClick={onBack} disabled={busy}>
          Voltar
        </button>
        <button type="submit" className="btn btn-rose" disabled={busy}>
          {busy && <span className={styles.spinner} aria-hidden />}
          {busy ? 'Confirmando…' : 'Confirmar agendamento'}
        </button>
      </div>
    </form>
  );
}

function DoneStep() {
  const b = useBooking();
  const r = b.result;
  if (!r) return null;
  const booking = r.booking as PublicBooking;
  const manageUrl = r.manageToken ? `/reserva/${r.manageToken}` : null;
  const wa = `${business.whatsapp.url}?text=${encodeURIComponent(
    `Olá, Carina! Acabei de agendar pelo site (código ${r.code}) para ${fmtDateLong(booking.startsAt)} às ${fmtTime(booking.startsAt)}.`,
  )}`;
  return (
    <div className={styles.done}>
      <motion.div
        className={styles.doneMark}
        initial={{ scale: 0.6, opacity: 0, rotate: -12 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      >
        <Butterfly />
      </motion.div>
      <h3>Agendamento confirmado</h3>
      <p className={styles.doneWhen}>
        {capitalize(fmtDateLong(booking.startsAt))}, às <span className="tabular">{fmtTime(booking.startsAt)}</span>
      </p>
      <p className={styles.code}>
        Código <strong className="tabular">{r.code}</strong>
      </p>
      <ul className={styles.doneList}>
        {booking.items.map((i) => (
          <li key={i.serviceId + i.startsAt}>
            <span className="tabular">{fmtTime(i.startsAt)}</span> {i.service} <small>com {i.professional}</small>
          </li>
        ))}
      </ul>
      <p className={styles.muted}>Total {money(booking.totalCents)}, pago no atendimento.</p>
      {manageUrl && (
        <p className={styles.doneNote}>
          Guarde o link <a className="link-draw" href={manageUrl}>da sua reserva</a> para consultar, reagendar ou cancelar.
        </p>
      )}
      <div className={styles.doneActions}>
        {manageUrl && (
          <a className="btn btn-ghost" href={`/api/manage/${r.manageToken}/ics`}>
            Salvar no calendário
          </a>
        )}
        <a className="btn btn-ghost" href={wa} target="_blank" rel="noreferrer">
          Avisar a Carina no WhatsApp
        </a>
        <button type="button" className="btn btn-rose" onClick={() => bookingStore.reset()}>
          Fazer outro agendamento
        </button>
      </div>
    </div>
  );
}

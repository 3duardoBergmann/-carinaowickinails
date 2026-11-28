'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { categoryPhoto, photos } from '@/content/business';
import { duration, money } from '@/lib/format';
import { bookingStore, useBooking } from '@/components/booking/store';
import type { CatalogService, CatalogProfessional } from '@/components/booking/types';
import styles from './Services.module.css';

export function Services({ services, professionals }: { services: CatalogService[]; professionals: CatalogProfessional[] }) {
  const booking = useBooking();
  const [preview, setPreview] = useState<string>(services[0]?.category ?? '');
  const groups = useMemo(() => {
    const m = new Map<string, CatalogService[]>();
    for (const s of services) m.set(s.category, [...(m.get(s.category) ?? []), s]);
    return [...m.entries()];
  }, [services]);

  const selectedIds = new Set(booking.selected.map((s) => s.serviceId));
  const chosen = services.filter((s) => selectedIds.has(s.id));
  const total = chosen.reduce((a, s) => a + s.priceCents, 0);
  const totalMin = chosen.reduce((a, s) => a + s.durationMin, 0);
  const photo = categoryPhoto[preview] ?? photos.vermelho;

  const toggle = (s: CatalogService) => {
    const pros = professionals.filter((p) => s.professionalIds.includes(p.id));
    bookingStore.toggleService(s.id, pros.length === 1 ? pros[0].id : null);
  };

  return (
    <section id="servicos" className={`section ${styles.services}`} aria-labelledby="servicos-title">
      <div className={`container ${styles.grid}`}>
        <div className={styles.aside}>
          <h2 id="servicos-title" className={styles.title}>
            Serviços e valores
          </h2>
          <p className={styles.lede}>
            Adicione um ou mais serviços. A agenda soma o tempo de cada um e mostra só os horários em que tudo cabe.
          </p>
          <div className={styles.preview} aria-hidden>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={photo.src}
                className={styles.previewImg}
                initial={{ clipPath: 'inset(0% 0% 100% 0%)' }}
                animate={{ clipPath: 'inset(0% 0% 0% 0%)' }}
                exit={{ opacity: 0.999 }}
                transition={{ duration: 0.75, ease: [0.65, 0, 0.35, 1] }}
              >
                <Image src={photo.src} alt="" width={photo.w} height={photo.h} sizes="(min-width: 1024px) 30vw, 1px" />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <div className={styles.list}>
          {groups.map(([category, items]) => (
            <div key={category} className={styles.group} onMouseEnter={() => setPreview(category)}>
              <h3 className={styles.category}>{category}</h3>
              <ul>
                {items.map((s) => {
                  const on = selectedIds.has(s.id);
                  return (
                    <li key={s.id} className={styles.row} data-on={on || undefined}>
                      <div className={styles.info}>
                        <span className={styles.name}>{s.name}</span>
                        {s.description && <span className={styles.desc}>{s.description}</span>}
                      </div>
                      <span className={`${styles.meta} tabular`}>
                        <span className={styles.time}>{duration(s.durationMin)}</span>
                        <span className={styles.price}>{money(s.priceCents)}</span>
                      </span>
                      <button
                        type="button"
                        className={styles.add}
                        aria-pressed={on}
                        aria-label={on ? `Remover ${s.name}` : `Adicionar ${s.name}`}
                        onClick={() => toggle(s)}
                      >
                        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                          <path className={styles.plusV} d="M7 1v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          <path d="M1 7h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                        <span>{on ? 'Adicionado' : 'Adicionar'}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {chosen.length > 0 && booking.step !== 'done' && (
          <motion.div
            className={styles.tray}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            role="status"
          >
            <span className="tabular">
              {chosen.length} {chosen.length === 1 ? 'serviço' : 'serviços'} · {duration(totalMin)} · <strong>{money(total)}</strong>
            </span>
            <a
              href="#agendar"
              className="btn btn-light btn-small"
              onClick={() => bookingStore.set({ step: chosen.some((c) => professionals.filter((p) => c.professionalIds.includes(p.id)).length > 1) ? 'professional' : 'datetime' })}
            >
              Escolher horário
            </a>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

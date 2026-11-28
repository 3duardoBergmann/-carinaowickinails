'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Butterfly } from '@/components/brand/Logo';
import { scrollToTarget } from '@/components/motion/SmoothScroll';
import { business } from '@/content/business';
import styles from './SideNav.module.css';

export const sections = [
  { id: 'inicio', label: 'Início' },
  { id: 'sobre', label: 'A Carina' },
  { id: 'servicos', label: 'Serviços' },
  { id: 'trabalhos', label: 'Trabalhos' },
  { id: 'cuidado', label: 'O cuidado' },
  { id: 'agendar', label: 'Agendar' },
  { id: 'visita', label: 'Visita' },
] as const;

function useActiveSection() {
  const [active, setActive] = useState<string>('inicio');
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    els.forEach((el) => io.observe(el));
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.6);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  return { active, scrolled };
}

/** Navegação lateral (desktop) + barra compacta (mobile). Sem header tradicional. */
export function SideNav() {
  const { active, scrolled } = useActiveSection();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.section = active;
  }, [active]);

  useEffect(() => {
    if (open) window.__lenis?.stop();
    else window.__lenis?.start();
    document.body.style.overflow = open ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <nav className={styles.rail} aria-label="Seções da página">
        <a href="#inicio" className={styles.mark} aria-label="Voltar ao início">
          <Butterfly className={styles.markIcon} />
        </a>
        <ul className={styles.list}>
          {sections.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className={styles.item}
                aria-label={s.label}
                aria-current={active === s.id ? 'true' : undefined}
                data-active={active === s.id || undefined}
              >
                <span className={styles.tick} aria-hidden />
                <span className={styles.label}>{s.label}</span>
              </a>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={styles.top}
          data-visible={scrolled || undefined}
          onClick={() => scrollToTarget(0)}
          aria-label="Voltar ao topo"
          tabIndex={scrolled ? 0 : -1}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M8 13V3M4 7l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </nav>

      <a href="#agendar" className={`btn btn-rose ${styles.floatingCta}`} data-visible={(scrolled && active !== 'agendar') || undefined} tabIndex={scrolled ? 0 : -1}>
        Agendar horário
      </a>

      {/* mobile */}
      <div className={styles.bar} data-hidden={active === 'agendar' || undefined}>
        <button type="button" className={styles.menuBtn} aria-expanded={open} aria-controls="menu-mobile" onClick={() => setOpen(true)}>
          <span className={styles.burger} aria-hidden />
          Menu
        </button>
        <a href="#inicio" className={styles.barMark} aria-label="Voltar ao início">
          <Butterfly className={styles.markIcon} />
        </a>
        <a href="#agendar" className={`btn btn-rose btn-small ${styles.barCta}`}>
          Agendar
        </a>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            id="menu-mobile"
            className={styles.sheet}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            initial={{ clipPath: 'inset(100% 0% 0% 0%)' }}
            animate={{ clipPath: 'inset(0% 0% 0% 0%)' }}
            exit={{ clipPath: 'inset(0% 0% 100% 0%)' }}
            transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1] }}
          >
            <button type="button" className={styles.close} onClick={() => setOpen(false)} autoFocus>
              Fechar
            </button>
            <ul className={styles.sheetList}>
              {sections.map((s, i) => (
                <motion.li
                  key={s.id}
                  initial={{ y: 28, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.18 + i * 0.045, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  <a href={`#${s.id}`} onClick={() => setOpen(false)} data-active={active === s.id || undefined}>
                    {s.label}
                  </a>
                </motion.li>
              ))}
            </ul>
            <div className={styles.sheetFoot}>
              <a href="/meus-agendamentos">Meus agendamentos</a>
              <a href={business.instagram.url} target="_blank" rel="noreferrer">
                Instagram
              </a>
              <a href={business.whatsapp.url} target="_blank" rel="noreferrer">
                WhatsApp
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

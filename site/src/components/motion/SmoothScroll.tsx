'use client';

import { useEffect } from 'react';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

declare global {
  interface Window {
    __lenis?: Lenis;
  }
}

/** Rola até um seletor/elemento usando a inércia do Lenis quando disponível. */
export function scrollToTarget(target: string | HTMLElement | number, opts: { offset?: number; immediate?: boolean } = {}) {
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (el === null) return;
  const lenis = window.__lenis;
  if (lenis) {
    lenis.scrollTo(el as HTMLElement | number, { offset: opts.offset ?? 0, duration: 1.4, immediate: opts.immediate });
  } else if (typeof el === 'number') {
    window.scrollTo({ top: el, behavior: 'smooth' });
  } else {
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}

/**
 * Rolagem com inércia (Lenis) sincronizada ao GSAP ScrollTrigger.
 * Desligada para quem prefere movimento reduzido.
 */
export function SmoothScroll() {
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (process.env.NODE_ENV !== 'production') (window as unknown as { gsap: typeof gsap }).gsap = gsap;
    let lenis: Lenis | undefined;
    let tick: ((t: number) => void) | undefined;

    // ao recarregar, sempre começa do topo (o script de boot já cuida do hash e da restauração)
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type === 'reload') window.scrollTo(0, 0);

    if (!reduce) {
      lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        wheelMultiplier: 0.95,
        touchMultiplier: 1.4,
      });
      window.__lenis = lenis;
      lenis.on('scroll', ScrollTrigger.update);
      tick = (time: number) => lenis!.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    // links internos (#secao) passam pela rolagem suave e não sujam o histórico
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"], a[href^="/#"]');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      const hash = a.getAttribute('href')!.replace(/^\//, '');
      if (location.pathname !== '/' && a.getAttribute('href')!.startsWith('/#')) return;
      const el = hash === '#' || hash === '#inicio' ? document.body : document.querySelector<HTMLElement>(hash);
      if (!el) return;
      e.preventDefault();
      scrollToTarget(hash === '#inicio' ? 0 : el);
      history.replaceState(null, '', hash === '#inicio' ? location.pathname : hash);
    };
    document.addEventListener('click', onClick);

    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener('load', refresh);
    document.fonts?.ready.then(refresh);

    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('load', refresh);
      if (tick) gsap.ticker.remove(tick);
      lenis?.destroy();
      window.__lenis = undefined;
    };
  }, []);

  return null;
}

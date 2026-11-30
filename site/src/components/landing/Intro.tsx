'use client';

import { useRef } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { LogoLockup } from '@/components/brand/Logo';
import styles from './Intro.module.css';

gsap.registerPlugin(useGSAP);

export const INTRO_DONE = 'co:intro-done';

declare global {
  interface Window {
    /** estado da abertura definido pelo script de boot (play | skip | done) */
    __coIntro?: string;
  }
}

/**
 * Abertura: o floreio do "C" é escrito, a borboleta bate as asas, o nome sobe
 * letra a letra e a cortina rosada sobe revelando a página.
 * Roda a cada carregamento da página inicial; some de imediato com movimento reduzido.
 */
export function Intro() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = root.current!;
      const html = document.documentElement;
      // Se o React precisar recriar o <html> (ex.: HTML alterado pela hospedagem ou por
      // extensões do navegador), os atributos do script de boot somem: restaura antes de pintar.
      if (window.__coIntro) {
        html.classList.add('js');
        if (html.dataset.intro !== window.__coIntro) html.dataset.intro = window.__coIntro;
      }
      const finish = () => {
        html.dataset.intro = window.__coIntro = 'done';
        window.dispatchEvent(new Event(INTRO_DONE));
        window.__lenis?.start();
      };
      if (html.dataset.intro !== 'play') {
        finish();
        return;
      }
      window.__lenis?.stop();

      const q = gsap.utils.selector(el);
      const guides = q('[data-guide]');
      const chars = q('[data-name] [data-char]');
      const roleChars = q('[data-role] [data-char]');
      const wing = q('[data-butterfly]');

      gsap.set(guides, { strokeDashoffset: 1 });
      gsap.set(chars, { yPercent: 115 });
      gsap.set(roleChars, { yPercent: 115 });
      gsap.set(wing, { scale: 0.4, opacity: 0, rotate: -14, transformOrigin: '50% 50%' });

      const tl = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: finish });
      tl.to(guides[0], { strokeDashoffset: 0, duration: 1.05, ease: 'power2.inOut' }, 0.15)
        .to(guides[1], { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut' }, 1.05)
        .to(chars, { yPercent: 0, duration: 0.8, stagger: 0.035, ease: 'expo.out' }, 0.55)
        .to(roleChars, { yPercent: 0, duration: 0.7, stagger: 0.025, ease: 'expo.out' }, 0.95)
        .to(wing, { scale: 1, opacity: 1, rotate: 0, duration: 0.9, ease: 'back.out(1.6)' }, 1.0)
        // duas batidas de asa
        .to(wing, { scaleX: 0.42, duration: 0.16, ease: 'sine.inOut', yoyo: true, repeat: 3 }, 1.55)
        .addLabel('exit', 2.45)
        .to(q('[data-intro-logo]'), { y: '-6vh', scale: 0.9, opacity: 0, duration: 0.7, ease: 'power2.in' }, 'exit')
        .to(q('[data-skip]'), { opacity: 0, duration: 0.3 }, 'exit')
        .to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.0, ease: 'expo.inOut' }, 'exit+=0.25')
        .add(() => window.dispatchEvent(new Event(`${INTRO_DONE}:reveal`)), 'exit+=0.55');

      const skip = () => tl.progress(1);
      el.addEventListener('click', skip);
      const onKey = (e: KeyboardEvent) => e.key === 'Escape' && skip();
      window.addEventListener('keydown', onKey);
      return () => {
        el.removeEventListener('click', skip);
        window.removeEventListener('keydown', onKey);
      };
    },
    { scope: root },
  );

  return (
    <div ref={root} className={styles.intro} aria-hidden data-intro-overlay>
      <div className={styles.logo} data-intro-logo>
        <LogoLockup animated idPrefix="intro" />
      </div>
      <button type="button" className={styles.skip} data-skip tabIndex={-1}>
        Pular
      </button>
    </div>
  );
}

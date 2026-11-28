'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { business, photos } from '@/content/business';
import styles from './About.module.css';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const statement =
  'Olá, borboleta. Aqui quem cuida das suas unhas é a própria Carina: do preparo ao último detalhe do gel, cada horário é individual e com hora marcada.';

export function About() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // palavras acendem conforme a leitura acompanha a rolagem
        gsap.fromTo(
          '[data-word]',
          { opacity: 0.16 },
          {
            opacity: 1,
            stagger: 0.08,
            ease: 'none',
            scrollTrigger: { trigger: '[data-statement]', start: 'top 78%', end: 'bottom 45%', scrub: 0.6 },
          },
        );
        gsap.fromTo(
          '[data-photo]',
          { clipPath: 'inset(18% 12% 18% 12% round 20px)' },
          {
            clipPath: 'inset(0% 0% 0% 0% round 20px)',
            ease: 'none',
            scrollTrigger: { trigger: '[data-photo]', start: 'top 90%', end: 'center 55%', scrub: 0.8 },
          },
        );
        gsap.fromTo('[data-photo] img', { scale: 1.2 }, {
          scale: 1,
          ease: 'none',
          scrollTrigger: { trigger: '[data-photo]', start: 'top bottom', end: 'bottom top', scrub: true },
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} id="sobre" className={`section ${styles.about}`} aria-labelledby="sobre-title">
      <div className={`container ${styles.grid}`}>
        <div className={styles.text}>
          <h2 id="sobre-title" className={styles.title}>
            Espaço Owicki, em Cachoeirinha
          </h2>
          <p className={styles.statement} data-statement>
            {statement.split(' ').map((w, i) => (
              <span key={i} data-word>
                {w}{' '}
              </span>
            ))}
          </p>
          <ul className={styles.bio}>
            {business.bio.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
        <figure className={styles.photo} data-photo>
          <Image src={photos.nudeRosado.src} alt={photos.nudeRosado.alt} width={1080} height={1080} sizes="(min-width: 1024px) 38vw, 90vw" />
        </figure>
      </div>
    </section>
  );
}

'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { business, gallery } from '@/content/business';
import styles from './Gallery.module.css';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const shapes = ['tall', 'square', 'wide', 'tall', 'square', 'tall', 'square', 'wide', 'square'] as const;

/**
 * Trabalhos: no desktop a seção fica fixa e a faixa de fotos corre na horizontal
 * acompanhando a rolagem; no celular vira uma faixa com rolagem lateral nativa.
 */
export function Gallery() {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const el = track.current!;
        const distance = () => el.scrollWidth - window.innerWidth + 80;
        const tween = gsap.to(el, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: root.current,
            start: 'top top',
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.8,
            invalidateOnRefresh: true,
            anticipatePin: 1,
          },
        });
        // cada foto se abre ao entrar e desliza dentro da moldura
        gsap.utils.toArray<HTMLElement>('[data-shot]').forEach((shot) => {
          gsap.fromTo(
            shot,
            { clipPath: 'inset(12% 0% 12% 0% round 18px)' },
            {
              clipPath: 'inset(0% 0% 0% 0% round 18px)',
              ease: 'none',
              scrollTrigger: { trigger: shot, containerAnimation: tween, start: 'left 100%', end: 'left 55%', scrub: true },
            },
          );
          gsap.fromTo(
            shot.querySelector('img'),
            { xPercent: -8 },
            {
              xPercent: 8,
              ease: 'none',
              scrollTrigger: { trigger: shot, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
            },
          );
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} id="trabalhos" className={styles.gallery} aria-labelledby="trabalhos-title">
      <div ref={track} className={styles.track}>
        <div className={styles.intro}>
          <h2 id="trabalhos-title" className={styles.title}>
            Trabalhos recentes
          </h2>
          <p className={styles.lede}>Fotos dos atendimentos, direto do Instagram da Carina.</p>
          <a href={business.instagram.url} className="btn btn-ghost" target="_blank" rel="noreferrer">
            Ver mais em {business.instagram.handle}
          </a>
        </div>
        {gallery.map((p, i) => (
          <figure key={p.src} className={styles.shot} data-shape={shapes[i % shapes.length]} data-shot>
            <Image src={p.src} alt={p.alt} width={p.w} height={p.h} sizes="(min-width: 1024px) 34vw, 78vw" />
          </figure>
        ))}
      </div>
    </section>
  );
}

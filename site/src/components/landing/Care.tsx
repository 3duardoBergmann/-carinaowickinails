'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { photos } from '@/content/business';
import styles from './Care.module.css';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const points = [
  {
    title: 'Atendimento individual',
    text: 'Um horário, uma cliente. A Carina faz o seu atendimento do começo ao fim.',
  },
  {
    title: 'Gel nas mãos e nos pés',
    text: 'Alongamento, banho de gel e esmaltação em gel, com horários próprios para manutenção.',
  },
  {
    title: 'Pés também',
    text: 'Spa dos pés e esmaltação para os pés, além de massagens e depilação.',
  },
  {
    title: 'Agenda online',
    text: 'Escolha serviços, dia e horário aqui no site. A reserva é confirmada na hora e você recebe um link para consultar.',
  },
];

export function Care() {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          '[data-care-photo]',
          { clipPath: 'inset(0% 100% 0% 0% round 20px)' },
          {
            clipPath: 'inset(0% 0% 0% 0% round 20px)',
            duration: 1.4,
            ease: 'expo.inOut',
            scrollTrigger: { trigger: '[data-care-photo]', start: 'top 75%', once: true },
          },
        );
        gsap.fromTo('[data-care-photo] img', { scale: 1.3 }, {
          scale: 1,
          duration: 1.8,
          ease: 'expo.out',
          scrollTrigger: { trigger: '[data-care-photo]', start: 'top 75%', once: true },
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} id="cuidado" className={`section ${styles.care}`} aria-labelledby="cuidado-title">
      <div className={`container ${styles.grid}`}>
        <figure className={styles.photo} data-care-photo>
          <Image src={photos.francesinha.src} alt={photos.francesinha.alt} width={1080} height={1080} sizes="(min-width: 1024px) 42vw, 92vw" />
        </figure>
        <div className={styles.body}>
          <h2 id="cuidado-title" className={styles.title}>
            Como é o atendimento
          </h2>
          <ul className={styles.list}>
            {points.map((p) => (
              <li key={p.title}>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

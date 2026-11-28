'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { gsap } from 'gsap';
import { photos } from '@/content/business';
import { money } from '@/lib/format';
import { useIntroReveal } from '@/components/motion/useIntroReveal';
import styles from './Hero.module.css';

type Props = {
  minPriceCents: number | null;
  nextSlotLabel: string | null;
  bookingEnabled: boolean;
};

export function Hero({ minPriceCents, nextSlotLabel, bookingEnabled }: Props) {
  const root = useRef<HTMLElement>(null);

  useIntroReveal(() => {
    const el = root.current;
    if (!el) return;
    const q = gsap.utils.selector(el);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = gsap.context(() => {
      if (reduce) {
        gsap.set(q('[data-line] > span, [data-fade], [data-frame], [data-frame] img'), { clearProps: 'all' });
        el.dataset.ready = 'true';
        return;
      }
      const tl = gsap.timeline({ defaults: { ease: 'expo.out' }, onStart: () => void (el.dataset.ready = 'true') });
      tl.fromTo(q('[data-line] > span'), { y: 0, yPercent: 110 }, { y: 0, yPercent: 0, duration: 1.2, stagger: 0.09 }, 0)
        .fromTo(
          q('[data-frame]'),
          { clipPath: 'inset(100% 0% 0% 0% round 20px)' },
          { clipPath: 'inset(0% 0% 0% 0% round 20px)', duration: 1.4, stagger: 0.15, ease: 'expo.inOut' },
          0.05,
        )
        .fromTo(q('[data-frame] img'), { scale: 1.25 }, { scale: 1, duration: 1.8, stagger: 0.15 }, 0.05)
        .fromTo(q('[data-fade]'), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 1, stagger: 0.08 }, 0.35);

      // leve paralaxe das fotos ao rolar para fora do hero
      gsap.to(q('[data-parallax]'), {
        yPercent: (i) => (i === 0 ? -8 : -22),
        ease: 'none',
        scrollTrigger: { trigger: el, start: 'top top', end: 'bottom top', scrub: true },
      });
    }, el);
    return () => ctx.revert();
  });

  return (
    <section ref={root} id="inicio" className={styles.hero} aria-labelledby="hero-title">
      <div className={`container ${styles.grid}`}>
        <div className={styles.copy}>
          <h1 id="hero-title" className={styles.title}>
            <span className={styles.display}>
              <span className={styles.line} data-line>
                <span>Vem ser</span>
              </span>
              <span className={styles.line} data-line>
                <span>
                  borboleta<span className={styles.dot}>.</span>
                </span>
              </span>
            </span>
            <span className={styles.sub} data-fade>
              Unhas em gel com a Carina Owicki, nail designer em Cachoeirinha (RS).
            </span>
          </h1>

          <p className={styles.lede} data-fade>
            Alongamento, banho de gel, esmaltação em gel e spa dos pés. Escolha os serviços, o dia e o horário aqui
            mesmo: a confirmação sai na hora.
          </p>

          <div className={styles.actions} data-fade>
            <a href="#agendar" className="btn btn-rose">
              Agendar horário
              <svg className="btn-arrow" width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
            <a href="#trabalhos" className={`link-draw ${styles.secondary}`}>
              Ver trabalhos
            </a>
          </div>

          <dl className={styles.facts} data-fade>
            {minPriceCents !== null && (
              <div>
                <dt>Serviços a partir de</dt>
                <dd className="tabular">{money(minPriceCents)}</dd>
              </div>
            )}
            <div>
              <dt>{bookingEnabled ? 'Próximo horário livre' : 'Agenda online'}</dt>
              <dd>
                {bookingEnabled ? (
                  nextSlotLabel ?? 'Consulte a agenda'
                ) : (
                  'Abre em breve'
                )}
              </dd>
            </div>
          </dl>
        </div>

        <div className={styles.visual} aria-hidden={false}>
          <figure className={`${styles.frame} ${styles.frameMain}`} data-frame>
            <div className={styles.parallax} data-parallax>
              <Image
                src={photos.cromado.src}
                alt={photos.cromado.alt}
                width={photos.cromado.w}
                height={photos.cromado.h}
                priority
                sizes="(min-width: 1024px) 34vw, 70vw"
              />
            </div>
          </figure>
          <figure className={`${styles.frame} ${styles.frameSmall}`} data-frame>
            <div className={styles.parallax} data-parallax>
              <Image
                src={photos.vermelho.src}
                alt={photos.vermelho.alt}
                width={photos.vermelho.w}
                height={photos.vermelho.h}
                priority
                sizes="(min-width: 1024px) 20vw, 44vw"
              />
            </div>
          </figure>
        </div>
      </div>
    </section>
  );
}

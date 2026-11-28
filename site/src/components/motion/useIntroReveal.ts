'use client';

import { useEffect, useRef } from 'react';

/** Executa `play` quando a abertura revela a página (ou de imediato, se não houve abertura). */
export function useIntroReveal(play: () => void | (() => void)) {
  const ref = useRef(play);
  ref.current = play;
  useEffect(() => {
    let cleanup: void | (() => void);
    const run = () => {
      cleanup = ref.current();
    };
    if (document.documentElement.dataset.intro === 'play') {
      window.addEventListener('co:intro-done:reveal', run, { once: true });
      return () => {
        window.removeEventListener('co:intro-done:reveal', run);
        cleanup?.();
      };
    }
    run();
    return () => cleanup?.();
  }, []);
}

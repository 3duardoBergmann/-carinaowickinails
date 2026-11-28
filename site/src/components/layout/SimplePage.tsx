import Link from 'next/link';
import { Butterfly } from '@/components/brand/Logo';
import { Footer } from '@/components/landing/Footer';
import styles from './SimplePage.module.css';

/** Moldura das páginas internas públicas (reserva, consulta, privacidade). */
export function SimplePage({ title, children, lede }: { title: string; lede?: string; children: React.ReactNode }) {
  return (
    <>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <div className={styles.top}>
        <div className="container">
          <Link href="/" className={styles.back}>
            <Butterfly className={styles.mark} />
            <span>Carina Owicki</span>
          </Link>
        </div>
      </div>
      <main id="conteudo" className={styles.main}>
        <div className={`container ${styles.inner}`}>
          <h1 className={styles.title}>{title}</h1>
          {lede && <p className={styles.lede}>{lede}</p>}
          {children}
        </div>
      </main>
      <Footer />
    </>
  );
}

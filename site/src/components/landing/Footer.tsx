import { LogoLockup } from '@/components/brand/Logo';
import { business } from '@/content/business';
import styles from './Footer.module.css';

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.grid}`}>
        <a href="/#inicio" className={styles.logo} aria-label="Carina Owicki Nail Designer, início">
          <LogoLockup idPrefix="footer" />
        </a>
        <nav aria-label="Rodapé" className={styles.nav}>
          <a href="/#servicos">Serviços</a>
          <a href="/#agendar">Agendar</a>
          <a href="/meus-agendamentos">Meus agendamentos</a>
          <a href="/privacidade">Privacidade</a>
          <a href={business.instagram.url} target="_blank" rel="noreferrer">
            Instagram
          </a>
        </nav>
        <p className={styles.legal}>
          © {new Date().getFullYear()} {business.name} · {business.address.city} ({business.address.state}) · Fotos: {business.instagram.handle}
        </p>
      </div>
    </footer>
  );
}

import Image from 'next/image';
import { business, photos } from '@/content/business';
import styles from './Visit.module.css';

export function Visit() {
  return (
    <section id="visita" className={`section ${styles.visit}`} aria-labelledby="visita-title">
      <div className={`container ${styles.grid}`}>
        <div className={styles.text}>
          <h2 id="visita-title" className={styles.title}>
            Visite o Espaço Owicki
          </h2>
          <p className={styles.address}>
            {business.address.street}
            <span>
              {business.address.city} · {business.address.state}
            </span>
          </p>
          <p className={styles.note}>Atendimento com hora marcada. Os horários livres aparecem na agenda online.</p>
          <div className={styles.actions}>
            <a className="btn btn-light" href={business.address.mapsUrl} target="_blank" rel="noreferrer">
              Abrir no Google Maps
            </a>
            <a className="btn btn-ghost" href={business.whatsapp.url} target="_blank" rel="noreferrer">
              WhatsApp {business.whatsapp.display}
            </a>
          </div>
          <ul className={styles.links}>
            <li>
              <a className="link-draw" href={business.instagram.url} target="_blank" rel="noreferrer">
                Instagram {business.instagram.handle}
              </a>
            </li>
            <li>
              <a className="link-draw" href="/meus-agendamentos">
                Consultar meus agendamentos
              </a>
            </li>
          </ul>
        </div>
        <figure className={styles.photo}>
          <Image src={photos.pink.src} alt={photos.pink.alt} width={1080} height={1080} sizes="(min-width: 1024px) 34vw, 90vw" />
        </figure>
      </div>
    </section>
  );
}

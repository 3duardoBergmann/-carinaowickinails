import { BookingWidget } from '@/components/booking/BookingWidget';
import type { CatalogProfessional, CatalogService, PublicSettings } from '@/components/booking/types';
import styles from './BookingSection.module.css';

export function BookingSection(props: { services: CatalogService[]; professionals: CatalogProfessional[]; settings: PublicSettings }) {
  return (
    <section id="agendar" className={`section ${styles.booking}`} aria-labelledby="agendar-title">
      <div className="container">
        <div className={styles.head}>
          <h2 id="agendar-title" className={styles.title}>
            Agende seu horário
          </h2>
          <p className={styles.lede}>
            Escolha os serviços, o dia e o horário. A reserva é confirmada na hora, sem precisar esperar resposta.
          </p>
        </div>
        <BookingWidget {...props} />
      </div>
    </section>
  );
}

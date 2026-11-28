import { connection } from 'next/server';
import { getDb } from '@/lib/db';
import { getAvailableDays, getAvailableSlots, getCatalog, getSettings, toPublicSettings } from '@/lib/booking/engine';
import { addDaysISO, capitalize, fmtDateShort, fmtTime, localISODate } from '@/lib/format';
import { business } from '@/content/business';
import { SmoothScroll } from '@/components/motion/SmoothScroll';
import { Intro } from '@/components/landing/Intro';
import { SideNav } from '@/components/landing/SideNav';
import { Hero } from '@/components/landing/Hero';
import { About } from '@/components/landing/About';
import { Services } from '@/components/landing/Services';
import { Gallery } from '@/components/landing/Gallery';
import { Care } from '@/components/landing/Care';
import { BookingSection } from '@/components/landing/BookingSection';
import { Visit } from '@/components/landing/Visit';
import { Footer } from '@/components/landing/Footer';

async function loadPage() {
  const db = await getDb();
  const [{ services, professionals }, settingsRow] = await Promise.all([getCatalog(db), getSettings(db)]);
  const settings = toPublicSettings(settingsRow);
  const svc = services.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    category: s.category,
    priceCents: s.price_cents,
    durationMin: s.duration_min,
    professionalIds: s.professional_ids,
  }));
  const pros = professionals.map((p) => ({ id: p.id, name: p.name, photoUrl: p.photo_url, bio: p.bio }));

  // próximo horário livre real, para o serviço mais curto
  let nextSlotLabel: string | null = null;
  if (settings.booking_enabled) {
    const shortest = [...svc].filter((s) => s.professionalIds.length).sort((a, b) => a.durationMin - b.durationMin)[0];
    if (shortest) {
      try {
        const chain = [{ serviceId: shortest.id, professionalId: shortest.professionalIds[0] }];
        const today = localISODate();
        const days = await getAvailableDays(db, chain, today, addDaysISO(today, 21));
        if (days[0]) {
          const [slot] = await getAvailableSlots(db, chain, days[0]);
          if (slot) nextSlotLabel = `${capitalize(fmtDateShort(slot))}, ${fmtTime(slot)}`;
        }
      } catch {
        nextSlotLabel = null;
      }
    }
  }
  const prices = svc.map((s) => s.priceCents);
  return { svc, pros, settings, nextSlotLabel, minPrice: prices.length ? Math.min(...prices) : null };
}

export default async function Home() {
  await connection();
  const { svc, pros, settings, nextSlotLabel, minPrice } = await loadPage();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NailSalon',
    name: business.name,
    image: `${business.siteUrl}/og.jpg`,
    url: business.siteUrl,
    telephone: '+55-51-99525-3587',
    sameAs: [business.instagram.url],
    address: {
      '@type': 'PostalAddress',
      streetAddress: business.address.street,
      addressLocality: business.address.city,
      addressRegion: business.address.state,
      addressCountry: 'BR',
    },
    makesOffer: svc.map((s) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name: s.name },
      price: (s.priceCents / 100).toFixed(2),
      priceCurrency: 'BRL',
    })),
  };

  return (
    <>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <SmoothScroll />
      <Intro />
      <SideNav />
      <main id="conteudo">
        <Hero minPriceCents={minPrice} nextSlotLabel={nextSlotLabel} bookingEnabled={settings.booking_enabled} />
        <About />
        <Services services={svc} professionals={pros} />
        <Gallery />
        <Care />
        <BookingSection services={svc} professionals={pros} settings={settings} />
        <Visit />
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}

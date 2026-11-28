import { getDb } from '@/lib/db';
import { handle } from '@/lib/http';
import { getCatalog, getSettings, toPublicSettings } from '@/lib/booking/engine';

export async function GET() {
  return handle(async () => {
    const db = await getDb();
    const [{ services, professionals }, settings] = await Promise.all([getCatalog(db), getSettings(db)]);
    return {
      services: services.map(({ id, name, description, category, price_cents, duration_min, professional_ids }) => ({
        id, name, description, category, priceCents: price_cents, durationMin: duration_min, professionalIds: professional_ids,
      })),
      professionals: professionals.map(({ id, name, photo_url, bio }) => ({ id, name, photoUrl: photo_url, bio })),
      settings: toPublicSettings(settings),
    };
  });
}

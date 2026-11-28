import type { MetadataRoute } from 'next';
import { business } from '@/content/business';
import { DEMO } from '@/lib/demo';

export default function robots(): MetadataRoute.Robots {
  // a demonstração não deve aparecer em buscadores
  if (DEMO) return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/reserva/', '/meus-agendamentos'] }],
    sitemap: `${business.siteUrl}/sitemap.xml`,
  };
}

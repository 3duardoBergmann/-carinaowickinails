import type { MetadataRoute } from 'next';
import { business } from '@/content/business';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/reserva/', '/meus-agendamentos'] }],
    sitemap: `${business.siteUrl}/sitemap.xml`,
  };
}

import type { MetadataRoute } from 'next';
import { business } from '@/content/business';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${business.siteUrl}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${business.siteUrl}/privacidade`, changeFrequency: 'yearly', priority: 0.3 },
  ];
}

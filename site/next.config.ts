import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

// Netlify sem banco configurado => modo demonstração (banco temporário em memória)
const demoMode =
  process.env.NEXT_PUBLIC_DEMO_MODE ?? (process.env.NETLIFY === 'true' && !process.env.DATABASE_URL ? '1' : '');

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_DEMO_MODE: demoMode },
  serverExternalPackages: ['@electric-sql/pglite', 'postgres'],
  poweredByHeader: false,
  images: { formats: ['image/avif', 'image/webp'] },
  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders },
      { source: '/admin/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
};

export default nextConfig;

import type { Metadata, Viewport } from 'next';
import { Montserrat, Inter } from 'next/font/google';
import { business } from '@/content/business';
import { DEMO } from '@/lib/demo';
import './globals.css';

const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['300', '400', '500'],
  variable: '--font-montserrat',
  display: 'swap',
});
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(business.siteUrl),
  title: {
    default: 'Carina Owicki Nail Designer · Unhas em gel em Cachoeirinha',
    template: '%s · Carina Owicki Nail Designer',
  },
  description:
    'Alongamento, banho de gel, esmaltação em gel e spa dos pés com a Carina Owicki, em Cachoeirinha (RS). Agende seu horário online.',
  applicationName: business.name,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    siteName: business.name,
    title: 'Carina Owicki Nail Designer · Vem ser borboleta',
    description: 'Unhas em gel em Cachoeirinha (RS). Escolha os serviços, o dia e o horário e confirme na hora.',
    images: [{ url: '/og.jpg', width: 1200, height: 630, alt: 'Unhas em gel feitas pela Carina Owicki' }],
  },
  twitter: { card: 'summary_large_image' },
  formatDetection: { telephone: false },
  ...(DEMO ? { robots: { index: false, follow: false } } : {}),
};

export const viewport: Viewport = {
  themeColor: '#fbf7f4',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

/** Decide antes da primeira pintura se a abertura animada roda (uma vez por sessão). */
const bootScript = `(()=>{try{var d=document.documentElement;d.classList.add('js');var r=matchMedia('(prefers-reduced-motion: reduce)').matches;var seen=sessionStorage.getItem('co-intro');d.dataset.intro=(!r&&!seen&&location.pathname==='/')?'play':'skip';}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${montserrat.variable} ${inter.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        {DEMO && (
          <p className="demo-badge" role="note">
            Versão de demonstração: as reservas são fictícias e apagadas periodicamente
          </p>
        )}
        {children}
      </body>
    </html>
  );
}

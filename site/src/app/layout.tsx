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

/**
 * Roda antes da primeira pintura:
 * - ao recarregar, a página volta ao início (sem restaurar a rolagem nem pular para #seção);
 * - a abertura animada toca em todo carregamento da página inicial
 *   (exceto com movimento reduzido ou nos testes automatizados, via co-intro-off).
 */
const bootScript = `(()=>{try{var d=document.documentElement;d.classList.add('js');if('scrollRestoration' in history)history.scrollRestoration='manual';var n=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0];if(n&&n.type==='reload'){if(location.hash)history.replaceState(null,'',location.pathname+location.search);window.scrollTo(0,0);}var r=matchMedia('(prefers-reduced-motion: reduce)').matches;var off=sessionStorage.getItem('co-intro-off');d.dataset.intro=window.__coIntro=(!r&&!off&&location.pathname==='/')?'play':'skip';}catch(e){}})();`;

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

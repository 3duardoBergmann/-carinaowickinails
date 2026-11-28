/**
 * Dados reais da marca, coletados do Instagram @carinaowickinails e da página
 * pública de agendamento atual (28/11/2026). Itens marcados como PENDENTE
 * precisam de confirmação da Carina (ver PENDENCIAS.md).
 */
export const business = {
  name: 'Carina Owicki Nail Designer',
  shortName: 'Carina Owicki',
  studio: 'Espaço Owicki',
  tagline: 'Vem ser borboleta',
  instagram: { handle: '@carinaowickinails', url: 'https://www.instagram.com/carinaowickinails/' },
  whatsapp: { display: '(51) 99525-3587', url: 'https://wa.me/5551995253587' },
  address: {
    street: 'Rua Flávio Jardim, 47',
    city: 'Cachoeirinha',
    state: 'RS',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Rua+Fl%C3%A1vio+Jardim%2C+47%2C+Cachoeirinha+-+RS',
  },
  /** linhas da bio do Instagram */
  bio: ['Alongamento e banho de gel', 'Esmaltação em gel', 'Spa dos pés, massagens e depilação'],
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
} as const;

export type Photo = { src: string; alt: string; w: number; h: number };

/** Fotografias reais publicadas pela Carina no Instagram. */
export const photos = {
  verde: { src: '/images/trabalhos/verde-esmeralda.jpg', alt: 'Unhas amendoadas com esmaltação em gel verde-esmeralda', w: 1080, h: 1080 },
  vermelho: { src: '/images/trabalhos/vermelho.jpg', alt: 'Unhas amendoadas longas em gel vermelho brilhante', w: 1080, h: 1169 },
  nudeRosado: { src: '/images/trabalhos/nude-rosado.jpg', alt: 'Unhas curtas amendoadas em gel nude rosado', w: 1080, h: 1080 },
  nudeAreia: { src: '/images/trabalhos/nude-areia.jpg', alt: 'Unhas em gel cor de areia, acabamento natural', w: 1080, h: 1080 },
  cromado: { src: '/images/trabalhos/cromado-azul.jpg', alt: 'Unhas quadradas com efeito cromado azul e violeta', w: 1080, h: 1440 },
  chamas: { src: '/images/trabalhos/chamas.jpg', alt: 'Unhas com arte de chamas vermelhas contornadas em dourado', w: 1080, h: 1080 },
  rose: { src: '/images/trabalhos/metalizado-rose.jpg', alt: 'Unhas nude com linhas metalizadas e uma unha em rosé cintilante', w: 1080, h: 1080 },
  francesinha: { src: '/images/trabalhos/francesinha-chocolate.jpg', alt: 'Francesinha marrom sobre base leitosa em unhas amendoadas', w: 1080, h: 1080 },
  pink: { src: '/images/trabalhos/pink-glitter.jpg', alt: 'Unhas em pink cintilante com uma unha nude e folha dourada', w: 1080, h: 1080 },
} satisfies Record<string, Photo>;

export const gallery: Photo[] = [
  photos.cromado, photos.verde, photos.chamas, photos.pink, photos.francesinha,
  photos.vermelho, photos.rose, photos.nudeAreia, photos.nudeRosado,
];

/** Foto associada a cada categoria de serviço (pré-visualização na lista). */
export const categoryPhoto: Record<string, Photo> = {
  'Alongamento e gel': photos.vermelho,
  'Esmaltação em gel': photos.verde,
  'Tradicional e spa': photos.nudeRosado,
};

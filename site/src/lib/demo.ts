/**
 * Modo demonstração: ativado no build quando o site é publicado no Netlify
 * sem DATABASE_URL (ou com NEXT_PUBLIC_DEMO_MODE=1). O banco é um PostgreSQL
 * temporário em memória, recriado a cada vez que o servidor "acorda".
 * Nada aqui é usado quando há um banco real configurado.
 */
export const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === '1';

/** Acesso ao painel da demonstração (dados fictícios e temporários). */
export const DEMO_ADMIN = {
  id: 'd3e00000-0000-4000-8000-00000000ad01',
  email: 'demo@carinaowicki.test',
  password: 'demonstracao-carina',
  name: 'Demonstração',
};

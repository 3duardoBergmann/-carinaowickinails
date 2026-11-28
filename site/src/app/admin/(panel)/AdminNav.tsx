'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from '../admin.module.css';

const links = [
  { href: '/admin', label: 'Painel' },
  { href: '/admin/agenda', label: 'Agenda' },
  { href: '/admin/reservas', label: 'Reservas' },
  { href: '/admin/reservas/nova', label: 'Nova reserva' },
  { href: '/admin/servicos', label: 'Serviços' },
  { href: '/admin/profissionais', label: 'Profissionais' },
  { href: '/admin/bloqueios', label: 'Bloqueios' },
  { href: '/admin/clientes', label: 'Clientes' },
  { href: '/admin/importar', label: 'Migração' },
  { href: '/admin/configuracoes', label: 'Configurações' },
];

export function AdminNav({ variant }: { variant: 'side' | 'bar' }) {
  const path = usePathname();
  const current = (href: string) =>
    href === '/admin'
      ? path === '/admin'
      : href === '/admin/reservas'
        ? path.startsWith('/admin/reservas') && !path.startsWith('/admin/reservas/nova')
        : path.startsWith(href);
  return (
    <nav className={variant === 'side' ? styles.nav : styles.mobileBar} aria-label="Painel">
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={current(l.href) ? 'page' : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

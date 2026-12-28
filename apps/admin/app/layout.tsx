import type { ReactNode } from 'react';
import './styles.css';

export const metadata = {
  title: 'SinVararse · Panel de administrador',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="es"><body>{children}</body></html>;
}

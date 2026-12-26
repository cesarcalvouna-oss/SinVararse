import type { ReactNode } from 'react';
import './styles.css';

export const metadata = {
  title: 'SinVararse · Afiliación de proveedores',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="es"><body>{children}</body></html>;
}

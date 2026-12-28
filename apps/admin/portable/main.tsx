import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Portal } from '../app/Portal';

declare const SUPABASE_ORIGIN: string;
declare const PUBLIC_CONFIG: string;
const logoUrl = (document.getElementById('logo') as HTMLLinkElement).href;

function PortablePanel() {
  const [key, setKey] = useState(() => atob(PUBLIC_CONFIG));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (key) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    async function connect() {
      try {
        const response = await fetch(`${SUPABASE_ORIGIN}/functions/v1/panel-config`, {
          signal: controller.signal,
          credentials: 'omit',
          redirect: 'error',
        });
        if (!response.ok) throw new Error();
        const { publishableKey } = await response.json();
        if (!publishableKey?.startsWith('sb_publishable_')) throw new Error();
        setKey(publishableKey);
      } catch {
        setFailed(true);
      } finally {
        clearTimeout(timeout);
      }
    }
    void connect();
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [attempt, key]);

  if (key) {
    return <Portal url={SUPABASE_ORIGIN} publishableKey={key}
      logo={<img src={logoUrl} alt="" width={44} height={44} />} />;
  }
  return (
    <main className="login">
      <section className="stack">
        <div className="brand">
          <img src={logoUrl} alt="" width={44} height={44} />
          <strong>Sin<span>Vararse</span></strong>
        </div>
        {failed ? (
          <>
            <p role="alert">No se pudo cargar la configuración de SinVararse. Comprueba tu conexión a internet.</p>
            <button onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Reintentar</button>
            <details>
              <summary>Configurar manualmente</summary>
              <form onSubmit={event => {
                event.preventDefault();
                const value = new FormData(event.currentTarget).get('publicKey');
                if (typeof value === 'string' && value.trim().startsWith('sb_publishable_')) setKey(value.trim());
              }}>
                <p>Usa solo la clave pública de SinVararse de Supabase → Settings → API Keys. No se guarda al cerrar.</p>
                <label>Clave pública (publishable)
                  <input name="publicKey" required pattern="\s*sb_publishable_\S+\s*" placeholder="sb_publishable_…"
                    autoCapitalize="none" autoComplete="off" spellCheck={false} />
                </label>
                <button>Continuar</button>
              </form>
            </details>
          </>
        ) : <p role="status">Conectando con SinVararse…</p>}
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<PortablePanel />);

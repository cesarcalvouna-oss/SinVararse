'use client';

import { createClient } from '@supabase/supabase-js';
import { ArrowRight, Eye, EyeOff, LockKeyhole, LogOut, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useState, type FormEvent } from 'react';
import logo from './icon.png';
import { Invitations } from './Invitations';

export function Portal({ url, publishableKey }: { url: string; publishableKey: string }) {
  const [client] = useState(() => createClient(url, publishableKey, {
    auth: { persistSession: false, detectSessionInUrl: false },
  }));
  const [admin, setAdmin] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const { data } = client.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') setAdmin('');
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get('email')).trim();
    setBusy(true);
    setError('');
    try {
      const { error } = await client.auth.signInWithPassword({ email, password: String(fields.get('password')) });
      if (error) {
        setError('No pudimos iniciar sesión. Verifica tu correo, tu contraseña y tu conexión.');
        return;
      }
      const result = await client.rpc('is_invitation_admin');
      if (result.error || result.data !== true) {
        await client.auth.signOut({ scope: 'local' });
        setError(result.error ? 'Falta verificar la configuración del panel.' : 'Esta cuenta no está autorizada para emitir invitaciones.');
        return;
      }
      form.reset();
      setVisible(false);
      setAdmin(email);
    } catch {
      setError('Revisa tu conexión y vuelve a intentarlo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <Image src={logo} unoptimized alt="" width={44} height={44} />
            <strong>Sin<span>Vararse</span></strong>
          </div>
          {admin ? (
            <button className="quiet" onClick={() => {
              setAdmin('');
              void client.auth.signOut({ scope: 'local' });
            }}><LogOut /> Cerrar sesión</button>
          ) : <div className="muted"><LockKeyhole /> Acceso privado</div>}
        </div>
      </header>
      {admin ? <Invitations client={client} /> : (
        <main className="login">
          <section>
            <div className="kicker"><ShieldCheck /> Administración</div>
            <h1>Afiliación de proveedores</h1>
            <p>Ingresa con tu cuenta de administrador para emitir y anular invitaciones de SinVararse.</p>
            <form onSubmit={login}>
              <label>Correo electrónico
                <input name="email" type="email" autoComplete="username" placeholder="tu@correo.com" required />
              </label>
              <label>Contraseña
                <span className="password">
                  <input name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required />
                  <button className="quiet" type="button" aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</button>
                </span>
              </label>
              {error && <p role="alert">{error}</p>}
              <button disabled={busy}>{busy ? 'Verificando…' : 'Iniciar sesión'} <ArrowRight /></button>
            </form>
          </section>
        </main>
      )}
    </>
  );
}

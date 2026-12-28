'use client';

import { createClient } from '@supabase/supabase-js';
import { ArrowRight, Eye, EyeOff, LockKeyhole, LogOut, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Invitations } from './Invitations';
import { Identity } from './Identity';
import { BadgeCheck, Users, Wallet, Calculator, Mail } from 'lucide-react';
import { Inbox, useUnread } from './Inbox';
import { Collections, Rates } from './Finance';

export function Portal({ url, publishableKey, logo }: { url: string; publishableKey: string; logo: ReactNode }) {
  const [client] = useState(() => createClient(url, publishableKey, {
    global: {
      fetch: (input, init) => fetch(input, {
        ...init, signal: init?.signal ?? AbortSignal.timeout(15000),
      }),
    },
    auth: { persistSession: false, detectSessionInUrl: false },
  }));
  const [admin, setAdmin] = useState('');
  const inbox = useUnread(client, admin);
  const [tab, setTab] = useState('Identidad');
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
        setError(error.code === 'invalid_credentials' ? 'Correo o contraseña de SinVararse incorrectos.'
          : error.code === 'email_not_confirmed' ? 'Confirma tu correo antes de entrar.'
          : error.status === 429 ? 'Demasiados intentos. Espera unos minutos antes de volver a entrar.'
          : 'No pudimos conectar con SinVararse. Comprueba tu conexión y vuelve a intentarlo.');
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
            {logo}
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
      {admin ? <>
        <nav aria-label="Panel de administrador">
          {Object.entries({ Identidad: BadgeCheck, Proveedores: Users, 'Tasas y precios': Calculator, Cobros: Wallet, Buzón: Mail }).map(([label, Icon]) =>
            <button key={label} aria-pressed={tab === label} className={tab === label ? '' : 'quiet'}
              onClick={() => setTab(label)}><Icon />{label}
              {label === 'Buzón' && !!inbox.count && <span className="unread" aria-live="polite">{inbox.count}</span>}
            </button>)}
        </nav>
        {tab === 'Identidad' && <Identity client={client} />}
        <div hidden={tab !== 'Proveedores'}><Invitations client={client} adminEmail={admin} /></div>
        {tab === 'Tasas y precios' && <Rates client={client} />}
        {tab === 'Cobros' && <Collections client={client} />}
        {tab === 'Buzón' && <Inbox client={client} {...inbox} />}
      </> : (
        <main className="login">
          <section>
            <div className="kicker"><ShieldCheck /> San Cristóbal · Táchira</div>
            <h1>Panel de administrador</h1>
            <p>Revisa identidades, autoriza proveedores y administra las tarifas y los cobros del día.</p>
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

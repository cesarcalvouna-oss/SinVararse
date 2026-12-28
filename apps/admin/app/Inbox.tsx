'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import { Flag, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';

type Complaint = {
  ticket: string; full_name: string | null; email: string; sent_at: string; body: string;
  service_id: string | null; service_type: 'mecanico' | 'grua' | 'traslado' | null;
};
const services = { mecanico: 'Mecánico en sitio', grua: 'Grúa o remolque', traslado: 'Auxilio anterior' };

export function useUnread(client: SupabaseClient, admin: string) {
  const [count, setCount] = useState<number>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!admin) { setCount(undefined); return; }
    let current = true;
    async function refresh() {
      if (document.hidden) return;
      const { data, error } = await client.rpc('unread_complaints');
      if (current && !error) setCount(data);
    }
    void refresh();
    const interval = window.setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      current = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [admin, client, revision]);
  return { count, refreshCount: () => setRevision(n => n + 1) };
}

export function Inbox({ client, count, refreshCount }: {
  client: SupabaseClient; count?: number; refreshCount: () => void;
}) {
  const [unread, setUnread] = useState(true);
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Complaint[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  function reload() {
    setRevision(n => n + 1);
    refreshCount();
  }
  useEffect(() => {
    let current = true;
    setError('');
    void client.rpc('complaint_inbox', { unread, page_number: page }).then(({ data, error }) => {
      if (!current) return;
      if (error) setError('No pudimos abrir el buzón. Vuelve a actualizar.');
      else if (!data.length && page > 0) setPage(page - 1);
      else setItems(data);
    });
    return () => { current = false; };
  }, [client, unread, page, revision, count]);

  async function mark(ticket: string) {
    setBusy(true);
    const { error } = await client.rpc('mark_complaint', { ticket, as_read: unread });
    if (error) setError('No se pudo cambiar el estado del reclamo.');
    else { setItems(undefined); reload(); }
    setBusy(false);
  }
  function changePage(next: number) {
    setItems(undefined);
    setPage(next);
  }
  return <main className="stack inbox">
    <div className="kicker"><Flag /> Atención al usuario</div>
    <div className="row">
      <h1>Buzón de reclamos</h1>
      <button className="quiet" onClick={reload} disabled={busy}><RefreshCw /> Actualizar</button>
    </div>
    <div className="filters">
      {[true, false].map(filter => <button key={String(filter)} aria-pressed={unread === filter}
        disabled={busy} className={unread === filter ? '' : 'quiet'}
        onClick={() => { if (unread !== filter) { setUnread(filter); changePage(0); } }}>
        {filter ? 'Nuevos' : 'Leídos'}
      </button>)}
    </div>
    {error && <p role="alert">{error}</p>}
    {!items && !error && <p>Consultando mensajes…</p>}
    {items?.length === 0 && <section>No hay reclamos {unread ? 'nuevos' : 'leídos'}.</section>}
    {items?.slice(0, 20).map(item => <section key={item.ticket} className="stack">
      <div className="row">
        <h2>{item.full_name || 'Usuario'}</h2>
        <small>{new Date(item.sent_at).toLocaleString('es-VE', { timeZone: 'America/Caracas' })}</small>
      </div>
      <p>{item.email}</p>
      <div>
        <strong>{item.service_type ? services[item.service_type] : 'Reclamo general'}</strong>
        {item.service_id && <p>Servicio: {item.service_id}</p>}
      </div>
      <p className="message">{item.body}</p>
      <div className="row">
        <small>Referencia: {item.ticket}</small>
        <button disabled={busy} onClick={() => void mark(item.ticket)}>
          {unread ? 'Marcar como leído' : 'Marcar como nuevo'}
        </button>
      </div>
    </section>)}
    <div className="row">
      {page > 0 && <button className="quiet" disabled={busy} onClick={() => changePage(page - 1)}>Anterior</button>}
      {items && items.length > 20 && <button disabled={busy} onClick={() => changePage(page + 1)}>Siguiente</button>}
    </div>
  </main>;
}

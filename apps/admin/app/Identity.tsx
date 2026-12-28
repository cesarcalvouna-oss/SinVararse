'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import { BadgeCheck, RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';

type Entry = { ticket: string; full_name: string; role: string; submitted: string };
type Photos = { card: string; portrait: string };

export function Identity({ client }: { client: SupabaseClient }) {
  const [queue, setQueue] = useState<Entry[]>();
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Entry>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  function reload() {
    setSelected(undefined);
    setRevision(n => n + 1);
  }
  useEffect(() => {
    let current = true;
    setQueue(undefined);
    setError('');
    void client.rpc('identity_queue').then(({ data, error }) => {
      if (!current) return;
      if (error) setError(error.code === 'PGRST202' ? 'Falta activar la verificación en Supabase.' : 'No pudimos consultar los pendientes.');
      else setQueue(data);
    });
    return () => { current = false; };
  }, [client, revision]);
  return <main>
    <div className="kicker"><BadgeCheck /> Seguridad de la comunidad</div>
    <div className="row"><h1>Verificar identidad</h1>
      <button className="quiet" onClick={reload}><RefreshCw /> Actualizar</button>
    </div>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    {!queue && !error && <p>Consultando solicitudes…</p>}
    {queue && <div className="reviews">
      <section>
        <h2>Pendientes · {queue.length}{queue.length === 100 && '+'}</h2>
        {!queue.length && <p className="empty">No hay identidades por revisar.</p>}
        {queue.map(entry => <button key={entry.ticket} className="entry quiet"
          aria-pressed={entry.ticket === selected?.ticket} onClick={() => { setSelected(entry); setMessage(''); }}>
          <strong>{entry.full_name}</strong>
          <small>{entry.role === 'provider' ? 'Proveedor' : 'Cliente'} · {new Date(entry.submitted).toLocaleDateString('es-VE')}</small>
        </button>)}
      </section>
      {selected ? <Comparison key={selected.ticket} client={client} entry={selected} close={() => setSelected(undefined)}
        decided={ok => { setMessage(ok ? 'Identidad aprobada.' : 'Se solicitó un nuevo envío.'); reload(); }} />
        : <section className="stack">
          <h2><BadgeCheck /> Revisión manual</h2>
          <p>Selecciona una solicitud para comparar la foto y el nombre de la cédula con la selfie y la cuenta. Si hay dudas, pide un nuevo envío.</p>
          <p>No descargues ni compartas imágenes. Se eliminan de la solicitud al decidir. Verificar identidad no autoriza a prestar servicios.</p>
        </section>}
    </div>}
  </main>;
}

function Comparison({ client, entry, close, decided }: {
  client: SupabaseClient; entry: Entry; close: () => void; decided: (approved: boolean) => void;
}) {
  const [photos, setPhotos] = useState<Photos>();
  const [loaded, setLoaded] = useState({ card: false, portrait: false });
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    void client.rpc('inspect_identity', { review_id: entry.ticket }).then(({ data, error }) => {
      if (!current) return;
      if (error || !data) setError('La solicitud no está disponible. Actualiza la lista.');
      else setPhotos(data);
    });
    const hide = () => { if (document.hidden) close(); };
    document.addEventListener('visibilitychange', hide);
    const timeout = setTimeout(close, 180000);
    return () => {
      current = false;
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [client, entry.ticket]);
  async function review(matches: boolean) {
    if (busy || !confirm(`${matches ? 'Aprobar la identidad de' : 'Pedir nuevas fotos a'} ${entry.full_name}?\nSe eliminarán las imágenes de esta solicitud.`)) return;
    setBusy(true);
    const { error } = await client.rpc('decide_identity', { review_id: entry.ticket, matches });
    if (error) { setBusy(false); setError('No se pudo confirmar la decisión. Actualiza la lista.'); }
    else decided(matches);
  }
  return <section className="stack">
    <div className="row"><h2>{entry.full_name}</h2><button className="quiet" onClick={close} aria-label="Ocultar fotos"><X /></button></div>
    {error && <p role="alert">{error}</p>}
    {!photos && !error && <p>Cargando imágenes privadas…</p>}
    {photos && <>
      <div className="columns">
        {(['card','portrait'] as const).map(key => <div key={key}>
          <small>{key === 'card' ? 'Cédula' : 'Selfie'}</small>
          <img className="evidence" alt={key === 'card' ? 'Cédula' : 'Selfie'} draggable={false}
            src={`data:image/jpeg;base64,${photos[key]}`}
            onLoad={() => setLoaded(old => ({ ...old, [key]: true }))}
            onError={() => setError('Imagen ilegible. Solicita un nuevo envío.')} />
        </div>)}
      </div>
      <label><input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
        La cédula es legible, el nombre coincide y ambas fotos muestran a la misma persona.</label>
      <button disabled={!checked || !loaded.card || !loaded.portrait || busy} onClick={() => void review(true)}>Aprobar identidad</button>
      <button className="quiet" disabled={busy} onClick={() => void review(false)}>Rechazar y pedir nuevas fotos</button>
    </>}
  </section>;
}

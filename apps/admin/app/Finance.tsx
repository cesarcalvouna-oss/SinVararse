import type { SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Calculator, CalendarDays, RefreshCw, WalletCards } from 'lucide-react';
import { money, quote, type Tariff } from '../../mobile/src/lib/money';

const prices = { annual: 'Suscripción anual', grua: 'Grúa o remolque', mecanico: 'Mecánico en sitio' };
type Field = keyof typeof prices | 'cop' | 'ves' | 'commission';
type Deposit = { id: string; customer: string; receipt: string; amount: string; currency: string; state: string; reported_at: string };
type Fee = { provider_id: string; provider: string; month: string; services: number; total_usd: string; due_usd: string };
type Props = { client: SupabaseClient };

export function Rates({ client }: Props) {
  const [tariff, setTariff] = useState<Tariff | null>();
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    void client.rpc('current_tariff').then(({ data, error }) => {
      if (!active) return;
      setError(error ? 'No pudimos cargar las tarifas. Comprueba la conexión y vuelve a intentar.' : '');
      setTariff(error ? undefined : data);
      setDraft({});
    });
    return () => { active = false; };
  }, [client, reload]);
  const value = (key: Field) => (draft[key] ?? tariff?.[key] ?? '').trim().replace(',', '.');
  const input = (key: Field, label: string, rate = false) => (
    <label key={key}>{label}
      <input inputMode="decimal" required={rate} maxLength={16} disabled={busy}
        pattern={rate ? '[0-9]{1,8}([.,][0-9]{1,6})?' : '[0-9]{1,6}([.,][0-9]{1,2})?'}
        placeholder={rate ? 'Sin separador de miles' : 'Sin fijar'}
        value={draft[key] ?? tariff?.[key]?.replace('.', ',') ?? ''}
        onChange={e => { setSaved(false); setDraft({ ...draft, [key]: e.target.value }); }} />
    </label>
  );
  const ves = value('ves'), cop = value('cop');
  const validRates = [ves, cop].every(v => /^\d{1,8}(\.\d{1,6})?$/.test(v) && Number(v) > 0);
  const preview = { ...tariff, day: '', today: '', ves, cop } as Tariff;
  async function publish(event: FormEvent) {
    event.preventDefault();
    if (busy || tariff === undefined) return;
    if (!validRates || Number(value('commission')) > 100 ||
      Object.keys(prices).some(k => value(k as Field) && Number(value(k as Field)) <= 0)) {
      setError('Usa tasas y precios positivos y una comisión entre 0 y 100 %.'); return;
    }
    if (!window.confirm(`¿Publicar hoy 1 USD = ${ves} Bs = ${cop} COP y los precios de la vista previa?`)) return;
    setBusy(true);
    setError('');
    try {
      const { data, error } = await client.rpc('admin_publish_tariff', {
        previous_id: tariff?.id ?? null, bolivars: ves, pesos: cop, yearly: value('annual') || null,
        towing: value('grua') || null, transport: null,
        mechanic: value('mecanico') || null, percent_fee: value('commission') || null,
      });
      if (error || !data) throw Error();
      setTariff(data);
      setSaved(true);
      setDraft({});
    } catch { setError('No pudimos confirmar la publicación. Recarga antes de volver a editar.'); }
    finally { setBusy(false); }
  }
  return (
    <main>
      <div className="row"><h1>Tasas y precios</h1>
        <button className="quiet" disabled={busy} onClick={() => {
          setTariff(undefined); setSaved(false); setReload(n => n + 1);
        }}><RefreshCw /> Recargar</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {tariff === undefined ? !error && <p>Consultando tasas…</p> : (
        <form className="columns" onSubmit={publish}>
          <section className="stack">
            <h2><CalendarDays /> Cambio del día</h2>
            <p>{tariff ? `${tariff.day === tariff.today ? 'Vigente' : 'Vencida'} · ${tariff.day}` : 'Aún sin publicar'} · Hora de Venezuela</p>
            <p>Escribe el valor de 1 USD. Usa coma para los decimales, sin puntos de miles.</p>
            {input('ves', 'Bolívares por dólar', true)}
            {input('cop', 'Pesos colombianos por dólar', true)}
            <h2><WalletCards /> Precios fijos en USD</h2>
            <p>Se conservan al actualizar el cambio. Vacía un precio para retirarlo.</p>
            {(Object.keys(prices) as (keyof typeof prices)[]).map(k => input(k, prices[k]))}
            {input('commission', 'Comisión por pago directo (%)')}
          </section>
          <section className="stack">
            <h2><Calculator /> Vista previa</h2>
            <p>El cliente verá estos importes una vez publicados.</p>
            {(Object.keys(prices) as (keyof typeof prices)[]).map(k => (
              <article key={k}>
                <div className="row"><strong>{prices[k]}</strong><span className="active">{value(k) ? `${quote(value(k), 'USD', 'USD', null)} USD` : 'Sin fijar'}</span></div>
                {validRates && value(k) && <p>{quote(value(k), 'USD', 'VES', preview)} Bs · {quote(value(k), 'USD', 'COP', preview)} COP</p>}
              </article>
            ))}
            <p>Comisión: {value('commission') ? `${value('commission')} %` : 'Sin fijar'}. No cambia pagos ya reportados.</p>
            <button disabled={busy}>{busy ? 'Publicando…' : 'Publicar para hoy'}</button>
            {saved && <p role="status">Tasas y precios publicados.</p>}
          </section>
        </form>
      )}
    </main>
  );
}

export function Collections({ client }: Props) {
  const [items, setItems] = useState<Deposit[]>([]);
  const [fees, setFees] = useState<Fee[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const [payments, monthly] = await Promise.all([
        client.rpc('payment_history', { administration: true }), client.rpc('monthly_fees'),
      ]);
      if (payments.error || monthly.error) throw Error();
      setItems(payments.data); setFees(monthly.data); setError('');
    } catch { setError('No se pudieron actualizar los cobros.'); }
    finally { setBusy(false); }
  }, [client]);
  useEffect(() => { void refresh(); }, [refresh]);
  async function decide(message: string, method: string, args: Record<string, unknown>) {
    if (busy || !window.confirm(message)) return;
    setBusy(true);
    try {
      const { data, error } = await client.rpc(method, args);
      if (error || data !== true) throw Error();
      await refresh();
    } catch { setError('No pudimos confirmar el cambio. Actualiza los cobros.'); }
    finally { setBusy(false); }
  }
  return (
    <main>
      <div className="row"><h1>Cobros</h1><button className="quiet" disabled={busy} onClick={refresh}><RefreshCw /> Actualizar</button></div>
      {error && <p role="alert">{error}</p>}
      <div className="columns">
        <section className="stack">
          <h2>Depósitos anuales</h2>
          <p>Verifica el depósito en el banco antes de activar el año de suscripción.</p>
          {!busy && !error && !items.length && <p>No hay depósitos reportados.</p>}
          {items.map(p => <article key={p.id}>
            <strong>{p.customer} · {money(p.amount)} {p.currency}</strong>
            <p>{new Date(p.reported_at).toLocaleString('es-VE', { timeZone: 'America/Caracas' })} · Ref. {p.receipt}</p>
            {p.state === 'pending' ? <div className="row">
              {[false, true].map(yes => <button key={String(yes)} className={yes ? '' : 'quiet'} disabled={busy}
                onClick={() => void decide(`¿${yes ? 'Confirmar' : 'Rechazar'} el depósito de ${p.customer} por ${p.amount} ${p.currency}?`,
                  'review_payment', { payment_id: p.id, received: yes })}>{yes ? 'Confirmar depósito' : 'Rechazar'}</button>)}
            </div> : <small>{p.state === 'confirmed' ? 'Confirmado' : 'Rechazado'}</small>}
          </article>)}
        </section>
        <section className="stack">
          <h2>Comisiones mensuales</h2>
          <p>Solo pagos directos confirmados por el proveedor. Los saldos están en USD.</p>
          {!busy && !error && !fees.length && <p>No hay comisiones registradas.</p>}
          {fees.map(f => <article key={f.provider_id + f.month}>
            <strong>{f.provider} · {f.month}</strong>
            <p>{f.services} servicios · {money(f.total_usd)} USD recibidos</p>
            <p>Saldo: {money(f.due_usd)} USD</p>
            {Number(f.due_usd) > 0 && <button disabled={busy} onClick={() => void decide(
              `¿Recibiste la comisión de ${f.provider} por ${f.due_usd} USD de ${f.month}?`,
              'admin_settle_fees', { provider: f.provider_id, period: f.month, expected_usd: f.due_usd })}>Confirmar comisión recibida</button>}
          </article>)}
        </section>
      </div>
    </main>
  );
}

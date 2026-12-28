import type { SupabaseClient } from '@supabase/supabase-js';
import { Ban, Check, Copy, KeyRound, RefreshCw, Search, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

type Candidate = {
  id: string;
  full_name: string | null;
  email: string;
  phone_whatsapp: string | null;
  has_invitation: boolean;
};
type Invitation = Pick<Candidate, 'id' | 'full_name' | 'email'> & {
  issued_at: string;
  expires_at: string;
  status: 'active' | 'expired' | 'used';
};
const statusLabels = { active: 'Vigente', expired: 'Vencida', used: 'Usada' };
const dateFormat = new Intl.DateTimeFormat('es-VE', {
  timeZone: 'America/Caracas', dateStyle: 'medium', timeStyle: 'short',
});

export function Invitations({ client, adminEmail }: { client: SupabaseClient; adminEmail: string }) {
  const [email, setEmail] = useState('');
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [recent, setRecent] = useState<Invitation[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [listMessage, setListMessage] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const version = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++version.current;
    setLoading(true);
    setListMessage('');
    const { data, error } = await client.rpc('admin_recent_invitations');
    if (current !== version.current) return;
    setLoading(false);
    setRecent(data ?? []);
    if (error) setListMessage(error.code === 'PGRST202'
      ? 'Falta instalar las funciones del panel en Supabase.'
      : 'No se pudieron consultar las invitaciones. Verifica tu acceso y conexión.');
  }, [client]);

  useEffect(() => { void refresh(); }, [refresh]);

  function reset() {
    setCode('');
    setCopyStatus('');
    setCandidate(null);
    setEmail('');
    setMessage('');
  }

  async function lookup(event: FormEvent) {
    event.preventDefault();
    if (email.trim().toLowerCase() === adminEmail.toLowerCase()) {
      setMessage('No puedes invitarte a ti mismo. Para probar la afiliación, registra y confirma otro correo en la app móvil.');
      return;
    }
    setBusy(true);
    setMessage('');
    const { data, error } = await client.rpc('admin_provider_candidate', { candidate_email: email.trim() });
    if (error) setMessage('No se pudo consultar el correo. Verifica el acceso al panel.');
    else if (data?.length !== 1) setMessage('No hay una cuenta disponible. Verifica el correo y que sea un cliente o proveedor pendiente con correo confirmado.');
    else setCandidate(data[0]);
    setBusy(false);
  }

  async function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!candidate || busy) return;
    const fields = new FormData(event.currentTarget);
    const services = fields.getAll('services');
    const vehicles = fields.getAll('vehicles');
    if (!services.length || !vehicles.length) {
      setMessage('Selecciona al menos un servicio y un vehículo.');
      return;
    }
    setBusy(true);
    setMessage('');
    const crane = services.includes('grua') && fields.has('crane');
    const { data, error } = await client.rpc(crane ? 'admin_issue_crane_invitation' : 'admin_issue_invitation', {
      candidate_id: candidate.id, candidate_email: candidate.email, services, vehicles,
      interview_passed: fields.has('interview'), practical_test_passed: fields.has('test'),
    });
    if (error || !data) setMessage('No se pudo confirmar la emisión. Actualiza la lista antes de intentarlo de nuevo.');
    else setCode(data);
    setBusy(false);
    void refresh();
  }

  async function revoke(item: Invitation) {
    if (!window.confirm(`¿Anular la invitación de ${item.email}?`)) return;
    setBusy(true);
    const { data, error } = await client.rpc('admin_revoke_invitation', { candidate_id: item.id, issued: item.issued_at });
    if (candidate?.id === item.id) reset();
    await refresh();
    if (error || !data) setListMessage('No se pudo anular. Comprueba si cambió el estado de la invitación.');
    setBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus('Código copiado');
    } catch {
      setCopyStatus('Selecciona el código y cópialo manualmente.');
    }
  }

  return (
    <main>
      <div className="kicker">Panel de administrador</div>
      <h1>Invitaciones de proveedores</h1>
      <div className="columns">
        <section>
          {!candidate ? (
            <form onSubmit={lookup}>
              <h2><UserCheck /> Nueva invitación</h2>
              <p>Busca el correo confirmado del aspirante. Debe ser distinto del que usas para administrar el panel.</p>
              <label>Correo del aspirante
                <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                  required disabled={busy} placeholder="aspirante@correo.com" autoComplete="off" />
              </label>
              <button disabled={busy}><Search /> Buscar cuenta</button>
            </form>
          ) : code ? (
            <div className="stack">
              <h2><Check /> Invitación generada</h2>
              <p>Entrega este código en privado a <strong>{candidate.email}</strong>. Solo se muestra ahora.</p>
              <code>{code}</code>
              <button onClick={copy}><Copy /> Copiar código</button>
              <div role="status">{copyStatus}</div>
              <p>Válido por 48 horas y para un solo uso. En la app: Mi cuenta → Afiliarme como proveedor.</p>
              <button className="quiet" onClick={reset}>Terminar y ocultar código</button>
            </div>
          ) : (
            <form onSubmit={issue}>
              <h2>{candidate.full_name || 'Aspirante'}</h2>
              <p>{candidate.email}<br />{candidate.phone_whatsapp}</p>
              <fieldset disabled={busy}>
                <legend>Servicios aprobados</legend>
                {Object.entries({ grua: 'Grúa o remolque', mecanico: 'Mecánico en sitio' }).map(([key, label]) =>
                  <label key={key}><input type="checkbox" name="services" value={key} />{label}</label>)}
              </fieldset>
              <fieldset disabled={busy}>
                <legend>Vehículos para todos esos servicios</legend>
                {['Bicicleta', 'Moto', 'Carro', 'Camioneta', 'Camión'].map(label =>
                  <label key={label}><input type="checkbox" name="vehicles" value={label.toLowerCase().replace('ó', 'o')} />{label}</label>)}
              </fieldset>
              <label><input type="checkbox" name="crane" disabled={busy} />Verifiqué la grúa especializada y su capacidad para todos los vehículos seleccionados.</label>
              <p>Sin esta verificación, el remolque se limita a vehículos ligeros con ruedas libres. No se autoriza transporte de pasajeros.</p>
              <label><input type="checkbox" name="interview" required disabled={busy} />Verifiqué la identidad y aprobó la entrevista.</label>
              <label><input type="checkbox" name="test" required disabled={busy} />Aprobó la prueba presencial.</label>
              <p>El código vence en 48 horas. Generarlo anula cualquier código anterior.</p>
              <button disabled={busy}><KeyRound /> {candidate.has_invitation ? 'Reemplazar código' : 'Generar código'}</button>
              <button type="button" className="quiet" disabled={busy} onClick={reset}>Cancelar</button>
            </form>
          )}
          {message && <p role="alert">{message}</p>}
        </section>
        <section>
          <div className="row">
            <h2>Invitaciones recientes</h2>
            <button className="quiet" aria-label="Actualizar invitaciones" onClick={refresh} disabled={loading || busy}><RefreshCw /></button>
          </div>
          <p>Últimas 20 cuentas · Hora de Venezuela</p>
          {listMessage && <p role="alert">{listMessage}</p>}
          {!recent.length && !listMessage && <p className="empty">{loading ? 'Consultando…' : 'Aún no hay invitaciones.'}</p>}
          {recent.map(item => (
            <article key={item.id}>
              <div className="row">
                <strong>{item.full_name || item.email}</strong>
                <span className={item.status}>{statusLabels[item.status]}</span>
              </div>
              {item.full_name && <p>{item.email}</p>}
              <div className="row">
                <small>{item.status === 'active' ? 'Vence ' : 'Emitida '}
                  {dateFormat.format(new Date(item.status === 'active' ? item.expires_at : item.issued_at))}
                </small>
                {item.status === 'active' &&
                  <button className="quiet" disabled={busy} onClick={() => void revoke(item)}><Ban /> Anular</button>}
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}

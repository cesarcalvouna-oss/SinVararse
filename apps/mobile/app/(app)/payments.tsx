import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { ActionButton } from '../../src/components/ActionButton';
import { CurrencyPicker, Prices, useTariff } from '../../src/components/Prices';
import { glass, Heading, Page } from '../../src/components/Surface';
import { useSession } from '../../src/lib/auth';
import { money, quote, type Currency, type Tariff } from '../../src/lib/money';
import { supabase } from '../../src/lib/supabase';
import { color } from '../../src/lib/theme';
import { serviceLabels, type ServiceType } from '../../src/lib/types';

type Payment = {
  id: string; service_id: string | null; customer: string; receipt: string; amount: string; currency: Currency;
  state: 'pending' | 'confirmed' | 'rejected'; valid_until: string | null;
};
type Job = { id: string; service_type: ServiceType; pickup_reference: string };
type Fee = { month: string; total_usd: string; due_usd: string; provider_id: string };
const status = { pending: 'Por confirmar', confirmed: 'Confirmado', rejected: 'Rechazado' };

export default function Payments() {
  const id = useSession()?.user.id;
  const { tariff, reload } = useTariff();
  const [input, setInput] = useState('1');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [history, setHistory] = useState<Payment[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [fees, setFees] = useState<Fee[]>([]);
  const [role, setRole] = useState<string>();
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const refresh = () => { reload(); setRevision(n => n + 1); };

  useFocusEffect(useCallback(() => {
    if (!id || !supabase) return;
    let active = true;
    const client = supabase;
    async function load() {
      try {
        const [profile, payments, owner] = await Promise.all([
          client.from('profiles').select('role').eq('id', id).single(),
          client.rpc('payment_history'),
          client.rpc('is_invitation_admin'),
        ]);
        if (!active) return;
        if (profile.error || payments.error || owner.error) throw Error();
        setAdmin(owner.data === true);
        const provider = profile.data.role === 'provider';
        const result = provider ? await client.rpc('monthly_fees') :
          await client.from('service_requests').select('id,service_type,pickup_reference')
            .eq('client_id', id!).eq('status', 'completed').order('updated_at', { ascending: false }).limit(20);
        if (!active) return;
        if (result.error) throw Error();
        if (provider) setFees(result.data.filter((fee: Fee) => fee.provider_id === id));
        else setJobs(result.data);
        setHistory(payments.data);
        setRole(profile.data.role);
        setError('');
      } catch {
        if (active) setError('No pudimos consultar tus pagos. Revisa tu conexión.');
      }
    }
    void load();
    return () => { active = false; };
  }, [id, revision]));

  async function review(payment: Payment, received: boolean) {
    if (!supabase || busy) return;
    setBusy(true);
    try {
      const result = await supabase.rpc('review_payment', { payment_id: payment.id, received });
      if (!result.data || result.error) throw Error();
      refresh();
    } catch { Alert.alert('No pudimos confirmar el cambio. Actualiza tus pagos.'); }
    finally { setBusy(false); }
  }

  const annual = history.find(p => !p.service_id && (p.state === 'pending' ||
    (p.valid_until && Date.parse(p.valid_until) > Date.now())));
  return (
    <Page>
      <Heading title="Pagos y tarifas" label="SinVararse" icon="shield" />
      <View style={glass.card}>
        <Text style={glass.kicker}>Calculadora de cambio</Text>
        <CurrencyPicker value={currency} onSelect={setCurrency} />
        <TextInput accessibilityLabel="Monto para convertir" style={glass.input} keyboardType="decimal-pad"
          selectTextOnFocus value={input} maxLength={17} onChangeText={setInput} />
        <Prices amount={input} from={currency} tariff={tariff} />
        {quote(input, currency, currency, tariff ?? null) === '—' &&
          <Text style={glass.error}>Escribe un monto sin separadores de miles y hasta dos decimales.</Text>}
      </View>
      {error && <Text style={glass.error}>{error}</Text>}
      <ActionButton title="Actualizar tasas y pagos" onPress={refresh} />
      {role === 'client' && !error && (
        <>
          <View style={glass.card}>
            <Text style={glass.kicker}>Depósito a SinVararse</Text>
            <Text style={glass.title}>Suscripción anual</Text>
            {admin ? <Text style={glass.body}>Usa otra cuenta para suscribirte. No puedes aprobar tu propio depósito.</Text>
              : annual ? <Text style={glass.body}>{annual.valid_until ?
              `Vigente hasta ${new Date(annual.valid_until).toLocaleDateString('es-VE')}` : 'Tu depósito está en revisión.'}</Text>
              : <Report tariff={tariff} refresh={refresh} />}
          </View>
          <Text style={glass.label}>Pagos directos al proveedor</Text>
          {!jobs.length && <Text style={glass.body}>Aquí podrás reportar un pago cuando finalice el servicio.</Text>}
          {jobs.filter(job => !history.some(p => p.service_id === job.id && p.state !== 'rejected')).map(job => (
            <View key={job.id} style={glass.card}>
              <Text style={glass.label}>{serviceLabels[job.service_type]} · {job.pickup_reference}</Text>
              <Report job={job} tariff={tariff} refresh={refresh} />
            </View>
          ))}
        </>
      )}
      {role === 'provider' && (
        <View style={glass.card}>
          <Text style={glass.kicker}>Comisiones mensuales</Text>
          <Text style={glass.body}>{tariff?.commission ? `Porcentaje actual: ${tariff.commission} %` : 'Porcentaje por definir'}</Text>
          {!fees.length && <Text style={glass.body}>Aún no hay cobros confirmados.</Text>}
          {fees.map(fee => <View key={fee.month}>
            <Text style={glass.body}>{fee.month} · Cobrado: {money(fee.total_usd)} USD</Text>
            <Text style={glass.label}>Por pagar: {money(fee.due_usd)} USD</Text>
          </View>)}
        </View>
      )}
      {!!history.length && <Text style={glass.kicker}>Movimientos recientes</Text>}
      {history.map(p => (
        <View key={p.id} style={glass.card}>
          <Text style={glass.label}>{p.service_id ? 'Servicio' : 'Suscripción'} · {money(p.amount)} {p.currency}</Text>
          <Text style={glass.body}>{status[p.state]} · {p.receipt}</Text>
          {role === 'provider' && p.service_id && p.state === 'pending' && <>
            <Text style={glass.body}>{p.customer}</Text>
            <ActionButton disabled={busy} title="Revisar pago" onPress={() =>
              Alert.alert('¿Recibiste el pago?', `${money(p.amount)} ${p.currency} · ${p.receipt}`, [
                { text: 'Volver', style: 'cancel' }, { text: 'Rechazar', onPress: () => void review(p, false) },
                { text: 'Recibido', onPress: () => void review(p, true) },
              ])} />
          </>}
        </View>
      ))}
    </Page>
  );
}

function Report({ job, tariff, refresh }: { job?: Job; tariff?: Tariff | null; refresh: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [currency, setCurrency] = useState<Currency>('USD');
  const [receipt, setReceipt] = useState('');
  const [busy, setBusy] = useState(false);
  const price = tariff?.[job?.service_type ?? 'annual'];
  if (!price || !tariff) return <Text style={glass.body}>Precio pendiente de publicación.</Text>;
  const stale = tariff.day !== tariff.today;
  const code = stale ? 'USD' : currency;
  const amount = quote(price, 'USD', code, tariff);
  async function send() {
    if (!supabase || !tariff || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('report_payment', {
        tariff: tariff.id, service_id: job?.id ?? null, paid_in: code, reference_code: receipt.trim(),
      });
      if (error) throw error;
      setExpanded(false);
      Alert.alert('Pago reportado', 'Falta confirmar la recepción del dinero.');
    } catch { Alert.alert('No se pudo confirmar el reporte. Revisa los movimientos y la tarifa.'); }
    finally { setBusy(false); refresh(); }
  }
  return (
    <>
      <Prices amount={price} tariff={tariff} />
      {job && tariff.commission === null ? <Text style={glass.body}>Cobro pendiente de configuración.</Text> :
        <ActionButton disabled={busy} title={expanded ? 'Cancelar' : 'Reportar pago realizado'} onPress={() => setExpanded(!expanded)} />}
      {expanded && <>
        <Text style={glass.body}>No se transferirá dinero. Reporta solo si ya pagaste el importe indicado.</Text>
        <CurrencyPicker value={code} onSelect={setCurrency} usdOnly={stale} />
        <TextInput style={glass.input} maxLength={80} placeholderTextColor={color.muted} value={receipt}
          placeholder="Referencia o recibo" onChangeText={setReceipt} />
        <ActionButton variant="primary" disabled={busy || receipt.trim().length < 3 || amount === '0,00'}
          title={`Reportar ${amount} ${code}`} onPress={() => Alert.alert('Confirmar reporte', `${amount} ${code} · ${receipt.trim()}`,
            [{ text: 'Volver', style: 'cancel' }, { text: 'Reportar', onPress: () => void send() }])} />
      </>}
    </>
  );
}

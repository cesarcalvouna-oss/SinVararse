import { Alert } from '../../../../src/lib/alerts';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Page, Heading, glass } from '../../../../src/components/Surface';
import { ActionButton } from '../../../../src/components/ActionButton';
import { useSession } from '../../../../src/lib/auth';
import { useAssistance } from '../../../../src/lib/assistance';
import { webPermission, enableWebReminder } from '../../../../src/lib/reminder';
import { callPhone, openWhatsApp } from '../../../../src/lib/externalLinks';
import { createRefreshQueue } from '../../../../src/lib/refreshQueue';
import { realtimeFallback } from '../../../../src/lib/realtimeFallback';
import { supabase } from '../../../../src/lib/supabase';
import { color } from '../../../../src/lib/theme';
import { serviceLabels, statusLabels, type Profile, type RequestStatus, type Review, type ServiceRequest } from '../../../../src/lib/types';

const steps: RequestStatus[] = ['open', 'accepted', 'on_the_way', 'arrived', 'completed'];
type ProviderContact = Pick<Profile, 'full_name' | 'phone_whatsapp'>;

export default function TrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const clientId = useSession()?.user.id;
  if (!clientId || typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return <View style={styles.container}><Text style={styles.text}>Solicitud no válida.</Text></View>;
  }
  return <RequestTracking key={`${clientId}:${id}`} id={id} clientId={clientId} />;
}

function RequestTracking({ id, clientId }: { id: string; clientId: string }) {
  const router = useRouter();
  const { started, finished } = useAssistance();
  const [offer, setOffer] = useState(() => webPermission() === 'default');
  const [request, setRequest] = useState<ServiceRequest | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(false);
  const [revision, setRevision] = useState(0);
  const [cancelling, setCancelling] = useState(false);

  async function cancelOpenRequest() {
    if (!supabase || cancelling) return;
    setCancelling(true);
    try {
      const { data, error } = await supabase.rpc('cancel_open_request', { request_uuid: id });
      if (error) throw error;
      if (!data) Alert.alert('La solicitud ya no está abierta', 'Revisa su estado actual.');
      else finished(id);
    } catch {
      Alert.alert('No pudimos confirmar la cancelación', 'Comprueba el seguimiento antes de volver a intentar.');
    } finally {
      setCancelling(false);
      setRevision(n => n + 1);
    }
  }

  useFocusEffect(useCallback(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;

    const updates = createRefreshQueue(async () => {
      try {
        const { data, error: queryError } = await client
          .from('service_requests').select('*').eq('id', id).eq('client_id', clientId)
          .abortSignal(AbortSignal.timeout(12000)).maybeSingle<ServiceRequest>();
        if (!active) return;
        setError(Boolean(queryError));
        if (!queryError) {
          setRequest(data);
          if (!data || data.status === 'completed' || data.status === 'cancelled') finished(id);
          else started(id);
        }
      } catch {
        if (active) setError(true);
      }
    });

    const fallback = realtimeFallback(updates.refresh);
    const channel = client.channel(`client-request:${id}:${revision}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'service_requests', filter: `id=eq.${id}`,
      }, () => { void updates.refresh(); })
      .subscribe((status) => {
        if (!active) return;
        fallback.status(status);
        setOffline(status !== 'SUBSCRIBED');
      });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void updates.refresh();
    });
    void updates.refresh();
    return () => {
      active = false;
      fallback.stop();
      updates.stop();
      appState.remove();
      void client.removeChannel(channel).catch(() => undefined);
    };
  }, [clientId, id, revision, started, finished]));

  const currentStep = request ? steps.indexOf(request.status) : -1;
  return (
    <Page>
      {!router.canGoBack() && <ActionButton title="Volver a Inicio" onPress={() => router.replace('/(app)/home')} />}
      {request === undefined && !error && <ActivityIndicator accessibilityLabel="Cargando solicitud" color={color.gold} />}
      {request === null && !error && <Text style={styles.text}>No encontramos esta solicitud.</Text>}
      {error && <Text style={styles.error}>No pudimos actualizar la solicitud.</Text>}
      {offline && <Text style={styles.error}>Sin conexión en tiempo real. Reintentamos cada 30 segundos.</Text>}
      {(error || offline) && <ActionButton title="Actualizar seguimiento" onPress={() => setRevision((n) => n + 1)} />}
      {request && (
        <>
          <Heading label={serviceLabels[request.service_type]} title={statusLabels[request.status]} icon={request.service_type} />
          {offer && request.status !== 'completed' && request.status !== 'cancelled' &&
            <ActionButton title="Avisarme al salir de la pestaña" onPress={async () => {
              setOffer(false);
              if (!await enableWebReminder()) Alert.alert('No se activaron los avisos', 'Puedes volver al seguimiento desde Inicio.');
            }} />}
          {request.towing_recommended && request.status === 'completed' && (
            <View style={glass.card}>
              <Text style={glass.label}>El mecánico recomienda una grúa</Text>
              <Text style={glass.body}>La visita terminó. Si sigues en {request.pickup_reference}, puedes preparar otra solicitud desde ese punto. La grúa es un servicio aparte.</Text>
              <ActionButton title="Preparar solicitud de grúa" variant="primary" onPress={() => router.push({
                pathname: '/(app)/client/request',
                params: { service: 'grua', lat: String(request.pickup_lat), lng: String(request.pickup_lng), vehicle: request.vehicle_type },
              })} />
            </View>
          )}
          {request.status === 'cancelled' ? (
            <Text style={styles.error}>Esta solicitud fue cancelada.</Text>
          ) : (
            <View style={styles.card}>
              <Text style={glass.kicker}>Punto de encuentro</Text>
              <Text style={glass.label}>{request.pickup_reference}</Text>
              <View style={styles.progress}>
                {steps.map((status, index) => (
                  <View key={status} style={[styles.segment, index <= currentStep && styles.covered]} />
                ))}
              </View>
              {steps.map((status, index) => (
                <View key={status} style={glass.row}>
                  <View style={[styles.stage, index < currentStep && styles.done, index === currentStep && glass.selected]}>
                    <Text style={index === currentStep ? styles.currentStep : styles.step}>{index < currentStep ? '✓' : index + 1}</Text>
                  </View>
                  <Text style={[styles.step, index < currentStep && styles.doneStep, index === currentStep && styles.currentStep]}>
                    {statusLabels[status]}
                  </Text>
                </View>
              ))}
            </View>
          )}
          {request.status === 'open' && (
            <ActionButton
              title={cancelling ? 'Cancelando…' : 'Cancelar solicitud'}
              disabled={cancelling}
              onPress={() => Alert.alert('¿Cancelar solicitud?', 'Dejaremos de buscar un proveedor.', [
                { text: 'Seguir buscando', style: 'cancel' },
                { text: 'Cancelar solicitud', style: 'destructive', onPress: () => void cancelOpenRequest() },
              ])}
            />
          )}
          {request.provider_id && <ContactCard key={`${request.provider_id}:${revision}`} request={request} />}
          {request.status === 'completed' && request.provider_id && (
            <ReviewCard key={request.provider_id} request={request} providerId={request.provider_id} />
          )}
        </>
      )}
    </Page>
  );
}

function ContactCard({ request }: { request: ServiceRequest }) {
  const [contact, setContact] = useState<ProviderContact | null | undefined>(undefined);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const { id } = request;

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    async function loadContact() {
      setLoadError(false);
      try {
        const { data, error } = await client.rpc('request_provider_contact', { request_uuid: id }).maybeSingle<ProviderContact>();
        if (active && !error) setContact(data);
        if (active && error) setLoadError(true);
      } catch {
        if (active) setLoadError(true);
      }
    }
    void loadContact();
    return () => { active = false; };
  }, [id, reload]);

  const phone = contact?.phone_whatsapp;
  const point = { latitude: request.pickup_lat, longitude: request.pickup_lng };
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Proveedor asignado</Text>
      {contact === undefined && !loadError && <Text style={styles.text}>Cargando contacto…</Text>}
      {contact?.full_name && <Text style={styles.text}>{contact.full_name}</Text>}
      {loadError && <ActionButton title="Reintentar cargar contacto" onPress={() => setReload((n) => n + 1)} />}
      {contact !== undefined && !phone && !loadError && <Text style={styles.text}>No hay teléfono disponible.</Text>}
      {phone && (
        <>
          <ActionButton title="WhatsApp" onPress={() => void openWhatsApp(point, phone).catch(showContactError)} />
          <ActionButton title="Llamar" onPress={() => void callPhone(phone).catch(showContactError)} />
        </>
      )}
    </View>
  );
}

function showContactError() {
  Alert.alert('No se pudo abrir la aplicación de contacto');
}

function ReviewCard({ request, providerId }: { request: ServiceRequest; providerId: string }) {
  const [receipt, setReceipt] = useState<boolean | undefined>(undefined);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { id, client_id: clientId } = request;
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    async function loadReceipt() {
      setError(null);
      try {
        const { data, error: queryError } = await client.from('reviews').select('request_id')
          .eq('request_id', id).maybeSingle<Pick<Review, 'request_id'>>();
        if (queryError) throw queryError;
        if (active) setReceipt(Boolean(data));
      } catch {
        if (active) setError('No pudimos comprobar si ya calificaste el servicio.');
      }
    }
    void loadReceipt();
    return () => { active = false; };
  }, [id, retry]);

  async function submit() {
    if (!supabase || saving) return;
    if (rating < 1 || rating > 5) {
      setError('Selecciona de 1 a 5 estrellas.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { error: insertError } = await supabase.from('reviews').insert({
        request_id: id, client_id: clientId, provider_id: providerId, rating, comment: comment.trim() || null,
      });
      if (insertError && insertError.code !== '23505') throw insertError;
      setReceipt(true);
    } catch {
      setError('No pudimos enviar tu calificación. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Califica el servicio</Text>
      {receipt === true && <Text style={styles.doneStep}>Tu calificación ya se registró. ¡Gracias!</Text>}
      {receipt === undefined && !error && <ActivityIndicator accessibilityLabel="Comprobando calificación" color={color.gold} />}
      {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {receipt === undefined && error && <ActionButton title="Reintentar" onPress={() => setRetry((n) => n + 1)} />}
      {receipt === false && (
        <>
          <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel="Estrellas">
            {[1, 2, 3, 4, 5].map((value) => (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={`${value} ${value === 1 ? 'estrella' : 'estrellas'}`}
                accessibilityState={{ checked: value === rating, disabled: saving }}
                disabled={saving}
                onPress={() => setRating(value)}
                style={styles.starButton}
              >
                <Text style={[styles.star, value <= rating && styles.selectedStar]}>{value <= rating ? '★' : '☆'}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Comentario opcional"
            editable={!saving}
            keyboardAppearance="dark"
            maxLength={300}
            multiline
            onChangeText={setComment}
            placeholder="Comentario opcional"
            placeholderTextColor={color.muted}
            selectionColor={color.goldSoft}
            style={styles.input}
            value={comment}
          />
          <ActionButton variant="primary" title={saving ? 'Enviando…' : 'Enviar calificación'} disabled={saving} onPress={() => void submit()} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: color.canvas, padding: 20, gap: 12 },
  card: glass.card,
  progress: { flexDirection: 'row', gap: 5, marginVertical: 6 },
  segment: { height: 5, flex: 1, backgroundColor: '#E3F2FF24', borderRadius: 4 },
  covered: { backgroundColor: '#FFB524' },
  stage: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#86B6F63B', borderRadius: 16 },
  done: { backgroundColor: '#10B98147' },
  heading: { color: color.text, fontSize: 18, fontWeight: '700' },
  text: { color: color.secondary, fontSize: 16 },
  step: { color: color.muted, fontSize: 16 },
  doneStep: { color: color.success, fontSize: 16 },
  currentStep: { color: color.goldSoft, fontWeight: '700' },
  error: { color: color.danger, fontSize: 16 },
  stars: { flexDirection: 'row', flexWrap: 'wrap' },
  starButton: { padding: 6, minWidth: 44, minHeight: 44, alignItems: 'center' },
  star: { color: color.muted, fontSize: 30 },
  selectedStar: { color: color.gold },
  input: {
    borderColor: color.border, backgroundColor: color.field, color: color.text,
    borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 60, textAlignVertical: 'top',
  },
});

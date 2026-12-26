import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Button, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSession } from '../../../../src/lib/auth';
import { callPhone, openWhatsApp } from '../../../../src/lib/externalLinks';
import { supabase } from '../../../../src/lib/supabase';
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
  const [request, setRequest] = useState<ServiceRequest | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(false);
  const [revision, setRevision] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    let latest = 0;

    async function load() {
      const version = ++latest;
      try {
        const { data, error: queryError } = await client
          .from('service_requests').select('*').eq('id', id).eq('client_id', clientId).maybeSingle<ServiceRequest>();
        if (!active || version !== latest) return;
        setError(Boolean(queryError));
        if (!queryError) setRequest(data);
      } catch {
        if (active && version === latest) setError(true);
      }
    }

    const channel = client.channel(`client-request:${id}:${revision}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'service_requests', filter: `id=eq.${id}`,
      }, () => { void load(); })
      .subscribe((status) => {
        if (!active) return;
        if (status === 'SUBSCRIBED') {
          setOffline(false);
          void load();
        } else {
          setOffline(true);
        }
      });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    void load();
    return () => {
      active = false;
      appState.remove();
      void client.removeChannel(channel);
    };
  }, [clientId, id, revision]));

  const currentStep = request ? steps.indexOf(request.status) : -1;
  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {request === undefined && !error && <ActivityIndicator accessibilityLabel="Cargando solicitud" />}
      {request === null && !error && <Text style={styles.text}>No encontramos esta solicitud.</Text>}
      {error && <Text style={styles.error}>No pudimos actualizar la solicitud.</Text>}
      {offline && <Text style={styles.error}>Se perdió la conexión en tiempo real. Puedes actualizar manualmente.</Text>}
      {(error || offline) && <Button title="Actualizar seguimiento" onPress={() => setRevision((n) => n + 1)} />}
      {request && (
        <>
          <Text style={styles.title}>{serviceLabels[request.service_type]} · {statusLabels[request.status]}</Text>
          <Text style={styles.text}>{request.pickup_reference}</Text>
          {request.status === 'cancelled' ? (
            <Text style={styles.error}>Esta solicitud fue cancelada.</Text>
          ) : (
            <View style={styles.card}>
              {steps.map((status, index) => (
                <Text key={status} style={index === currentStep ? styles.currentStep : styles.text}>
                  {index < currentStep ? '✓ ' : index === currentStep ? '● ' : '○ '}{statusLabels[status]}
                </Text>
              ))}
            </View>
          )}
          {request.provider_id && <ContactCard key={`${request.provider_id}:${revision}`} request={request} />}
          {request.status === 'completed' && request.provider_id && (
            <ReviewCard key={request.provider_id} request={request} providerId={request.provider_id} />
          )}
        </>
      )}
    </ScrollView>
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
      {loadError && <Button title="Reintentar cargar contacto" onPress={() => setReload((n) => n + 1)} />}
      {contact !== undefined && !phone && !loadError && <Text style={styles.text}>No hay teléfono disponible.</Text>}
      {phone && (
        <>
          <Button title="WhatsApp" onPress={() => void openWhatsApp(point, phone).catch(showContactError)} />
          <Button title="Llamar" onPress={() => void callPhone(phone).catch(showContactError)} />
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
      {receipt === true && <Text style={styles.text}>Tu calificación ya se registró. ¡Gracias!</Text>}
      {receipt === undefined && !error && <ActivityIndicator accessibilityLabel="Comprobando calificación" />}
      {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {receipt === undefined && error && <Button title="Reintentar" onPress={() => setRetry((n) => n + 1)} />}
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
                <Text style={styles.star}>{value <= rating ? '★' : '☆'}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Comentario opcional"
            editable={!saving}
            maxLength={300}
            multiline
            onChangeText={setComment}
            placeholder="Comentario opcional"
            style={styles.input}
            value={comment}
          />
          <Button title={saving ? 'Enviando…' : 'Enviar calificación'} disabled={saving} onPress={() => void submit()} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#fff', padding: 20, gap: 12 },
  card: { borderWidth: 1, borderColor: '#758398', borderRadius: 8, padding: 12, gap: 8 },
  title: { color: '#142238', fontSize: 24, fontWeight: '700' },
  heading: { color: '#142238', fontSize: 18, fontWeight: '700' },
  text: { color: '#142238', fontSize: 16 },
  currentStep: { color: '#175caa', fontSize: 16, fontWeight: '700' },
  error: { color: '#9d2121', fontSize: 16 },
  stars: { flexDirection: 'row', flexWrap: 'wrap' },
  starButton: { padding: 6, minWidth: 44, minHeight: 44, alignItems: 'center' },
  star: { color: '#175caa', fontSize: 30 },
  input: { borderColor: '#758398', borderWidth: 1, borderRadius: 8, padding: 10, minHeight: 60, textAlignVertical: 'top' },
});

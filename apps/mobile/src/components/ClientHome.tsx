import { Alert } from '../lib/alerts';
import * as Location from 'expo-location';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { PickupMap } from './PickupMap';
import { glass, Heading, Page } from './Surface';
import { openGoogleMaps, openWhatsApp, type Coordinates } from '../lib/externalLinks';
import { supabase } from '../lib/supabase';
import { color } from '../lib/theme';
import { serviceLabels, statusLabels, type ServiceRequest, type ServiceType } from '../lib/types';
import { ActionButton } from './ActionButton';

const activeStatuses = ['open', 'accepted', 'on_the_way', 'arrived'];
type RequestSummary = Pick<ServiceRequest, 'id' | 'status' | 'service_type'>;

type Props = { userId: string; service: ServiceType | null; verified: boolean };

export function ClientHome({ userId, service, verified }: Props) {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const [pin, setPin] = useState<Coordinates | null>(null);
  const [gpsAttempt, setGpsAttempt] = useState(0);
  const [gpsFailed, setGpsFailed] = useState(false);
  const [locationMessage, setLocationMessage] = useState('Buscando tu ubicación… También puedes tocar el mapa.');
  const [requests, setRequests] = useState<RequestSummary[]>([]);
  const [requestsError, setRequestsError] = useState(false);
  const movedPin = useRef(false);

  function movePin(coordinates: Coordinates) {
    movedPin.current = true;
    setGpsFailed(false);
    setPin(coordinates);
    setLocationMessage('Punto seleccionado. Toca otro lugar para mover el pin.');
  }

  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    function fail(message: string) {
      if (!active || movedPin.current) return;
      active = false;
      setGpsFailed(true);
      setLocationMessage(message);
    }

    async function locate() {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!active || movedPin.current) return;
        if (!permission.granted) {
          fail('Sin permiso de ubicación. Toca el mapa para indicar dónde estás.');
          return;
        }
        timeout = setTimeout(() => fail('El GPS está tardando. Toca el mapa para indicar dónde estás.'), 12000);
        const recent = await Location.getLastKnownPositionAsync({ maxAge: 10000, requiredAccuracy: 40 })
          .catch(() => null);
        if (!active || movedPin.current) return;
        const { coords } = recent ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!active || movedPin.current) return;
        setPin({ latitude: coords.latitude, longitude: coords.longitude });
        setLocationMessage('Ubicación detectada. Ajusta el pin si hace falta.');
      } catch {
        fail('No pudimos detectar tu ubicación. Toca el mapa para indicar dónde estás.');
      } finally {
        clearTimeout(timeout);
      }
    }

    void locate();
    return () => { active = false; clearTimeout(timeout); };
  }, [gpsAttempt]);

  useFocusEffect(useCallback(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;

    async function loadRequests() {
      setRequestsError(false);
      try {
        const ongoing = await client.from('service_requests').select('id, status, service_type')
          .eq('client_id', userId).in('status', activeStatuses).order('created_at', { ascending: false })
          .abortSignal(AbortSignal.timeout(12000))
          .overrideTypes<RequestSummary[], { merge: false }>();
        if (!active) return;
        if (!ongoing.error) setRequests(ongoing.data);
        setRequestsError(Boolean(ongoing.error));
      } catch {
        if (active) setRequestsError(true);
      }
    }

    void loadRequests();
    return () => { active = false; };
  }, [userId]));

  function openTracking(id: string) {
    router.push({ pathname: '/(app)/client/tracking/[id]', params: { id } });
  }

  function showMapOptions(pin: Coordinates) {
    Alert.alert('Compartir ubicación', 'Se usará el punto marcado en el mapa.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Google Maps', onPress: () => { void openGoogleMaps(pin).catch(showLinkError); } },
      { text: 'WhatsApp', onPress: () => { void openWhatsApp(pin).catch(showLinkError); } },
    ]);
  }

  return (
    <Page embedded>
      <Heading label={service ? serviceLabels[service] : 'Punto de encuentro'} title="¿Dónde necesitas auxilio?" icon={service ?? 'pin'} />
      <View style={styles.mapFrame}>
        <View style={{ height: Math.min(330, Math.max(195, height * 0.35)) }}>
          <PickupMap pin={pin} follow={!movedPin.current} onMove={movePin} />
        </View>
        <View style={styles.location}>
          <Text style={glass.kicker}>{pin ? `${pin.latitude.toFixed(5)}  ·  ${pin.longitude.toFixed(5)}` : 'Tu ubicación'}</Text>
          <Text style={glass.body}>{locationMessage}</Text>
        </View>
      </View>
      {gpsFailed && (
        <ActionButton title="Reintentar ubicación" onPress={() => {
          setGpsFailed(false);
          setLocationMessage('Buscando tu ubicación… También puedes tocar el mapa.');
          setGpsAttempt(n => n + 1);
        }} />
      )}
      {!requests.length && !verified && <Text style={glass.body}>Para pedir auxilio, revisa tu identidad en Perfil.</Text>}
      {!requests.length && verified && <ActionButton
        variant="primary"
        title="Pedir Auxilio"
        disabled={!pin}
        onPress={() => pin && router.push({
          pathname: '/(app)/client/request',
          params: { lat: String(pin.latitude), lng: String(pin.longitude), service: service ?? undefined },
        })}
      />}
      {requestsError && <Text style={styles.error}>No pudimos cargar todas tus solicitudes.</Text>}
      {requests.map((request) => (
        <View key={request.id} style={glass.card}>
          <Text style={styles.status}>
            {serviceLabels[request.service_type]}: {statusLabels[request.status]}
          </Text>
          <ActionButton variant="primary" title="Ver seguimiento" onPress={() => openTracking(request.id)} />
        </View>
      ))}
      {pin && <ActionButton icon="share" title="Compartir ubicación" onPress={() => showMapOptions(pin)} />}
    </Page>
  );
}

function showLinkError() {
  Alert.alert('No se pudo abrir la aplicación');
}

const styles = StyleSheet.create({
  location: { padding: 15, gap: 5 },
  error: { color: color.danger, fontSize: 16 },
  status: { color: color.goldSoft, fontSize: 16, fontWeight: '600' },
  mapFrame: { ...glass.card, padding: 0, gap: 0, overflow: 'hidden' },
});

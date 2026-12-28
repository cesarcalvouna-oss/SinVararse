import * as Location from 'expo-location';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { openGoogleMaps, openWhatsApp, type Coordinates } from '../lib/externalLinks';
import { supabase } from '../lib/supabase';
import { color } from '../lib/theme';
import { serviceLabels, statusLabels, type ServiceRequest, type ServiceType } from '../lib/types';
import { ActionButton } from './ActionButton';
import { LastClientService } from './LastClientService';

const sanCristobal = { latitude: 7.7669, longitude: -72.2250 };
const mapZoom = { latitudeDelta: 0.018, longitudeDelta: 0.018 };
const initialRegion = { ...sanCristobal, ...mapZoom };
const activeStatuses = ['open', 'accepted', 'on_the_way', 'arrived'];
type RequestSummary = Pick<ServiceRequest, 'id' | 'status' | 'service_type'>;

type Props = { userId: string; accountControls: ReactNode; service: ServiceType | null };

export function ClientHome({ userId, accountControls, service }: Props) {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const [pin, setPin] = useState<Coordinates | null>(null);
  const [gpsAttempt, setGpsAttempt] = useState(0);
  const [gpsFailed, setGpsFailed] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [locationMessage, setLocationMessage] = useState('Buscando tu ubicación… También puedes tocar el mapa.');
  const [requests, setRequests] = useState<RequestSummary[]>([]);
  const [requestsError, setRequestsError] = useState(false);
  const map = useRef<MapView>(null);
  const movedPin = useRef(false);

  function movePin(coordinates: Coordinates) {
    movedPin.current = true;
    setGpsFailed(false);
    setPin(coordinates);
    setLocationMessage('Punto seleccionado. Puedes volver a mover el pin.');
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

  useEffect(() => {
    if (mapReady && pin && !movedPin.current) {
      map.current?.animateToRegion({ ...pin, ...mapZoom });
    }
  }, [pin, mapReady]);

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
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.kicker}>{service ? serviceLabels[service].toUpperCase() : 'PUNTO DE ENCUENTRO'}</Text>
      <Text style={styles.title}>¿Dónde necesitas auxilio?</Text>
      <Text style={styles.text}>{locationMessage}</Text>
      <View style={styles.mapFrame}>
        <MapView
          ref={map}
          style={{ height: Math.min(300, Math.max(190, height * 0.34)), width: '100%' }}
          userInterfaceStyle="dark"
          showsBuildings={false}
          showsIndoors={false}
          pitchEnabled={false}
          initialRegion={initialRegion}
          onMapReady={() => setMapReady(true)}
          onPress={(event) => movePin(event.nativeEvent.coordinate)}
        >
          {pin && (
            <Marker
              coordinate={pin}
              title="Punto de auxilio"
              pinColor={color.gold}
              draggable
              onDragEnd={(event) => movePin(event.nativeEvent.coordinate)}
            />
          )}
        </MapView>
      </View>
      {gpsFailed && (
        <ActionButton title="Reintentar ubicación" onPress={() => {
          setGpsFailed(false);
          setLocationMessage('Buscando tu ubicación… También puedes tocar el mapa.');
          setGpsAttempt(n => n + 1);
        }} />
      )}
      <ActionButton
        variant="primary"
        title="Pedir Auxilio"
        disabled={!pin}
        onPress={() => pin && router.push({
          pathname: '/(app)/client/request',
          params: { lat: String(pin.latitude), lng: String(pin.longitude), service: service ?? undefined },
        })}
      />
      <ActionButton title="Abrir o compartir ubicación" disabled={!pin} onPress={() => pin && showMapOptions(pin)} />
      {requestsError && <Text style={styles.error}>No pudimos cargar todas tus solicitudes.</Text>}
      {requests.map((request) => (
        <View key={request.id} style={styles.banner}>
          <Text style={styles.status}>
            {serviceLabels[request.service_type]}: {statusLabels[request.status]}
          </Text>
          <ActionButton title="Ver solicitud activa" onPress={() => openTracking(request.id)} />
        </View>
      ))}
      <LastClientService userId={userId} />
      {accountControls}
    </ScrollView>
  );
}

function showLinkError() {
  Alert.alert('No se pudo abrir la aplicación');
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 12, backgroundColor: color.canvas, flexGrow: 1 },
  kicker: { color: color.goldSoft, fontSize: 12, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: color.text, fontSize: 24, fontWeight: '700' },
  text: { color: color.secondary, fontSize: 16 },
  error: { color: color.danger, fontSize: 16 },
  status: { color: color.goldSoft, fontSize: 16, fontWeight: '600' },
  mapFrame: { borderWidth: 1, borderColor: color.border, borderRadius: 24, overflow: 'hidden', backgroundColor: color.elevated },
  banner: { padding: 14, backgroundColor: color.elevated, borderRadius: 14, borderWidth: 1, borderColor: color.border, gap: 8 },
});

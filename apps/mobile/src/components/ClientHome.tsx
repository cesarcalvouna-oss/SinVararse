import * as Location from 'expo-location';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { openGoogleMaps, openWhatsApp, type Coordinates } from '../lib/externalLinks';
import { supabase } from '../lib/supabase';
import { serviceLabels, statusLabels, type ServiceRequest } from '../lib/types';

const sanCristobal = { latitude: 7.7669, longitude: -72.2250 };
const mapZoom = { latitudeDelta: 0.018, longitudeDelta: 0.018 };
const activeStatuses = ['open', 'accepted', 'on_the_way', 'arrived'];
type RequestSummary = Pick<ServiceRequest, 'id' | 'status' | 'service_type'>;

export function ClientHome({ userId, signOutControls }: { userId: string; signOutControls: ReactNode }) {
  const router = useRouter();
  const [pin, setPin] = useState<Coordinates>(sanCristobal);
  const [gpsCenter, setGpsCenter] = useState<Coordinates | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [locationMessage, setLocationMessage] = useState('Buscando tu ubicación… Puedes mover el pin.');
  const [requests, setRequests] = useState<RequestSummary[]>([]);
  const [completed, setCompleted] = useState<RequestSummary | null>(null);
  const [requestsError, setRequestsError] = useState(false);
  const map = useRef<MapView>(null);
  const movedPin = useRef(false);

  function movePin(coordinates: Coordinates) {
    movedPin.current = true;
    setPin(coordinates);
    setLocationMessage('Punto seleccionado. Puedes volver a mover el pin.');
  }

  useEffect(() => {
    let active = true;

    async function locate() {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!active || movedPin.current) return;
        if (!permission.granted) {
          setLocationMessage('Sin permiso de ubicación. Mueve el pin para indicar dónde estás.');
          return;
        }
        const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!active || movedPin.current) return;
        const coordinates = { latitude: coords.latitude, longitude: coords.longitude };
        setPin(coordinates);
        setGpsCenter(coordinates);
        setLocationMessage('Ubicación detectada. Ajusta el pin si hace falta.');
      } catch {
        if (active && !movedPin.current) {
          setLocationMessage('No pudimos detectar tu ubicación. Mueve el pin para indicar dónde estás.');
        }
      }
    }

    void locate();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (mapReady && gpsCenter && !movedPin.current) {
      map.current?.animateToRegion({ ...gpsCenter, ...mapZoom });
    }
  }, [gpsCenter, mapReady]);

  useFocusEffect(useCallback(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;

    async function loadRequests() {
      setRequestsError(false);
      try {
        const [ongoing, lastCompleted] = await Promise.all([
          client.from('service_requests').select('id, status, service_type')
            .eq('client_id', userId).in('status', activeStatuses).order('created_at', { ascending: false })
            .overrideTypes<RequestSummary[], { merge: false }>(),
          client.from('service_requests').select('id, status, service_type')
            .eq('client_id', userId).eq('status', 'completed').order('updated_at', { ascending: false })
            .limit(1).maybeSingle<RequestSummary>(),
        ]);
        if (!active) return;
        if (!ongoing.error) setRequests(ongoing.data);
        if (!lastCompleted.error) setCompleted(lastCompleted.data);
        setRequestsError(Boolean(ongoing.error || lastCompleted.error));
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

  function showMapOptions() {
    Alert.alert('Compartir ubicación', 'Se usará el punto marcado en el mapa.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Google Maps', onPress: () => { void openGoogleMaps(pin).catch(showLinkError); } },
      { text: 'WhatsApp', onPress: () => { void openWhatsApp(pin).catch(showLinkError); } },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>¿Dónde necesitas auxilio?</Text>
      <Text style={styles.text}>{locationMessage}</Text>
      <MapView
        ref={map}
        style={styles.map}
        initialRegion={{ ...sanCristobal, ...mapZoom }}
        onMapReady={() => setMapReady(true)}
        onPress={(event) => movePin(event.nativeEvent.coordinate)}
      >
        <Marker
          coordinate={pin}
          title="Punto de auxilio"
          draggable
          onDragEnd={(event) => movePin(event.nativeEvent.coordinate)}
        />
      </MapView>
      <Button title="Abrir o compartir ubicación" onPress={showMapOptions} />
      <Button
        color="#175caa"
        title="Pedir Auxilio"
        onPress={() => router.push({
          pathname: '/(app)/client/request',
          params: { lat: String(pin.latitude), lng: String(pin.longitude) },
        })}
      />
      {requestsError && <Text style={styles.text}>No pudimos cargar todas tus solicitudes.</Text>}
      {requests.map((request) => (
        <View key={request.id} style={styles.banner}>
          <Text style={styles.text}>
            {serviceLabels[request.service_type]}: {statusLabels[request.status]}
          </Text>
          <Button title="Ver solicitud activa" onPress={() => openTracking(request.id)} />
        </View>
      ))}
      {completed && <Button title="Ver último servicio completado" onPress={() => openTracking(completed.id)} />}
      {signOutControls}
    </ScrollView>
  );
}

function showLinkError() {
  Alert.alert('No se pudo abrir la aplicación');
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 12, backgroundColor: '#fff', flexGrow: 1 },
  title: { color: '#142238', fontSize: 24, fontWeight: '700' },
  text: { color: '#142238', fontSize: 16 },
  map: { height: 300, width: '100%' },
  banner: { padding: 12, backgroundColor: '#e8f1fb', gap: 8 },
});

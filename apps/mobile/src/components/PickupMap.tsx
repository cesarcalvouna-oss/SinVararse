import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CameraRef } from '@maplibre/maplibre-react-native';
import type MapView from 'react-native-maps';
import type { Coordinates } from '../lib/externalLinks';
import { ActionButton } from './ActionButton';
import { glass } from './Surface';

type Props = { pin: Coordinates | null; follow: boolean; onMove: (pin: Coordinates) => void };
const city = { latitude: 7.7669, longitude: -72.225 };
const zoom = { latitudeDelta: 0.018, longitudeDelta: 0.018 };

function ExpoMap({ pin, follow, onMove }: Props) {
  const { default: GoogleMap, Marker } = require('react-native-maps') as typeof import('react-native-maps');
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready && pin && follow) map.current?.animateToRegion({ ...pin, ...zoom });
  }, [pin, follow, ready]);
  return (
    <GoogleMap ref={map} style={styles.map} initialRegion={{ ...city, ...zoom }} userInterfaceStyle="dark"
      showsBuildings={false} showsIndoors={false} pitchEnabled={false}
      onMapReady={() => setReady(true)} onPress={e => onMove(e.nativeEvent.coordinate)}>
      {pin && <Marker coordinate={pin} pinColor="#FFAC13" draggable onDragEnd={e => onMove(e.nativeEvent.coordinate)} />}
    </GoogleMap>
  );
}

function NativeMap({ pin, follow, onMove }: Props) {
  const { Map, Camera, Marker } = require('@maplibre/maplibre-react-native') as typeof import('@maplibre/maplibre-react-native');
  const camera = useRef<CameraRef>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (ready && pin && follow) camera.current?.easeTo({ center: [pin.longitude, pin.latitude], duration: 350 });
  }, [pin, follow, ready]);
  function move([longitude, latitude]: number[]) {
    onMove({ latitude, longitude: ((longitude + 540) % 360) - 180 });
  }
  if (failed) return (
    <View style={styles.failure}>
      <Text style={glass.body}>No se pudo cargar el mapa. Revisa tu conexión.</Text>
      <ActionButton title="Recargar mapa" onPress={() => { setReady(false); setAttempt(n => n + 1); setFailed(false); }} />
    </View>
  );
  return (
    <Map key={attempt} mapStyle="https://tiles.openfreemap.org/styles/liberty" style={styles.map}
      androidView="texture" touchPitch={false} touchRotate={false}
      onDidFinishLoadingMap={() => setReady(true)} onDidFailLoadingMap={() => setFailed(true)}
      onPress={event => move(event.nativeEvent.lngLat)}>
      <Camera ref={camera} initialViewState={{ center: [city.longitude, city.latitude], zoom: 14 }} />
      {pin && <Marker id="pickup" lngLat={[pin.longitude, pin.latitude]}>
        <View collapsable={false} style={styles.marker}><View style={styles.dot} /></View>
      </Marker>}
    </Map>
  );
}

export const PickupMap = Constants.executionEnvironment === ExecutionEnvironment.StoreClient ? ExpoMap : NativeMap;

const styles = StyleSheet.create({
  map: { flex: 1 },
  failure: { padding: 20, flex: 1, justifyContent: 'center', gap: 12 },
  marker: { width: 40, height: 40, backgroundColor: '#FF9F004D', borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 22, height: 22, borderWidth: 4, borderColor: '#12203A', borderRadius: 11, backgroundColor: '#FFAE00' },
});

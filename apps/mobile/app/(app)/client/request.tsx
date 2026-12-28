import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Page, Heading, glass } from '../../../src/components/Surface';
import { Prices, useTariff } from '../../../src/components/Prices';
import { ActionButton } from '../../../src/components/ActionButton';
import { useSession } from '../../../src/lib/auth';
import { useAssistance } from '../../../src/lib/assistance';
import { readCoordinates } from '../../../src/lib/externalLinks';
import { supabase } from '../../../src/lib/supabase';
import { color } from '../../../src/lib/theme';
import { availableServices as serviceLabels, vehicleLabels, wheelLabels, needsCrane, type Wheels, type ServiceRequest, type VehicleType } from '../../../src/lib/types';

const maxPhotoBytes = 5 * 1024 * 1024;
const photoTypes: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/gif': 'gif',
};
type Photo = { file?: globalThis.File; uri: string; mimeType: string };

async function uploadPhoto(photo: Photo, userId: string) {
  if (!supabase) throw new Error('Supabase no disponible');
  const { File } = require('expo-file-system') as typeof import('expo-file-system');
  const file = photo.file ?? new File(photo.uri);
  if (file.size <= 0 || file.size > maxPhotoBytes) throw new Error('Tamaño de foto inválido');
  const data = await file.arrayBuffer();
  if (data.byteLength <= 0 || data.byteLength > maxPhotoBytes) throw new Error('Tamaño de foto inválido');
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${photoTypes[photo.mimeType]}`;
  const { error } = await supabase.storage.from('request-photos').upload(path, data, { contentType: photo.mimeType });
  if (error) throw error;
  return path;
}

export default function RequestScreen() {
  const { started } = useAssistance();
  const { tariff } = useTariff();
  const router = useRouter();
  const { lat, lng, service: initialService, vehicle: previousVehicle } =
    useLocalSearchParams<{ lat?: string; lng?: string; service?: string; vehicle?: string }>();
  const coordinates = readCoordinates(typeof lat === 'string' ? lat : undefined, typeof lng === 'string' ? lng : undefined);
  const userId = useSession()?.user.id;
  const [vehicle, setVehicle] = useState<VehicleType | null>(() =>
    typeof previousVehicle === 'string' && Object.hasOwn(vehicleLabels, previousVehicle) ? previousVehicle as VehicleType : null);
  const [service, setService] = useState<keyof typeof serviceLabels | null>(() =>
    typeof initialService === 'string' && Object.hasOwn(serviceLabels, initialService) ? initialService as keyof typeof serviceLabels : null
  );
  const [reference, setReference] = useState('');
  const [wheels, setWheels] = useState<Wheels | null>(null);
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  useEffect(() => () => {
    if (photo?.uri.startsWith('blob:')) URL.revokeObjectURL(photo.uri);
  }, [photo]);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inProgress = useRef(false);

  async function choosePhoto() {
    if (inProgress.current) return;
    let unusedUri: string | undefined;
    inProgress.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
      const { File } = require('expo-file-system') as typeof import('expo-file-system');
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      unusedUri = asset.uri;
      const file = asset.file ?? new File(asset.uri);
      const size = asset.fileSize ?? file.size;
      const mimeType = asset.mimeType || file.type;
      if (size <= 0 || size > maxPhotoBytes) {
        setMessage('La foto debe poder leerse y pesar como máximo 5 MB.');
        return;
      }
      if (!Object.hasOwn(photoTypes, mimeType)) {
        setMessage('No se admite ese formato de imagen. Prueba con JPG o PNG.');
        return;
      }
      setPhoto({ file: asset.file, uri: asset.uri, mimeType });
      unusedUri = undefined;
      setPhotoPath(null);
      setPhotoFailed(false);
    } catch {
      setMessage('No pudimos abrir la foto. Puedes enviar la solicitud sin foto.');
    } finally {
      if (unusedUri?.startsWith('blob:')) URL.revokeObjectURL(unusedUri);
      setBusy(false);
      inProgress.current = false;
    }
  }

  async function submit(withPhoto: boolean) {
    if (!supabase || !userId || inProgress.current) return;
    if (!coordinates || !vehicle || !service || !reference.trim() || !description.trim()) {
      setMessage('Selecciona el vehículo y el servicio. Completa la referencia y la descripción.');
      return;
    }
    if (service === 'grua' && !wheels) {
      setMessage('Indica si las ruedas giran o elige «No lo sé».');
      return;
    }
    inProgress.current = true;
    setBusy(true);
    setMessage(null);
    setPhotoFailed(false);
    try {
      let path = withPhoto ? photoPath : null;
      if (withPhoto && photo && !path) {
        try {
          path = await uploadPhoto(photo, userId);
          setPhotoPath(path);
        } catch {
          setPhotoFailed(true);
          setMessage('No pudimos subir la foto. Puedes volver a intentar o enviar la solicitud sin ella.');
          return;
        }
      }
      const { data, error } = await supabase.from('service_requests').insert({
        client_id: userId,
        vehicle_type: vehicle,
        service_type: service,
        wheels: service === 'grua' ? wheels : null,
        pickup_lat: coordinates.latitude,
        pickup_lng: coordinates.longitude,
        pickup_reference: reference.trim(),
        description: description.trim(),
        photo_url: path,
      }).select('id').single<Pick<ServiceRequest, 'id'>>();

      if (error || !data) {
        setMessage(error?.code === '42501' ? 'Verifica tu identidad antes de pedir auxilio.'
          : error?.code === '23505' ? 'Ya tienes una solicitud activa. Vuelve al mapa para verla.'
          : error?.code === 'P0001' ? 'Has enviado varias solicitudes. Espera unos minutos antes de reintentar.'
          : 'No pudimos confirmar el envío. Vuelve al mapa para comprobar si ya está activa.');
        return;
      }
      started(data.id);
      router.replace({ pathname: '/(app)/client/tracking/[id]', params: { id: data.id } });
    } catch {
      setMessage('No pudimos enviar la solicitud. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setBusy(false);
      inProgress.current = false;
    }
  }

  if (!coordinates) {
    return (
      <View style={styles.container}>
        <Text style={styles.label}>No encontramos un punto válido. Vuelve al mapa y elige tu ubicación.</Text>
        <ActionButton title="Volver al inicio" onPress={() => router.dismissTo('/(app)/home')} />
      </View>
    );
  }

  return (
    <Page>
      <Heading label={service ? serviceLabels[service] : 'Pedir auxilio'} title="Detalles del auxilio" icon={service ?? 'route'} />
      {service === 'grua' && <Text style={glass.body}>Solo para el vehículo averiado. Indica el destino y la falla para que el proveedor confirme el equipo adecuado.</Text>}
      <View style={glass.card}>
      <ChoiceGroup label="Vehículo" labels={vehicleLabels} value={vehicle} onSelect={setVehicle} disabled={busy} />
      {typeof initialService === 'string' && Object.hasOwn(serviceLabels, initialService) ? null :
        <ChoiceGroup label="Servicio" labels={serviceLabels} value={service} onSelect={setService} disabled={busy} />}
      {service === 'grua' && <>
        <ChoiceGroup label="¿Las ruedas giran libremente?" labels={wheelLabels} value={wheels} onSelect={setWheels} disabled={busy} />
        <Text style={glass.body}>No muevas el vehículo para comprobarlo. Si tienes dudas, elige «No lo sé».</Text>
        {vehicle && wheels && <Text style={glass.label}>{needsCrane(vehicle, wheels)
          ? 'Buscaremos una grúa especializada para tu vehículo.'
          : 'El proveedor verificará si es seguro remolcarlo o hace falta una grúa.'}</Text>}
      </>}
      </View>
      <View style={glass.card}>
      <Text style={glass.label}>Punto de referencia</Text>
      <TextInput
        accessibilityLabel="Referencia de dirección"
        placeholder="Ej. Frente a la farmacia"
        placeholderTextColor={color.muted}
        editable={!busy}
        keyboardAppearance="dark"
        maxLength={160}
        onChangeText={setReference}
        selectionColor={color.goldSoft}
        style={styles.input}
        value={reference}
      />
      <Text style={glass.label}>¿Qué pasó?</Text>
      <TextInput
        accessibilityLabel="Descripción breve"
        placeholder={service === 'grua' ? 'Falla y destino del vehículo' : 'Describe brevemente la falla'}
        placeholderTextColor={color.muted}
        editable={!busy}
        keyboardAppearance="dark"
        maxLength={300}
        multiline
        onChangeText={setDescription}
        selectionColor={color.goldSoft}
        style={[styles.input, styles.description]}
        value={description}
      />
      {photo && <Image accessibilityLabel="Foto seleccionada" source={{ uri: photo.uri }} style={styles.photo} />}
      <ActionButton icon="camera" title={photo ? 'Cambiar foto' : 'Foto opcional · Hasta 5 MB'} disabled={busy} onPress={() => void choosePhoto()} />
      {photo && (
        <ActionButton title="Quitar foto" disabled={busy} onPress={() => {
          setPhoto(null);
          setPhotoPath(null);
          setPhotoFailed(false);
          setMessage(null);
        }} />
      )}
      </View>
      {service && tariff?.[service] && <View style={glass.card}>
        <Text style={glass.kicker}>Tarifa de {serviceLabels[service]}</Text>
        <Prices tariff={tariff} amount={tariff[service]} />
      </View>}
      {message && <Text accessibilityLiveRegion="polite" style={glass.error}>{message}</Text>}
      <ActionButton
        variant="primary"
        title={busy ? 'Un momento…' : photoFailed ? 'Reintentar con foto' : 'Enviar solicitud'}
        disabled={busy}
        onPress={() => void submit(true)}
      />
      {photoFailed && <ActionButton title="Enviar sin foto" disabled={busy} onPress={() => void submit(false)} />}
    </Page>
  );
}

function ChoiceGroup<T extends string>({ label, labels, value, onSelect, disabled }: {
  label: string;
  labels: Record<T, string>;
  value: T | null;
  onSelect: (value: T) => void;
  disabled: boolean;
}) {
  return (
    <View style={styles.group}>
      <Text style={glass.label}>{label}</Text>
      <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {(Object.keys(labels) as T[]).map((id) => (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ checked: id === value, disabled }}
            disabled={disabled}
            style={[styles.option, id === value && styles.selected]}
            onPress={() => onSelect(id)}
          >
            <Text style={[styles.label, id === value && styles.selectedLabel]}>{labels[id]}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, gap: 12, backgroundColor: color.canvas },
  label: { fontSize: 16, color: color.secondary },
  group: { gap: 8 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexGrow: 1, alignItems: 'center', borderWidth: 1, borderColor: '#97C2FA40', backgroundColor: '#387BC221', borderRadius: 18, padding: 11 },
  selected: glass.selected,
  selectedLabel: { color: '#FFCB63', fontWeight: '700' },
  input: glass.input,
  description: { minHeight: 78, textAlignVertical: 'top' },
  photo: { width: 96, height: 96, borderRadius: 8 },
});

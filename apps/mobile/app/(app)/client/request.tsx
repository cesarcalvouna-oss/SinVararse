import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton } from '../../../src/components/ActionButton';
import { useSession } from '../../../src/lib/auth';
import { readCoordinates } from '../../../src/lib/externalLinks';
import { supabase } from '../../../src/lib/supabase';
import { color } from '../../../src/lib/theme';
import { serviceLabels, vehicleLabels, type ServiceRequest, type ServiceType, type VehicleType } from '../../../src/lib/types';

const maxPhotoBytes = 5 * 1024 * 1024;
const photoTypes: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/gif': 'gif',
};
type Photo = { uri: string; mimeType: string };

async function uploadPhoto(photo: Photo, userId: string) {
  if (!supabase) throw new Error('Supabase no disponible');
  const { File } = require('expo-file-system') as typeof import('expo-file-system');
  const file = new File(photo.uri);
  if (file.size <= 0 || file.size > maxPhotoBytes) throw new Error('Tamaño de foto inválido');
  const data = await file.arrayBuffer();
  if (data.byteLength <= 0 || data.byteLength > maxPhotoBytes) throw new Error('Tamaño de foto inválido');
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${photoTypes[photo.mimeType]}`;
  const { error } = await supabase.storage.from('request-photos').upload(path, data, { contentType: photo.mimeType });
  if (error) throw error;
  return path;
}

export default function RequestScreen() {
  const router = useRouter();
  const { lat, lng, service: initialService } = useLocalSearchParams<{ lat?: string; lng?: string; service?: string }>();
  const coordinates = readCoordinates(typeof lat === 'string' ? lat : undefined, typeof lng === 'string' ? lng : undefined);
  const userId = useSession()?.user.id;
  const [vehicle, setVehicle] = useState<VehicleType | null>(null);
  const [service, setService] = useState<ServiceType | null>(() =>
    typeof initialService === 'string' && Object.hasOwn(serviceLabels, initialService) ? initialService as ServiceType : null
  );
  const [reference, setReference] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inProgress = useRef(false);

  async function choosePhoto() {
    if (inProgress.current) return;
    inProgress.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
      const { File } = require('expo-file-system') as typeof import('expo-file-system');
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      const file = new File(asset.uri);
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
      setPhoto({ uri: asset.uri, mimeType });
      setPhotoPath(null);
      setPhotoFailed(false);
    } catch {
      setMessage('No pudimos abrir la foto. Puedes enviar la solicitud sin foto.');
    } finally {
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
        pickup_lat: coordinates.latitude,
        pickup_lng: coordinates.longitude,
        pickup_reference: reference.trim(),
        description: description.trim(),
        photo_url: path,
      }).select('id').single<Pick<ServiceRequest, 'id'>>();

      if (error || !data) {
        setMessage('No pudimos enviar la solicitud. Revisa tu conexión e inténtalo de nuevo.');
        return;
      }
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
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <ChoiceGroup label="Vehículo" labels={vehicleLabels} value={vehicle} onSelect={setVehicle} disabled={busy} />
      <ChoiceGroup label="Servicio" labels={serviceLabels} value={service} onSelect={setService} disabled={busy} />
      <Text style={styles.label}>Referencia de dirección</Text>
      <TextInput
        accessibilityLabel="Referencia de dirección"
        editable={!busy}
        keyboardAppearance="dark"
        maxLength={160}
        onChangeText={setReference}
        selectionColor={color.goldSoft}
        style={styles.input}
        value={reference}
      />
      <Text style={styles.label}>Descripción breve</Text>
      <TextInput
        accessibilityLabel="Descripción breve"
        editable={!busy}
        keyboardAppearance="dark"
        maxLength={300}
        multiline
        onChangeText={setDescription}
        selectionColor={color.goldSoft}
        style={[styles.input, styles.description]}
        value={description}
      />
      <Text style={styles.label}>Foto opcional (máximo 5 MB)</Text>
      {photo && <Image accessibilityLabel="Foto seleccionada" source={{ uri: photo.uri }} style={styles.photo} />}
      <ActionButton title={photo ? 'Cambiar foto' : 'Añadir foto'} disabled={busy} onPress={() => void choosePhoto()} />
      {photo && (
        <ActionButton title="Quitar foto" disabled={busy} onPress={() => {
          setPhoto(null);
          setPhotoPath(null);
          setPhotoFailed(false);
          setMessage(null);
        }} />
      )}
      {message && <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text>}
      <ActionButton
        variant="primary"
        title={busy ? 'Un momento…' : photoFailed ? 'Reintentar con foto' : 'Enviar solicitud'}
        disabled={busy}
        onPress={() => void submit(true)}
      />
      {photoFailed && <ActionButton title="Enviar sin foto" disabled={busy} onPress={() => void submit(false)} />}
    </ScrollView>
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
      <Text style={styles.label}>{label}</Text>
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
  option: { borderWidth: 1, borderColor: color.border, backgroundColor: color.field, borderRadius: 12, padding: 12 },
  selected: { backgroundColor: color.gold, borderColor: color.gold },
  selectedLabel: { color: color.ink, fontWeight: '700' },
  input: {
    minHeight: 48, borderWidth: 1, borderColor: color.border, backgroundColor: color.field,
    borderRadius: 12, padding: 12, color: color.text,
  },
  description: { minHeight: 90, textAlignVertical: 'top' },
  photo: { width: 96, height: 96, borderRadius: 8 },
  error: { fontSize: 16, color: color.danger },
});

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, Switch, Text, TextInput, View } from 'react-native';
import { jpeg, pickJpeg } from '../lib/photos';
import { supabase } from '../lib/supabase';
import { roleLabels, serviceLabels, statusLabels, type Profile, type ServiceRequest } from '../lib/types';
import { ActionButton } from './ActionButton';
import { Heading, Page, glass } from './Surface';

export const identityLabels = {
  missing: 'Sin verificar', pending: 'En revisión', rejected: 'Envía nuevas fotos',
  withdrawn: 'Solicitud retirada', expired: 'Solicitud vencida', approved: 'Identidad verificada',
  operator: 'Cuenta de administración', unavailable: 'Verificación no disponible',
};
export type Identity = keyof typeof identityLabels;

export function Account({ profile, email, identity, children, rename }: {
  profile: Profile; email?: string; identity: Identity; children: ReactNode; rename: (name: string) => void;
}) {
  const [name, setName] = useState(profile.full_name ?? '');
  async function saveName() {
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase!.from('profiles').update({ full_name: name.trim() })
        .eq('id', profile.id).select('full_name').single();
      if (error) throw error;
      rename(name.trim());
    } catch { setError('No pudimos actualizar el nombre. Comprueba el estado de verificación.'); }
    finally { setBusy(false); }
  }
  const [photo, setPhoto] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void supabase?.rpc('my_avatar').then(({ data, error }) => {
      if (error) setError('No se pudo cargar la foto.');
      setPhoto(data ?? null);
    });
  }, []);
  async function update(remove: boolean) {
    setBusy(true);
    setError('');
    try {
      const next = remove ? null : await pickJpeg('avatar');
      if (next === undefined) return;
      const { error } = await supabase!.rpc('save_avatar', { photo: next });
      if (error) throw error;
      setPhoto(next);
    } catch { setError('No pudimos guardar la foto. Prueba con una imagen más pequeña.'); }
    finally { setBusy(false); }
  }
  return <Page>
    <Heading title="Mi perfil" label={roleLabels[profile.role]} icon="shield" />
    <View style={glass.card}>
      <View style={glass.row}>
        <Image source={photo ? jpeg(photo) : require('../../assets/user.png')}
          style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: '#18375D' }} />
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={glass.label}>{profile.full_name}</Text>
          <Text style={glass.kicker}>{identityLabels[identity]}</Text>
        </View>
      </View>
      <Text style={glass.body}>{email}{'\n'}{profile.phone_whatsapp}{'\n'}Desde {date(profile.created_at)}</Text>
      {['missing','rejected','withdrawn','expired'].includes(identity) && <>
        <Text style={glass.label}>Nombre como aparece en tu cédula</Text>
        <TextInput accessibilityLabel="Nombre completo" style={glass.input} maxLength={150} editable={!busy}
          value={name} onChangeText={setName} />
        {name.trim() !== profile.full_name && <ActionButton title="Guardar nombre" disabled={busy || name.trim().length < 2}
          onPress={() => void saveName()} />}
      </>}
      <ActionButton icon="camera" disabled={busy || photo === undefined} title={photo ? 'Cambiar foto' : 'Subir foto de perfil'} onPress={() => void update(false)} />
      {!!photo && <ActionButton disabled={busy} title="Quitar foto" onPress={() => void update(true)} />}
      {!!error && <Text style={glass.error}>{error}</Text>}
    </View>
    {children}
  </Page>;
}

export function Verification({ identity, refresh }: { identity: Identity; refresh: () => void }) {
  const [photos, setPhotos] = useState<{ card?: string; portrait?: string }>({});
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const upload = ['missing','expired','withdrawn','rejected'].includes(identity);
  async function choose(key: 'card' | 'portrait') {
    setBusy(true);
    setError('');
    try {
      const data = await pickJpeg(key);
      if (data) setPhotos(current => ({ ...current, [key]: data }));
    } catch { setError('No pudimos procesar la imagen. Elige una foto más pequeña y nítida.'); }
    finally { setBusy(false); }
  }
  async function send() {
    setBusy(true);
    setError('');
    try {
      const { error } = identity === 'pending' ? await supabase!.rpc('withdraw_identity')
        : await supabase!.rpc('submit_identity', { ...photos, consent });
      if (error) throw error;
      setPhotos({});
      setConsent(false);
      refresh();
    } catch { setError('No pudimos confirmar el cambio. Actualiza el estado. Para reenviar, espera un minuto desde el último envío.'); }
    finally { setBusy(false); }
  }
  return <Page>
    <Heading title="Verificación" label="Tu identidad" icon="shield" />
    <View style={glass.card}>
      <Text style={glass.label}>{identityLabels[identity]}</Text>
      {identity === 'operator' && <Text style={glass.body}>No puedes aprobarte. Usa otra cuenta para pedir o prestar auxilio.</Text>}
      {identity === 'approved' && <Text style={glass.body}>Revisión de identidad aprobada. Para prestar servicios también necesitas una invitación después de la evaluación presencial.</Text>}
      {identity === 'pending' && <Text style={glass.body}>El administrador comparará las dos fotos. Puedes retirar la solicitud mientras esté pendiente.</Text>}
      {identity === 'unavailable' && <Text style={glass.body}>No pudimos consultar tu estado. Comprueba tu conexión o consulta al administrador.</Text>}
      {upload && <>
        <Text style={glass.body}>Para pedir o prestar auxilio necesitamos el frente de tu cédula y una selfie reciente sin filtros. Tu nombre debe coincidir con la cédula.</Text>
        {(['card','portrait'] as const).map(key => <View key={key} style={{ gap: 10 }}>
          {!!photos[key] && <Image source={jpeg(photos[key])} resizeMode="contain" style={{ height: 152, borderRadius: 16 }} />}
          <ActionButton disabled={busy} icon="camera" title={`${photos[key] ? 'Cambiar' : 'Cargar'} ${key === 'card' ? 'cédula' : 'selfie'}`} onPress={() => void choose(key)} />
        </View>)}
        <Text style={glass.body}>Solo el administrador puede consultar estas imágenes para compararlas manualmente. Se eliminan de la base activa al decidir o retirar el envío, o al caducar a los 7 días en la siguiente limpieza. Las copias de respaldo pueden durar más.</Text>
        <View style={glass.row}><Switch accessibilityLabel="Autorizo la revisión" value={consent} onValueChange={setConsent} />
          <Text style={[glass.body, { flex: 1 }]}>Autorizo a SinVararse a usar mis fotos para verificar mi identidad.</Text></View>
        <ActionButton variant="primary" disabled={busy || !consent || !photos.card || !photos.portrait || photos.card === photos.portrait}
          title={busy ? 'Procesando…' : 'Enviar a revisión'} onPress={() => void send()} />
        {photos.card && photos.card === photos.portrait && <Text style={glass.error}>Elige dos fotos distintas.</Text>}
      </>}
      {identity === 'pending' && <ActionButton disabled={busy} title="Retirar solicitud y borrar fotos" onPress={() => void send()} />}
      {!!error && <Text style={glass.error}>{error}</Text>}
      <ActionButton disabled={busy} title="Actualizar estado" onPress={refresh} />
    </View>
  </Page>;
}

type ActivityData = {
  total: number; completed: number; cancelled: number;
  recent: (Pick<ServiceRequest,'id'|'created_at'|'service_type'|'status'> & { providing: boolean })[];
};
const date = (value: string) => new Date(value).toLocaleDateString('es-VE', { timeZone: 'America/Caracas' });

export function Activity() {
  const router = useRouter();
  const [activity, setActivity] = useState<ActivityData | null>();
  const [revision, setRevision] = useState(0);
  useFocusEffect(useCallback(() => {
    let current = true;
    void supabase?.rpc('my_activity').then(({ data, error }) => {
      if (current) setActivity(error ? null : data);
    });
    return () => { current = false; };
  }, [revision]));
  return <Page>
    <Heading title="Mi actividad" label="Uso de SinVararse" icon="route" />
    {activity ? <>
      <View style={[glass.card, glass.row]}>
        {Object.entries({ Total: activity.total, Completados: activity.completed, Cancelados: activity.cancelled }).map(([label, value]) =>
          <View key={label} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={glass.title}>{value}</Text><Text style={[glass.body, { fontSize: 12 }]}>{label}</Text>
          </View>)}
      </View>
      <Text style={glass.kicker}>Últimos 20 servicios</Text>
      {!activity.total && <Text style={glass.body}>Aquí verás el seguimiento de tu primer auxilio.</Text>}
      {activity.recent.map(job => <View key={job.id} style={glass.card}>
        <Text style={glass.kicker}>{date(job.created_at)} · {job.providing ? 'Proveedor' : 'Cliente'}</Text>
        <Text style={glass.label}>{serviceLabels[job.service_type]} · {statusLabels[job.status]}</Text>
        <ActionButton title="Ver detalle" onPress={() => router.push({ pathname: job.providing ? '/(app)/provider/active/[id]' : '/(app)/client/tracking/[id]', params: { id: job.id } })} />
      </View>)}
    </> : <Text style={glass.body}>{activity === null ? 'No pudimos consultar la actividad.' : 'Consultando…'}</Text>}
    <ActionButton title="Actualizar actividad" onPress={() => setRevision(n => n+1)} />
  </Page>;
}

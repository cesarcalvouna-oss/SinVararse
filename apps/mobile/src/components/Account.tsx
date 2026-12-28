import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { jpeg, pickJpeg } from '../lib/photos';
import { supabase } from '../lib/supabase';
import { roleLabels, serviceLabels, statusLabels, type Profile } from '../lib/types';
import { ActionButton } from './ActionButton';
import { Complaint, type RecentJob } from './Complaint';
import { Heading, Page, glass, icons } from './Surface';
import { color } from '../lib/theme';

export const identityLabels = {
  missing: 'Sin verificar', pending: 'En revisión', rejected: 'Envía nuevas fotos',
  withdrawn: 'Solicitud retirada', expired: 'Solicitud vencida', approved: 'Identidad verificada',
  operator: 'Cuenta de administración', unavailable: 'Verificación no disponible',
};
export type Identity = keyof typeof identityLabels;

export function Account({ profile, email, identity, children, rename, openVerification }: {
  profile: Profile; email?: string; identity: Identity; children: ReactNode; rename: (name: string) => void;
  openVerification: () => void;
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
  const verified = identity === 'approved';
  return <Page embedded>
    <Text accessibilityRole="header" style={glass.title}>Mi perfil</Text>
    <LinearGradient colors={['#27578BA6', '#0F213BBB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={glass.card}>
      <View style={glass.row}>
        <LinearGradient colors={['#FFCE62', '#6FBCFF']} style={styles.ring}>
          <Image source={photo ? jpeg(photo) : require('../../assets/user.png')} style={styles.avatar} />
        </LinearGradient>
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={glass.kicker}>{roleLabels[profile.role]}</Text>
          <Text style={styles.name}>{profile.full_name}</Text>
          <Text style={styles.since}>Desde {date(profile.created_at)}</Text>
        </View>
      </View>
      <ActionButton icon="camera" disabled={busy || photo === undefined} title={photo ? 'Cambiar foto' : 'Subir foto de perfil'} onPress={() => void update(false)} />
      {!!photo && <ActionButton disabled={busy} title="Quitar foto" onPress={() => void update(true)} />}
    </LinearGradient>
    <Pressable accessibilityRole="button" accessibilityLabel="Verificación" accessibilityValue={{ text: identityLabels[identity] }}
      disabled={busy} onPress={openVerification} style={({ pressed }) => [glass.card, glass.row, pressed && glass.selected]}>
      <View style={[styles.security, verified && styles.approved]}>
        <Image source={icons.shield} style={[glass.glyph, verified && { tintColor: '#69E3BF' }]} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={glass.label}>Verificación</Text>
        <Text style={[styles.state, verified && styles.green]}>{identityLabels[identity]}</Text>
      </View>
      <Image source={require('../../assets/arrow.png')} style={styles.arrow} />
    </Pressable>
    <View style={glass.card}>
      <Text style={glass.kicker}>Datos personales</Text>
      {!!email && <View style={glass.row}>
        <Image source={icons.mail} style={styles.mail} />
        <Text selectable style={[glass.body, { flex: 1 }]}>{email}</Text>
      </View>}
      {!!profile.phone_whatsapp && <Text selectable style={glass.body}>WhatsApp · {profile.phone_whatsapp}</Text>}
      {['missing','rejected','withdrawn','expired'].includes(identity) && <>
        <Text style={glass.label}>Nombre como aparece en tu cédula</Text>
        <TextInput accessibilityLabel="Nombre completo" style={glass.input} maxLength={150} editable={!busy}
          value={name} onChangeText={setName} />
        {name.trim() !== profile.full_name && <ActionButton title="Guardar nombre" disabled={busy || name.trim().length < 2}
          onPress={() => void saveName()} />}
      </>}
    </View>
    {!!error && <Text accessibilityLiveRegion="polite" style={glass.error}>{error}</Text>}
    {children}
  </Page>;
}

export function Verification({ identity, refresh, back }: { identity: Identity; refresh: () => void; back: () => void }) {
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
  return <Page embedded>
    <Pressable accessibilityRole="button" onPress={back} style={styles.back}>
      <Image source={require('../../assets/arrow.png')} style={[styles.arrow, { transform: [{ rotate: '180deg' }] }]} />
      <Text style={glass.label}>Volver al perfil</Text>
    </Pressable>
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
  recent: RecentJob[];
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
  return <Page embedded>
    <View style={glass.row}>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={glass.kicker}>Resumen de servicios</Text>
        <Text accessibilityRole="header" style={glass.title}>Mi actividad</Text>
      </View>
      <Complaint jobs={activity?.recent ?? []} />
    </View>
    {activity ? <>
      <LinearGradient colors={['#204573BB','#0B1C32CC']} style={[glass.card, styles.stats]}>
        {Object.entries({ Total: activity.total, Completados: activity.completed, Cancelados: activity.cancelled }).map(([label, value], index) =>
          <View key={label} style={[styles.stat, index > 0 && styles.divider]}>
            <Text style={[glass.title, { color: ['#FFFFFF','#69E3BF','#FFC074'][index] }]}>{value}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[glass.body, { fontSize: 12 }]}>{label}</Text>
          </View>)}
      </LinearGradient>
      {activity.total ? <Text style={glass.kicker}>Servicios recientes</Text> :
        <View style={glass.card}>
          <Text style={glass.label}>Aún no tienes servicios</Text>
          <Text style={glass.body}>Aquí podrás seguir tus auxilios y consultar los detalles de cada uno.</Text>
        </View>}
      {activity.recent.map(job => <View key={job.id} style={glass.card}>
        <Text style={glass.kicker}>{date(job.created_at)} · {job.providing ? 'Proveedor' : 'Cliente'}</Text>
        <Text style={glass.label}>{serviceLabels[job.service_type]} · {statusLabels[job.status]}</Text>
        <ActionButton title="Ver detalle" onPress={() => router.push({ pathname: job.providing ? '/(app)/provider/active/[id]' : '/(app)/client/tracking/[id]', params: { id: job.id } })} />
      </View>)}
    </> : <Text style={glass.body}>{activity === null ? 'No pudimos consultar la actividad.' : 'Consultando…'}</Text>}
    <ActionButton title="Actualizar actividad" onPress={() => setRevision(n => n+1)} />
  </Page>;
}

const styles = StyleSheet.create({
  ring: { padding: 2, borderRadius: 40 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#18375D', borderColor: '#10213C', borderWidth: 3 },
  name: { fontWeight: '800', color: color.text, letterSpacing: -0.4, fontSize: 20 },
  since: { fontSize: 13, color: color.secondary },
  security: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#408AFF24', alignItems: 'center', justifyContent: 'center' },
  approved: { backgroundColor: '#10B98125' },
  state: { fontSize: 14, color: '#FFCB70' },
  green: { color: '#69E3BF' },
  mail: { width: 19, height: 19, tintColor: '#90CFFF' },
  arrow: { width: 22, height: 22, tintColor: '#C5E1FF' },
  back: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', minHeight: 44, gap: 8 },
  stats: { flexDirection: 'row', gap: 0, paddingHorizontal: 5, paddingVertical: 22 },
  stat: { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 3 },
  divider: { borderLeftWidth: 1, borderColor: '#AADEFF40' },
});

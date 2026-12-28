import { Alert } from '../lib/alerts';
import type { RealtimeChannel } from '@supabase/supabase-js';
import * as Location from 'expo-location';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, RefreshControl, StyleSheet, Switch, Text, View } from 'react-native';
import { glass, Heading, Page } from './Surface';
import { createRefreshQueue } from '../lib/refreshQueue';
import { realtimeFallback } from '../lib/realtimeFallback';
import { supabase } from '../lib/supabase';
import { color } from '../lib/theme';
import { serviceLabels, statusLabels, vehicleLabels, type ServiceRequest } from '../lib/types';
import { ActionButton } from './ActionButton';
import { ProviderInvitation } from './ProviderInvitation';

type ProviderProfile = {
  verification_status: 'pending' | 'approved' | 'rejected';
  is_online: boolean;
  services: string[];
  vehicle_types: string[];
  city: string;
  current_lat: number | null;
  current_lng: number | null;
};
type RequestCard = Pick<ServiceRequest,
  'id' | 'status' | 'vehicle_type' | 'service_type' | 'pickup_reference' | 'description' | 'pickup_lat' | 'pickup_lng' | 'needs_crane' | 'wheels'>;

const requestFields = 'id, status, vehicle_type, service_type, pickup_reference, description, pickup_lat, pickup_lng, needs_crane, wheels';
const activeStatuses = ['accepted', 'on_the_way', 'arrived'];
const broadcastTopic = 'provider-open-requests';

function distanceOrder(request: RequestCard, latitude: number, longitude: number) {
  const toRadians = Math.PI / 180;
  return Math.sin((request.pickup_lat - latitude) * toRadians / 2) ** 2
    + Math.cos(latitude * toRadians) * Math.cos(request.pickup_lat * toRadians)
    * Math.sin((request.pickup_lng - longitude) * toRadians / 2) ** 2;
}

export function ProviderHome({ userId, verified, refreshIdentity }: {
  userId: string;
  verified: boolean;
  refreshIdentity: () => void;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [assigned, setAssigned] = useState<RequestCard[]>([]);
  const [open, setOpen] = useState<RequestCard[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [changingOnline, setChangingOnline] = useState(false);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [realtimeOffline, setRealtimeOffline] = useState(false);
  const loadVersion = useRef(0);
  const availabilityVersion = useRef(0);
  const lastUnsubscribe = useRef<Promise<unknown>>(Promise.resolve());
  const busy = useRef(false);

  const approved = profile?.verification_status === 'approved';
  const online = approved && profile.is_online;

  const load = useCallback(async () => {
    if (!supabase) return;
    const client = supabase;
    const version = ++loadVersion.current;
    try {
      const { data, error } = await client.from('provider_profiles')
        .select('verification_status, is_online, services, vehicle_types, city, current_lat, current_lng')
        .eq('id', userId).abortSignal(AbortSignal.timeout(12000)).maybeSingle<ProviderProfile>();
      if (version !== loadVersion.current) return;
      if (error) throw error;
      setProfile(data);
      if (!data) {
        setLoadError('No encontramos tu perfil de proveedor.');
        return;
      }
      if (data.verification_status !== 'approved') {
        setAssigned([]);
        setOpen([]);
        setLoadError(null);
        return;
      }
      const [myServices, openServices] = await Promise.all([
        client.from('service_requests').select(requestFields)
          .eq('provider_id', userId).in('status', activeStatuses).order('updated_at', { ascending: false })
          .abortSignal(AbortSignal.timeout(12000))
          .overrideTypes<RequestCard[], { merge: false }>(),
        data.is_online && data.services.length && data.vehicle_types.length
          ? client.from('service_requests').select(requestFields)
            .eq('status', 'open').is('provider_id', null)
            .in('service_type', data.services).in('vehicle_type', data.vehicle_types)
            .order('created_at', { ascending: false }).abortSignal(AbortSignal.timeout(12000))
            .overrideTypes<RequestCard[], { merge: false }>()
          : Promise.resolve({ data: [] as RequestCard[], error: null }),
      ]);
      if (version !== loadVersion.current) return;
      if (!myServices.error) setAssigned(myServices.data);
      if (!openServices.error) {
        const { current_lat: lat, current_lng: lng } = data;
        setOpen(lat === null || lng === null ? openServices.data
          : openServices.data.map(request => ({ request, distance: distanceOrder(request, lat, lng) }))
            .sort((a, b) => a.distance - b.distance).map(item => item.request));
      }
      setLoadError(myServices.error || openServices.error ? 'No pudimos cargar todas las solicitudes.' : null);
    } catch {
      if (version === loadVersion.current) setLoadError('No pudimos actualizar el panel. Vuelve a actualizar.');
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void load();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void load();
    });
    return () => { listener.remove(); loadVersion.current += 1; };
  }, [load]));

  useFocusEffect(useCallback(() => {
    if (!supabase || !online) return;
    const client = supabase;
    let active = true;
    let channel: RealtimeChannel | undefined;
    const updates = createRefreshQueue(load);
    const fallback = realtimeFallback(updates.refresh);
    setRealtimeOffline(false);

    async function subscribe() {
      await lastUnsubscribe.current;
      await client.realtime.setAuth();
      if (!active) return;
      channel = client.channel(broadcastTopic, { config: { private: true } })
        .on('broadcast', { event: 'open-requests-changed' }, () => { void updates.refresh(); })
        .subscribe((status) => {
          if (!active) return;
          setRealtimeOffline(status !== 'SUBSCRIBED');
          fallback.status(status);
        });
    }
    void subscribe().catch(() => { if (active) setRealtimeOffline(true); });
    return () => {
      active = false;
      fallback.stop();
      updates.stop();
      if (channel) lastUnsubscribe.current = client.removeChannel(channel).catch(() => undefined);
    };
  }, [load, online]));

  async function refresh() {
    setRefreshing(true);
    try {
      refreshIdentity();
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  async function updateLocation(version: number) {
    if (!supabase) return;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted || version !== availabilityVersion.current) return;
      const location = await Location.getLastKnownPositionAsync({ maxAge: 120_000, requiredAccuracy: 1000 })
        ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (version !== availabilityVersion.current) return;
      const { error } = await supabase.from('provider_profiles').update({
        current_lat: location.coords.latitude,
        current_lng: location.coords.longitude,
        location_updated_at: new Date(location.timestamp).toISOString(),
      }).eq('id', userId).eq('is_online', true).eq('verification_status', 'approved')
        .abortSignal(AbortSignal.timeout(12000));
      if (!error && version === availabilityVersion.current) await load();
    } catch {
      // La ubicación es opcional: el proveedor puede seguir en línea.
    }
  }

  async function setAvailability(isOnline: boolean) {
    if (!supabase || !approved || busy.current) return;
    busy.current = true;
    const version = ++availabilityVersion.current;
    setChangingOnline(true);
    setActionError(null);
    try {
      const { data, error } = await supabase.from('provider_profiles').update({ is_online: isOnline })
        .eq('id', userId).eq('verification_status', 'approved').select('is_online')
        .abortSignal(AbortSignal.timeout(12000)).maybeSingle();
      if (error || !data) throw error ?? new Error('Perfil no disponible');
      if (!isOnline) setOpen([]);
      await load();
      if (isOnline) void updateLocation(version);
    } catch {
      setActionError('No pudimos cambiar tu disponibilidad. Actualiza el panel e inténtalo de nuevo.');
      await load();
    } finally {
      busy.current = false;
      setChangingOnline(false);
    }
  }

  function openActive(id: string) {
    router.push({ pathname: '/(app)/provider/active/[id]', params: { id } });
  }

  async function accept(id: string) {
    if (!supabase || !online || busy.current) return;
    busy.current = true;
    setAcceptingId(id);
    setActionError(null);
    try {
      const { data, error } = await supabase.from('service_requests')
        .update({ provider_id: userId, status: 'accepted' })
        .eq('id', id).eq('status', 'open').is('provider_id', null).select('id')
        .abortSignal(AbortSignal.timeout(12000)).maybeSingle<Pick<ServiceRequest, 'id'>>();
      if (error) throw error;
      if (data) {
        openActive(data.id);
      } else {
        setActionError('La solicitud ya no está disponible. Es posible que otro proveedor la haya aceptado.');
        await load();
      }
    } catch {
      setActionError('No pudimos aceptar el servicio. Actualiza el panel para comprobar si se asignó.');
      await load();
    } finally {
      busy.current = false;
      setAcceptingId(null);
    }
  }

  return (
    <Page embedded
      refreshControl={(
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          colors={[color.gold]}
          tintColor={color.gold}
          progressBackgroundColor={color.card}
        />
      )}
    >
      <Heading title="Panel de proveedor" label="Disponibilidad y servicios" icon="shield" />
      {Platform.OS === 'web' && <ActionButton title={refreshing ? 'Actualizando…' : 'Actualizar panel'} disabled={refreshing} onPress={() => void refresh()} />}
      {!verified && <Text style={glass.body}>Para recibir nuevos servicios, revisa tu identidad en Perfil.</Text>}
      {!profile && !loadError && <ActivityIndicator accessibilityLabel="Cargando perfil de proveedor" color={color.gold} />}
      {verified && profile?.verification_status === 'pending' && (
        <View style={styles.card}>
          <Text style={styles.highlight}>Tu cuenta está en revisión</Text>
          <Text style={styles.text}>Después de la entrevista y la prueba presencial, activa tu perfil con tu invitación.</Text>
          <ProviderInvitation onActivated={() => void load()} />
        </View>
      )}
      {profile?.verification_status === 'rejected' && (
        <View style={styles.card}>
          <Text style={styles.rejected}>Tu cuenta no fue aprobada</Text>
          <Text style={styles.text}>No puedes ponerte en línea. Consulta con el equipo de SinVararse.</Text>
        </View>
      )}
      {approved && (verified || assigned.length > 0 || online) && (
        <View style={[styles.card, styles.availability]}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.heading, online && styles.online]}>{online ? 'En línea' : 'Desconectado'}</Text>
            <Text style={glass.body}>{!verified ? 'Solo servicios ya asignados' : online ? 'Recibiendo solicitudes' : 'Activa tu disponibilidad'}</Text>
          </View>
          <Switch
            accessibilityLabel="Disponibilidad del proveedor"
            trackColor={{ false: color.border, true: color.gold }}
            thumbColor={online ? color.ink : color.muted}
            ios_backgroundColor={color.border}
            value={online}
            disabled={changingOnline || acceptingId !== null}
            onValueChange={(value) => { void setAvailability(value); }}
          />
        </View>
      )}
      {loadError && <Text accessibilityLiveRegion="polite" style={styles.error}>{loadError}</Text>}
      {actionError && <Text accessibilityLiveRegion="polite" style={styles.error}>{actionError}</Text>}
      {approved && assigned.map((request) => (
        <View key={request.id} style={[styles.card, styles.assigned]}>
          <Text style={styles.highlight}>Servicio activo · {statusLabels[request.status]}</Text>
          <Text style={styles.text}>{serviceLabels[request.service_type]} · {request.pickup_reference}</Text>
          <ActionButton variant="primary" title="Abrir Servicio Activo" onPress={() => openActive(request.id)} />
        </View>
      ))}
      {verified && online && profile && (
        <>
          <Text style={glass.kicker}>Solicitudes abiertas · {open.length}</Text>
          {realtimeOffline && <Text style={styles.error}>Sin conexión en tiempo real. Actualiza el panel.</Text>}
          {!profile.services.length || !profile.vehicle_types.length ? (
            <Text style={styles.text}>Aún no hay servicios o vehículos configurados para tu cuenta.</Text>
          ) : !open.length && !loadError ? (
            <View style={glass.card}><Text style={glass.body}>No hay solicitudes compatibles por ahora.</Text></View>
          ) : null}
          {open.map((request) => (
            <View key={request.id} style={styles.card}>
              <Heading label={vehicleLabels[request.vehicle_type]} title={serviceLabels[request.service_type]} icon={request.service_type} />
              {request.service_type === 'grua' && <>
                <Text style={glass.kicker}>{request.needs_crane ? 'Grúa especializada requerida' : 'Remolque sujeto a evaluación'}</Text>
                <Text style={glass.body}>{request.wheels === 'blocked' ? 'Ruedas bloqueadas.' :
                  request.wheels === 'free' ? 'El cliente indica que las ruedas giran.' : 'Estado de ruedas desconocido.'}
                  {' '}Verifica peso, frenos, dirección, transmisión y capacidad del equipo antes de aceptar.</Text>
              </>}
              <Text style={glass.label}>{request.pickup_reference}</Text>
              <Text style={styles.text}>{request.description}</Text>
              <ActionButton
                variant="primary"
                title={acceptingId === request.id ? 'Aceptando…' : 'Aceptar servicio'}
                disabled={acceptingId !== null || changingOnline}
                onPress={() => {
                  if (request.service_type !== 'grua') return void accept(request.id);
                  Alert.alert('¿Tienes el equipo adecuado?', 'Confirma la capacidad de tu equipo. No remolques si hay dudas de seguridad.', [
                    { text: 'Volver', style: 'cancel' }, { text: 'Confirmar y aceptar', onPress: () => void accept(request.id) },
                  ]);
                }}
              />
            </View>
          ))}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  heading: { color: color.text, fontSize: 18, fontWeight: '700' },
  highlight: { color: color.goldSoft, fontSize: 18, fontWeight: '700' },
  rejected: { color: color.danger, fontSize: 18, fontWeight: '700' },
  text: { color: color.secondary, fontSize: 16 },
  error: { color: color.danger, fontSize: 16 },
  card: glass.card,
  online: { color: color.success },
  availability: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  assigned: { borderColor: color.goldDeep, backgroundColor: color.elevated },
});

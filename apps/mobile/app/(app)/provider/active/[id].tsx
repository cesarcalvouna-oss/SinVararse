import { Alert } from '../../../../src/lib/alerts';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useId, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { glass, Heading, Page } from '../../../../src/components/Surface';
import { createRefreshQueue } from '../../../../src/lib/refreshQueue';
import { realtimeFallback } from '../../../../src/lib/realtimeFallback';
import { ActionButton } from '../../../../src/components/ActionButton';
import { useSession } from '../../../../src/lib/auth';
import { openGoogleMaps, openWaze, openWhatsApp } from '../../../../src/lib/externalLinks';
import { supabase } from '../../../../src/lib/supabase';
import { color } from '../../../../src/lib/theme';
import { serviceLabels, statusLabels, vehicleLabels, type Profile, type RequestStatus, type ServiceRequest } from '../../../../src/lib/types';

type ClientContact = Pick<Profile, 'full_name' | 'phone_whatsapp'>;
type Availability = { verification_status: 'pending' | 'approved' | 'rejected'; is_online: boolean };

const nextStatus: Partial<Record<RequestStatus, RequestStatus>> = {
  accepted: 'on_the_way',
  on_the_way: 'arrived',
  arrived: 'completed',
};

export default function ActiveServiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const providerId = useSession()?.user.id;
  if (!providerId || typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return <View style={styles.container}><Text style={styles.text}>Solicitud no válida.</Text></View>;
  }

  return <ActiveService key={`${providerId}:${id}`} id={id} providerId={providerId} />;
}

function ActiveService({ id, providerId }: { id: string; providerId: string }) {
  const router = useRouter();
  const subscriptionId = useId();
  const [request, setRequest] = useState<ServiceRequest | null | undefined>(undefined);
  const [contact, setContact] = useState<ClientContact | null | undefined>(undefined);
  const [contactError, setContactError] = useState(false);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    if (!supabase) return;
    const client = supabase;
    const version = ++loadVersion.current;
    try {
      const { data, error } = await client.from('service_requests').select('*')
        .eq('id', id).eq('provider_id', providerId).maybeSingle<ServiceRequest>();
      if (version !== loadVersion.current) return;
      if (error) throw error;
      setRequest(data);
      setLoadError(null);
      if (!data || !nextStatus[data.status]) {
        setContact(null);
        setContactError(false);
        return;
      }

      const [provider, customer] = await Promise.all([
        client.from('provider_profiles').select('verification_status, is_online')
          .eq('id', providerId).maybeSingle<Availability>(),
        client.rpc('request_client_contact', { request_uuid: id }).maybeSingle<ClientContact>(),
      ]);
      if (version !== loadVersion.current) return;
      setAvailability(provider.data);
      setContact(customer.data);
      setContactError(Boolean(customer.error));
      if (provider.error) setLoadError('No pudimos consultar tu disponibilidad.');
    } catch {
      if (version === loadVersion.current) setLoadError('No pudimos cargar el servicio. Inténtalo de nuevo.');
    }
  }, [id, providerId]);

  useFocusEffect(useCallback(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    const updates = createRefreshQueue(load);
    const fallback = realtimeFallback(updates.refresh);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void updates.refresh();
    });
    const channel = client.channel(`provider-service:${id}:${subscriptionId}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'service_requests', filter: `id=eq.${id}`,
      }, () => { if (active) void updates.refresh(); })
      .subscribe((status) => { if (active) fallback.status(status); });
    void updates.refresh();
    return () => {
      active = false;
      fallback.stop();
      listener.remove();
      updates.stop();
      loadVersion.current += 1;
      void client.removeChannel(channel).catch(() => undefined);
    };
  }, [id, load, subscriptionId]));

  const canAdvance = availability?.verification_status === 'approved' && availability.is_online;

  async function advance(recommendTowing = false) {
    if (!supabase || !request || !canAdvance || busy.current) return;
    const status = nextStatus[request.status];
    if (!status) return;
    busy.current = true;
    setSaving(true);
    setActionError(null);
    try {
      const { data, error } = await supabase.from('service_requests')
        .update(recommendTowing ? { status, towing_recommended: true } : { status })
        .eq('id', id).eq('provider_id', providerId).eq('status', request.status).select('*').maybeSingle<ServiceRequest>();
      if (error) throw error;
      if (data) {
        setRequest(data);
        if (data.status === 'completed') setContact(null);
        await load();
      } else {
        setActionError('No se actualizó el estado. Tal vez cambió el servicio o te desconectaste.');
        await load();
      }
    } catch {
      setActionError('No pudimos actualizar el estado. Consulta el estado actual antes de reintentar.');
      await load();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const point = request ? { latitude: request.pickup_lat, longitude: request.pickup_lng } : null;
  const next = request && nextStatus[request.status];
  const phone = contact?.phone_whatsapp;
  const goToPanel = () => router.dismissTo('/(app)/home');

  return (
    <Page>
      {request === undefined && !loadError && <ActivityIndicator accessibilityLabel="Cargando servicio" color={color.gold} />}
      {request === null && !loadError && <Text style={styles.text}>No encontramos un servicio asignado a tu cuenta.</Text>}
      {loadError && <Text accessibilityLiveRegion="polite" style={styles.error}>{loadError}</Text>}
      {actionError && <Text accessibilityLiveRegion="polite" style={styles.error}>{actionError}</Text>}
      {(loadError || contactError) && <ActionButton title="Actualizar servicio" onPress={() => { void load(); }} />}
      {request && point && (
        <>
          <Heading label={`${serviceLabels[request.service_type]} · ${vehicleLabels[request.vehicle_type]}`}
            title={statusLabels[request.status]} icon={request.service_type} />
          <View style={styles.card}>
            <Text style={glass.kicker}>Punto de encuentro</Text>
            <Text style={glass.label}>{request.pickup_reference}</Text>
            {next && <Text style={styles.text}>Cliente: {contact?.full_name ?? (contact === undefined && !contactError ? 'Cargando…' : 'No disponible')}</Text>}
            <Text style={styles.text}>{request.description}</Text>
          </View>
          {next && (
            <>
              <ActionButton icon="route" title="Cómo llegar" onPress={() => Alert.alert('Elige tu navegador', request.pickup_reference, [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Google Maps', onPress: () => void openGoogleMaps(point).catch(showLinkError) },
                { text: 'Waze', onPress: () => void openWaze(point).catch(showLinkError) },
              ])} />
              {phone ? (
                <ActionButton title="WhatsApp" onPress={() => {
                  void openWhatsApp(point, phone, 'Hola, soy tu proveedor de auxilio. Este es el punto de encuentro:').catch(showLinkError);
                }} />
              ) : contactError ? (
                <Text style={styles.error}>No pudimos cargar el contacto del cliente.</Text>
              ) : contact !== undefined ? (
                <Text style={styles.text}>No hay un número de WhatsApp disponible.</Text>
              ) : null}
              {availability && !canAdvance && (
                <Text style={styles.text}>Debes tener la cuenta aprobada y estar en línea para cambiar el estado.</Text>
              )}
              <ActionButton
                variant="primary"
                title={saving ? 'Actualizando…' : next === 'completed' ? 'Finalizar servicio' : statusLabels[next]}
                disabled={saving || !canAdvance}
                onPress={() => { void advance(); }}
              />
              {request.service_type === 'mecanico' && next === 'completed' &&
                <ActionButton title="Finalizar y recomendar grúa" disabled={saving || !canAdvance}
                  onPress={() => Alert.alert('¿No se puede reparar aquí?',
                    'Terminarás la visita. Solo el cliente podrá solicitar la grúa. No se hará ningún cobro automático.',
                    [{ text: 'Volver', style: 'cancel' }, { text: 'Finalizar y recomendar', onPress: () => void advance(true) }])} />}
            </>
          )}
          {request.status === 'completed' && <Text style={styles.success}>{request.towing_recommended ?
            'Visita finalizada. Recomendaste una grúa al cliente.' : 'Servicio completado correctamente.'}</Text>}
        </>
      )}
      {!router.canGoBack() && <ActionButton title="Volver al panel" onPress={goToPanel} />}
    </Page>
  );
}

function showLinkError() {
  Alert.alert('No se pudo abrir la aplicación');
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: color.canvas, padding: 20, gap: 12 },
  text: { color: color.secondary, fontSize: 16 },
  error: { color: color.danger, fontSize: 16 },
  success: { color: color.success, fontSize: 18, fontWeight: '700' },
  card: glass.card,
});

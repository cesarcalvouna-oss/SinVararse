import { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { serviceLabels, statusLabels, type ServiceRequest } from '../lib/types';
import { supabase } from '../lib/supabase';
import { color } from '../lib/theme';
import { ActionButton } from './ActionButton';
import { glass, icons } from './Surface';

export type RecentJob = Pick<ServiceRequest, 'id' | 'created_at' | 'service_type' | 'status'> & { providing: boolean };

export function Complaint({ jobs }: { jobs: RecentJob[] }) {
  const [visible, setVisible] = useState(false);
  const [job, setJob] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [ticket, setTicket] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const content = message.trim();
  const count = Array.from(content).length;
  const valid = count >= 10 && count <= 1200;

  function close() {
    if (sending.current) return;
    setVisible(false);
    setTicket('');
    setMessage('');
    setJob(null);
    setError('');
  }

  async function send() {
    if (sending.current || !supabase || !valid) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const { data, error } = await supabase.rpc('send_complaint', { message: content, job });
      if (error?.code === 'PT429') setError('Has enviado cinco reclamos en una hora. Inténtalo más tarde.');
      else if (error?.code === '22023') setError('Escribe entre 10 y 1200 caracteres.');
      else if (error?.code === '42501') setError('Confirma tu correo y comprueba que el servicio sea tuyo.');
      else if (error || !data) throw Error();
      else setTicket(data);
    } catch {
      setError('No pudimos confirmar el envío. Revisa tu conexión.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Enviar reclamo" onPress={() => setVisible(true)}
      style={({ pressed }) => [styles.flag, pressed && glass.selected]}>
      <Image source={icons.route} style={styles.icon} />
      <Text style={styles.caption}>Reclamo</Text>
    </Pressable>
    <Modal transparent animationType="fade" visible={visible} onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled">
          <View style={[glass.card, styles.dialog]}>
            <Text style={glass.kicker}>Buzón de administración</Text>
            {ticket ? <>
              <Text accessibilityLiveRegion="polite" style={glass.title}>Reclamo enviado</Text>
              <Text style={glass.body}>El equipo de SinVararse recibió tu mensaje. Guarda esta referencia:</Text>
              <Text selectable style={glass.label}>{ticket}</Text>
              <ActionButton title="Listo" onPress={close} />
            </> : <>
              <Text accessibilityRole="header" style={glass.title}>Nuevo reclamo</Text>
              <Text style={glass.body}>Solo administración verá tu mensaje y los datos de tu cuenta. No incluyas claves ni datos bancarios.</Text>
              <Text style={glass.label}>¿Qué ocurrió?</Text>
              <TextInput accessibilityLabel="Mensaje del reclamo" multiline maxLength={2400} editable={!busy}
                style={[glass.input, styles.input]} value={message} onChangeText={setMessage}
                placeholder="Cuéntanos los detalles…" placeholderTextColor={color.muted} />
              <Text style={[styles.count, count > 1200 && glass.error]}>
                {count > 1200 ? 'Acorta el mensaje' : 'Mínimo 10 caracteres'} · {count}/1200
              </Text>
              {!!jobs.length && <>
                <Text style={glass.label}>Servicio relacionado (opcional)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
                  {[null, ...jobs].map(item => {
                    const id = item?.id ?? null;
                    return <Pressable key={id ?? 'general'} disabled={busy} accessibilityRole="radio"
                      aria-checked={job === id} onPress={() => setJob(id)} style={[styles.choice, job === id && glass.selected]}>
                      <Text style={glass.label}>{item ? serviceLabels[item.service_type] : 'General'}</Text>
                      {item && <Text style={styles.count}>{new Date(item.created_at).toLocaleString('es-VE', {
                        timeZone: 'America/Caracas', dateStyle: 'short', timeStyle: 'short',
                      })} · {statusLabels[item.status]}</Text>}
                    </Pressable>;
                  })}
                </ScrollView>
              </>}
              {!!error && <Text accessibilityLiveRegion="polite" style={glass.error}>{error}</Text>}
              <ActionButton title={busy ? 'Enviando…' : 'Enviar al buzón'} variant="primary" disabled={busy || !valid} onPress={() => void send()} />
              <ActionButton title="Cancelar" onPress={close} disabled={busy} />
            </>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  flag: { ...glass.badge, width: 78, height: 64, gap: 4 },
  icon: { width: 24, height: 24, tintColor: '#FFCA66' },
  caption: { color: '#FFDA90', fontSize: 12, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: '#020813D9' },
  center: { flexGrow: 1, paddingHorizontal: 14, paddingVertical: 44, justifyContent: 'center', alignItems: 'center' },
  dialog: { width: '100%', maxWidth: 490, backgroundColor: '#10223B' },
  input: { minHeight: 110, maxHeight: 180, textAlignVertical: 'top' },
  count: { fontSize: 12, color: color.secondary },
  choice: { ...glass.card, justifyContent: 'center', gap: 4, borderRadius: 18, padding: 12 },
});

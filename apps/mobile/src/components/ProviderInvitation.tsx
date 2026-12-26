import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSession } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { color } from '../lib/theme';
import { ActionButton } from './ActionButton';

export function ProviderInvitation({ onActivated }: { onActivated: () => void }) {
  const user = useSession()?.user;
  const [account, setAccount] = useState<'loading' | 'admin' | 'candidate' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible || !supabase) return;
    let active = true;
    setAccount('loading');
    void supabase.rpc('is_invitation_admin').abortSignal(AbortSignal.timeout(10000))
      .then(({ data, error }) => {
        if (active) setAccount(error || typeof data !== 'boolean' ? 'error' : data ? 'admin' : 'candidate');
      }, () => { if (active) setAccount('error'); });
    return () => { active = false; };
  }, [visible, user?.id, attempt]);

  function close() {
    setVisible(false);
    setAccount('loading');
    setCode('');
    setError('');
  }

  async function activate() {
    if (!supabase || busy || !code.trim()) return;
    setBusy(true);
    setError('');
    try {
      const { data, error } = await supabase.rpc('redeem_provider_invitation', { invitation_code: code.trim() })
        .abortSignal(AbortSignal.timeout(15000));
      if (error) throw error;
      if (data === 'activated') {
        close();
        onActivated();
      } else if (data === 'active_request') {
        setError('Termina tus servicios pendientes. Si aún buscas ayuda, puedes cancelar la solicitud desde Seguimiento.');
      } else {
        setError('Código incorrecto, vencido, usado o de otra cuenta. Consulta con SinVararse.');
      }
    } catch {
      setError('No pudimos confirmar la activación. Vuelve a abrir la app para comprobar tu perfil antes de reintentar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ActionButton title="Afiliarme como proveedor" onPress={() => setVisible(true)} />
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!busy) close(); }}>
        <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
            <View style={styles.card}>
              <Text style={styles.title}>Activar perfil de proveedor</Text>
              <Text style={styles.account}>{user?.email}</Text>
              {account === 'loading' ? (
                <>
                  <Text style={styles.text}>Verificando la cuenta…</Text>
                  <ActionButton title="Cancelar" onPress={close} />
                </>
              ) : account === 'error' ? (
                <>
                  <Text style={styles.error}>No pudimos verificar tu cuenta. Comprueba tu conexión.</Text>
                  <ActionButton title="Reintentar" onPress={() => setAttempt(n => n + 1)} />
                  <ActionButton title="Cancelar" onPress={close} />
                </>
              ) : account === 'admin' ? (
                <>
                  <Text style={styles.text}>
                    Esta cuenta administra las invitaciones y no puede invitarse a sí misma.
                    Para probar como proveedor, registra y confirma otro correo en la app.
                  </Text>
                  <Text style={styles.text}>
                    Genera la invitación para ese correo desde el panel de afiliación.
                    Luego entra en la app con esa segunda cuenta para canjear el código.
                  </Text>
                  <ActionButton title="Entendido" onPress={close} />
                </>
              ) : (
                <>
                  <Text style={styles.text}>
                    Tras aprobar la entrevista y la prueba presencial, usa el código emitido para este correo.
                    Dura 48 horas y no es tu contraseña.
                  </Text>
                  <Text style={styles.text}>Al activarlo, esta cuenta pasará de pedir auxilio a prestar servicios.</Text>
                  <TextInput
                    accessibilityLabel="Código de invitación"
                    placeholder="Pega tu código de invitación"
                    placeholderTextColor={color.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="off"
                    secureTextEntry
                    editable={!busy}
                    value={code}
                    onChangeText={setCode}
                    style={styles.input}
                  />
                  {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
                  <ActionButton
                    variant="primary"
                    title={busy ? 'Verificando…' : 'Activar como proveedor'}
                    disabled={busy || !code.trim()}
                    onPress={() => void activate()}
                  />
                  <ActionButton title="Cancelar" disabled={busy} onPress={close} />
                </>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#000B' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: { padding: 18, gap: 14, borderRadius: 20, backgroundColor: color.card, borderColor: color.border, borderWidth: 1 },
  title: { fontWeight: '700', fontSize: 22, color: color.goldSoft },
  account: { fontSize: 16, fontWeight: '600', color: color.text },
  text: { fontSize: 15, lineHeight: 22, color: color.secondary },
  input: { minHeight: 48, borderRadius: 12, backgroundColor: color.field, color: color.text, paddingHorizontal: 12 },
  error: { color: color.danger, fontSize: 15 },
});

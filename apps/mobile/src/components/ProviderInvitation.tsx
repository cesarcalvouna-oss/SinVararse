import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { color } from '../lib/theme';
import { ActionButton } from './ActionButton';

export function ProviderInvitation({ onActivated }: { onActivated: () => void }) {
  const [visible, setVisible] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function close() {
    setVisible(false);
    setCode('');
    setError('');
  }

  async function activate() {
    if (!supabase || busy || !code.trim()) return;
    setBusy(true);
    setError('');
    try {
      const { data, error } = await supabase.rpc('redeem_provider_invitation', { invitation_code: code.trim() });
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
      setError('No pudimos verificar el código. Revisa tu conexión y vuelve a intentarlo.');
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
              <Text style={styles.text}>
                Al aprobar la entrevista y la prueba presencial, SinVararse te entrega un código personal válido por 48 horas.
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
  text: { fontSize: 15, lineHeight: 22, color: color.secondary },
  input: { minHeight: 48, borderRadius: 12, backgroundColor: color.field, color: color.text, paddingHorizontal: 12 },
  error: { color: color.danger, fontSize: 15 },
});

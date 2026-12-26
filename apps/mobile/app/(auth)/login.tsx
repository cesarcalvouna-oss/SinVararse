import type { AuthError } from '@supabase/supabase-js';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '../../src/components/ActionButton';
import { supabase } from '../../src/lib/supabase';
import { color } from '../../src/lib/theme';

const logoSource = require('../../assets/icon.png');

type Role = 'client' | 'provider';
type Feedback = { kind: 'error' | 'info'; message: string };

function authErrorMessage(error: AuthError) {
  switch (error.code) {
    case 'invalid_credentials':
      return 'El correo o la contraseña no son correctos.';
    case 'email_not_confirmed':
      return 'Confirma tu correo antes de iniciar sesión.';
    case 'user_already_exists':
    case 'email_exists':
      return 'Ese correo ya está registrado. Intenta iniciar sesión.';
    case 'weak_password':
      return 'La contraseña no cumple los requisitos de seguridad.';
    case 'email_address_invalid':
      return 'Revisa que el correo tenga un formato válido.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Hay demasiados intentos. Espera unos minutos y vuelve a intentar.';
    default:
      return 'No pudimos completar la operación. Revisa tu conexión e inténtalo de nuevo.';
  }
}

export default function LoginScreen() {
  const [isRegistration, setIsRegistration] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('client');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!supabase || submitting) return;

    const normalizedEmail = email.trim();
    const normalizedPhone = phone.trim();
    const normalizedName = fullName.trim();
    if (!normalizedEmail || !password || (isRegistration && !normalizedName)) {
      setFeedback({ kind: 'error', message: 'Completa todos los campos.' });
      return;
    }
    if (isRegistration && !/^\+[1-9][0-9]{1,14}$/.test(normalizedPhone)) {
      setFeedback({ kind: 'error', message: 'Escribe el WhatsApp en formato internacional, por ejemplo +58414…' });
      return;
    }
    if (isRegistration && password.length < 6) {
      setFeedback({ kind: 'error', message: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      if (isRegistration) {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: { data: { full_name: normalizedName, phone_whatsapp: normalizedPhone, role } },
        });
        if (error) {
          setFeedback({ kind: 'error', message: authErrorMessage(error) });
        } else if (!data.session) {
          setIsRegistration(false);
          setPassword('');
          setFeedback({
            kind: 'info',
            message: 'Revisa tu correo y abre el enlace de confirmación. Luego vuelve aquí e inicia sesión.',
          });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) setFeedback({ kind: 'error', message: authErrorMessage(error) });
      }
    } catch {
      setFeedback({ kind: 'error', message: 'No se pudo conectar. Inténtalo de nuevo.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safe}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <Image
              accessibilityLabel="Logo de SinVararse"
              resizeMode="contain"
              source={logoSource}
              style={styles.logo}
            />
            <Text style={styles.kicker}>ASISTENCIA VIAL · SAN CRISTÓBAL, TÁCHIRA</Text>
            <Text style={styles.subtitle}>Grúa, traslado y mecánico al sitio cuando más lo necesitas</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.tabs} accessibilityRole="tablist">
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: !isRegistration, disabled: submitting }}
                disabled={submitting}
                onPress={() => {
                  setIsRegistration(false);
                  setFeedback(null);
                }}
                style={[styles.tab, !isRegistration && styles.activeTab]}
              >
                <Text style={[styles.tabText, !isRegistration && styles.activeTabText]}>Iniciar sesión</Text>
              </Pressable>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: isRegistration, disabled: submitting }}
                disabled={submitting}
                onPress={() => {
                  setIsRegistration(true);
                  setFeedback(null);
                }}
                style={[styles.tab, isRegistration && styles.activeTab]}
              >
                <Text style={[styles.tabText, isRegistration && styles.activeTabText]}>Registrarse</Text>
              </Pressable>
            </View>

            {isRegistration && (
              <>
                <Text style={styles.label}>Nombre completo</Text>
                <TextInput
                  accessibilityLabel="Nombre completo"
                  autoComplete="name"
                  editable={!submitting}
                  keyboardAppearance="dark"
                  onChangeText={setFullName}
                  placeholder="Tu nombre y apellido"
                  placeholderTextColor={color.muted}
                  selectionColor={color.goldSoft}
                  style={styles.input}
                  value={fullName}
                />
                <Text style={styles.label}>Teléfono WhatsApp</Text>
                <TextInput
                  accessibilityLabel="Teléfono WhatsApp"
                  autoComplete="tel"
                  editable={!submitting}
                  keyboardAppearance="dark"
                  keyboardType="phone-pad"
                  onChangeText={setPhone}
                  placeholder="+58414…"
                  placeholderTextColor={color.muted}
                  selectionColor={color.goldSoft}
                  style={styles.input}
                  value={phone}
                />
                <Text style={styles.label}>Quiero registrarme como</Text>
                <View style={styles.roles} accessibilityRole="radiogroup">
                  {(['client', 'provider'] as const).map((option) => (
                    <Pressable
                      key={option}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: role === option, disabled: submitting }}
                      disabled={submitting}
                      onPress={() => setRole(option)}
                      style={[styles.role, role === option && styles.activeRole]}
                    >
                      <Text style={[styles.roleText, role === option && styles.activeRoleText]}>
                        {option === 'client' ? 'Cliente' : 'Proveedor'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            <Text style={styles.label}>Correo electrónico</Text>
            <TextInput
              accessibilityLabel="Correo electrónico"
              autoCapitalize="none"
              autoComplete="email"
              editable={!submitting}
              keyboardAppearance="dark"
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="correo@ejemplo.com"
              placeholderTextColor={color.muted}
              selectionColor={color.goldSoft}
              style={styles.input}
              value={email}
            />
            <Text style={styles.label}>Contraseña</Text>
            <TextInput
              accessibilityLabel="Contraseña"
              autoCapitalize="none"
              autoComplete={isRegistration ? 'new-password' : 'current-password'}
              editable={!submitting}
              keyboardAppearance="dark"
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={color.muted}
              secureTextEntry
              selectionColor={color.goldSoft}
              style={styles.input}
              value={password}
            />

            {feedback && (
              <Text accessibilityLiveRegion="polite" style={[styles.feedback, feedback.kind === 'error' && styles.error]}>
                {feedback.message}
              </Text>
            )}
            <View style={styles.submitWrap}>
              <ActionButton
                variant="primary"
                disabled={submitting}
                title={submitting ? 'Un momento…' : isRegistration ? 'Crear cuenta' : 'Iniciar sesión'}
                onPress={() => void submit()}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.canvas },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 18, backgroundColor: color.canvas },
  hero: { alignItems: 'center', gap: 10, paddingTop: 8 },
  logo: {
    width: 112,
    height: 112,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: color.gold,
  },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5, color: color.goldSoft, textAlign: 'center' },
  subtitle: { fontSize: 14, color: color.muted, textAlign: 'center', maxWidth: 300 },
  card: {
    gap: 12,
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.card,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: color.elevated,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: color.border,
    marginBottom: 4,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  activeTab: { backgroundColor: color.gold },
  tabText: { fontSize: 15, fontWeight: '600', color: color.secondary },
  activeTabText: { color: color.ink, fontWeight: '700' },
  label: { fontSize: 14, fontWeight: '600', color: color.secondary },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.field,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: color.text,
  },
  roles: { flexDirection: 'row', gap: 10 },
  role: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.field,
    borderRadius: 12,
    paddingVertical: 12,
  },
  activeRole: { backgroundColor: color.gold, borderColor: color.gold },
  roleText: { fontSize: 15, fontWeight: '600', color: color.secondary },
  activeRoleText: { color: color.ink, fontWeight: '700' },
  feedback: {
    color: color.goldSoft,
    backgroundColor: color.elevated,
    borderWidth: 1,
    borderColor: color.border,
    fontSize: 14,
    padding: 12,
    borderRadius: 12,
  },
  error: { color: color.danger, borderColor: color.danger },
  submitWrap: { marginTop: 4 },
});

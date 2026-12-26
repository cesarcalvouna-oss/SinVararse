import type { AuthError } from '@supabase/supabase-js';
import { useState } from 'react';
import { Button, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../../src/lib/supabase';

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
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{isRegistration ? 'Registrarse' : 'Iniciar sesión'}</Text>

      {isRegistration && (
        <>
          <Text style={styles.label}>Nombre completo</Text>
          <TextInput
            accessibilityLabel="Nombre completo"
            autoComplete="name"
            editable={!submitting}
            onChangeText={setFullName}
            style={styles.input}
            value={fullName}
          />
          <Text style={styles.label}>Teléfono WhatsApp</Text>
          <TextInput
            accessibilityLabel="Teléfono WhatsApp"
            autoComplete="tel"
            editable={!submitting}
            keyboardType="phone-pad"
            onChangeText={setPhone}
            placeholder="+58414…"
            placeholderTextColor="#59687a"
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
                <Text style={[styles.label, role === option && styles.activeRoleText]}>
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
        keyboardType="email-address"
        onChangeText={setEmail}
        style={styles.input}
        value={email}
      />
      <Text style={styles.label}>Contraseña</Text>
      <TextInput
        accessibilityLabel="Contraseña"
        autoCapitalize="none"
        autoComplete={isRegistration ? 'new-password' : 'current-password'}
        editable={!submitting}
        onChangeText={setPassword}
        secureTextEntry
        style={styles.input}
        value={password}
      />

      {feedback && (
        <Text accessibilityLiveRegion="polite" style={feedback.kind === 'error' ? styles.error : styles.label}>
          {feedback.message}
        </Text>
      )}
      <Button
        color="#175caa"
        disabled={submitting}
        title={submitting ? 'Un momento…' : isRegistration ? 'Crear cuenta' : 'Iniciar sesión'}
        onPress={() => void submit()}
      />
      <Pressable
        accessibilityRole="button"
        disabled={submitting}
        onPress={() => {
          setIsRegistration(!isRegistration);
          setFeedback(null);
        }}
        style={styles.toggle}
      >
        <Text style={styles.link}>
          {isRegistration ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Regístrate'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, gap: 12, backgroundColor: '#fff' },
  title: { fontSize: 30, fontWeight: '700', color: '#142238', marginBottom: 8 },
  label: { fontSize: 16, color: '#142238' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#758398',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#142238',
  },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  role: { borderWidth: 1, borderColor: '#758398', borderRadius: 8, padding: 12 },
  activeRole: { backgroundColor: '#175caa', borderColor: '#175caa' },
  activeRoleText: { color: '#fff', fontWeight: '600' },
  error: { color: '#9d2121', fontSize: 16 },
  toggle: { paddingVertical: 14, alignItems: 'center' },
  link: { color: '#175caa', fontSize: 16, fontWeight: '600' },
});

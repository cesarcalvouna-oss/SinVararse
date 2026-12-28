import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '../../src/components/ActionButton';
import { Welcome } from '../../src/components/Welcome';
import { LastClientService } from '../../src/components/LastClientService';
import { ProviderInvitation } from '../../src/components/ProviderInvitation';
import { useSession } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';
import { color } from '../../src/lib/theme';
import { roleLabels, type Profile, type ServiceType } from '../../src/lib/types';

export default function HomeScreen() {
  const user = useSession()?.user;
  if (!user) return null;
  return <AccountHome key={user.id} userId={user.id} email={user.email} />;
}

function AccountHome({ userId, email }: { userId: string; email?: string }) {
  const router = useRouter();
  const [started, setStarted] = useState(false);
  const [service, setService] = useState<ServiceType | null>(null);
  const [profile, setProfile] = useState<Pick<Profile, 'full_name' | 'role'> | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!started) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setStarted(false);
      return true;
    });
    return () => back.remove();
  }, [started]));

  useEffect(() => {
    if (!supabase || !userId) return;
    const client = supabase;
    let active = true;

    async function loadProfile() {
      try {
        const { data, error } = await client
          .from('profiles')
          .select('full_name, role')
          .eq('id', userId)
          .abortSignal(AbortSignal.timeout(12000))
          .maybeSingle<Pick<Profile, 'full_name' | 'role'>>();
        if (active) setProfile(error ? null : data);
      } catch {
        if (active) setProfile(null);
      }
    }

    void loadProfile();
    return () => { active = false; };
  }, [userId, attempt]);

  async function signOut() {
    if (!supabase || signingOut) return;
    setSigningOut(true);
    setSignOutError(false);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) setSignOutError(true);
    } catch {
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  }

  const signOutControls = (
    <View style={styles.signOut}>
      <ActionButton title="Pagos y calculadora" onPress={() => router.push('/(app)/payments')} />
      {signOutError && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          No pudimos cerrar la sesión. Inténtalo de nuevo.
        </Text>
      )}
      <ActionButton
        disabled={signingOut}
        onPress={() => void signOut()}
        title={signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
      />
    </View>
  );

  if (profile === undefined) {
    return <ActivityIndicator accessibilityLabel="Cargando perfil" style={styles.loading} color={color.gold} />;
  }
  if (profile?.role === 'client') {
    const accountControls = (
      <>
        <LastClientService userId={userId} />
        <ProviderInvitation onActivated={() => {
          setStarted(false);
          setProfile({ ...profile, role: 'provider' });
        }} />
        {signOutControls}
      </>
    );
    if (!started) {
      return (
        <>
          <Stack.Screen options={{ headerShown: false }} />
          <Welcome
            name={profile.full_name}
            accountControls={accountControls}
            service={service}
            onSelect={setService}
            onStart={() => setStarted(true)}
          />
        </>
      );
    }
    // Expo Go --no-dev no puede descargar fragmentos de import() en Android.
    const { ClientHome } = require('../../src/components/ClientHome') as typeof import('../../src/components/ClientHome');
    return (
      <>
        <Stack.Screen options={{
          headerShown: true,
          title: 'Mapa de auxilio',
          headerLeft: () => (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setStarted(false)}>
              <Text style={styles.back}>‹ Inicio</Text>
            </Pressable>
          ),
        }} />
        <ClientHome userId={userId} service={service} />
      </>
    );
  }
  if (profile?.role === 'provider') {
    const { ProviderHome } = require('../../src/components/ProviderHome') as typeof import('../../src/components/ProviderHome');
    return (
      <>
        <Stack.Screen options={{ headerShown: true, headerLeft: undefined, title: 'Inicio' }} />
        <ProviderHome userId={userId} signOutControls={signOutControls} />
      </>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>{profile?.full_name ? `Hola, ${profile.full_name}` : 'Bienvenido a SinVararse'}</Text>
        <Text style={styles.label}>Correo: {email ?? 'No disponible'}</Text>
        {profile === null && (
          <>
            <Text style={styles.error}>No se pudo cargar el perfil.</Text>
            <ActionButton title="Reintentar" onPress={() => {
              setProfile(undefined);
              setAttempt(n => n + 1);
            }} />
          </>
        )}
        {profile && <Text style={styles.role}>Rol: {roleLabels[profile.role]}</Text>}
      </View>
      {signOutControls}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1 },
  back: { color: color.gold, fontSize: 18, fontWeight: '600', marginRight: 18 },
  container: { flex: 1, padding: 24, gap: 16, backgroundColor: color.canvas },
  card: { padding: 18, gap: 10, backgroundColor: color.card, borderRadius: 16, borderWidth: 1, borderColor: color.border },
  title: { fontSize: 28, fontWeight: '700', color: color.text },
  label: { fontSize: 16, color: color.secondary },
  role: { fontSize: 16, color: color.goldSoft, fontWeight: '600' },
  error: { fontSize: 16, color: color.danger },
  signOut: { gap: 8 },
});

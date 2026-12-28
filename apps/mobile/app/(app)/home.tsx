import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '../../src/components/ActionButton';
import { Welcome } from '../../src/components/Welcome';
import { Account, Activity, Verification, type Identity } from '../../src/components/Account';
import { Background } from '../../src/components/Surface';
import { Dock, TopBar, type Tab } from '../../src/components/Navigation';
import Payments from '../../src/components/Payments';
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
  const [tab, setTab] = useState<Tab>('Inicio');
  const [identity, setIdentity] = useState<Identity>('unavailable');
  const [revision, setRevision] = useState(0);
  function refreshIdentity() {
    setRevision(n => n + 1);
  }
  function navigate(next: Tab) {
    setStarted(false);
    setTab(next);
    if (next === 'Verificación') refreshIdentity();
  }
  useFocusEffect(useCallback(() => {
    let active = true;
    void supabase?.rpc('my_identity').then(({ data, error }) => {
      if (active) setIdentity(error || !data ? 'unavailable' : data);
    });
    return () => { active = false; };
  }, [revision]));
  const [started, setStarted] = useState(false);
  const [service, setService] = useState<ServiceType | null>(null);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!started && tab === 'Inicio') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      navigate('Inicio');
      return true;
    });
    return () => back.remove();
  }, [started, tab]));

  useEffect(() => {
    if (!supabase || !userId) return;
    const client = supabase;
    let active = true;

    async function loadProfile() {
      try {
        const { data, error } = await client
          .from('profiles')
          .select('id,full_name,role,created_at,phone_whatsapp')
          .eq('id', userId)
          .abortSignal(AbortSignal.timeout(12000))
          .maybeSingle<Profile>();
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
  if (profile && profile.role !== 'admin') {
    const verify = () => navigate('Verificación');
    const verified = identity === 'approved';
    let content;
    if (tab === 'Perfil') {
      content = <Account profile={profile} email={email} identity={identity}
        rename={full_name => setProfile({ ...profile, full_name })}>
        {profile.role === 'client' && (verified ? <ProviderInvitation onActivated={() => {
          setProfile({ ...profile, role: 'provider' });
          navigate('Inicio');
        }} /> : <ActionButton icon="shield" title="Verificar identidad" onPress={verify} />)}
        {signOutControls}
      </Account>;
    } else if (tab === 'Actividad') content = <Activity />;
    else if (tab === 'Pagos') content = <Payments />;
    else if (tab === 'Verificación') {
      content = <Verification identity={identity} refresh={refreshIdentity} />;
    } else if (profile.role === 'provider') {
      const { ProviderHome } = require('../../src/components/ProviderHome') as typeof import('../../src/components/ProviderHome');
      content = <ProviderHome userId={userId} verify={verified ? undefined : verify} refreshIdentity={refreshIdentity} />;
    } else if (started) {
      const { ClientHome } = require('../../src/components/ClientHome') as typeof import('../../src/components/ClientHome');
      content = <ClientHome userId={userId} service={service} verify={verified ? undefined : verify} />;
    } else {
      content = <Welcome name={profile.full_name} service={service} onSelect={setService} onStart={() => setStarted(true)} />;
    }
    return <Background>
      <SafeAreaView style={{ flex: 1 }}>
        <TopBar tab={started ? 'Inicio' : tab} navigate={navigate} />
        {content}
        <Dock tab={tab} navigate={navigate} />
      </SafeAreaView>
    </Background>;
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
  container: { flex: 1, padding: 24, gap: 16, backgroundColor: color.canvas },
  card: { padding: 18, gap: 10, backgroundColor: color.card, borderRadius: 16, borderWidth: 1, borderColor: color.border },
  title: { fontSize: 28, fontWeight: '700', color: color.text },
  label: { fontSize: 16, color: color.secondary },
  role: { fontSize: 16, color: color.goldSoft, fontWeight: '600' },
  error: { fontSize: 16, color: color.danger },
  signOut: { gap: 8 },
});

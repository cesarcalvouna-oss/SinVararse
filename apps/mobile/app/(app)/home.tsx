import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../src/components/ActionButton';
import { ClientHome } from '../../src/components/ClientHome';
import { ProviderHome } from '../../src/components/ProviderHome';
import { ProviderInvitation } from '../../src/components/ProviderInvitation';
import { useSession } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';
import { color } from '../../src/lib/theme';
import { roleLabels, type Profile } from '../../src/lib/types';

export default function HomeScreen() {
  const user = useSession()?.user;
  const userId = user?.id;
  const [profile, setProfile] = useState<Pick<Profile, 'full_name' | 'role'> | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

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

  if (userId && profile?.role === 'client') {
    return (
      <ClientHome
        userId={userId}
        accountControls={(
          <>
            <ProviderInvitation onActivated={() => setProfile({ ...profile, role: 'provider' })} />
            {signOutControls}
          </>
        )}
      />
    );
  }
  if (userId && profile?.role === 'provider') {
    return <ProviderHome userId={userId} signOutControls={signOutControls} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>{profile?.full_name ? `Hola, ${profile.full_name}` : 'Bienvenido a SinVararse'}</Text>
        <Text style={styles.label}>Correo: {user?.email ?? 'No disponible'}</Text>
        {profile === undefined && <Text style={styles.label}>Cargando perfil…</Text>}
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 16, backgroundColor: color.canvas },
  card: { padding: 18, gap: 10, backgroundColor: color.card, borderRadius: 16, borderWidth: 1, borderColor: color.border },
  title: { fontSize: 28, fontWeight: '700', color: color.text },
  label: { fontSize: 16, color: color.secondary },
  role: { fontSize: 16, color: color.goldSoft, fontWeight: '600' },
  error: { fontSize: 16, color: color.danger },
  signOut: { gap: 8 },
});

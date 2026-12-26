import { useEffect, useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import { ClientHome } from '../../src/components/ClientHome';
import { ProviderHome } from '../../src/components/ProviderHome';
import { useSession } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';
import { roleLabels, type Profile } from '../../src/lib/types';

export default function HomeScreen() {
  const user = useSession()?.user;
  const userId = user?.id;
  const [profile, setProfile] = useState<Pick<Profile, 'full_name' | 'role'> | null | undefined>(undefined);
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
          .maybeSingle<Pick<Profile, 'full_name' | 'role'>>();
        if (active) setProfile(error ? null : data);
      } catch {
        if (active) setProfile(null);
      }
    }

    void loadProfile();
    return () => { active = false; };
  }, [userId]);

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
        <Text accessibilityLiveRegion="polite" style={styles.label}>
          No pudimos cerrar la sesión. Inténtalo de nuevo.
        </Text>
      )}
      <Button
        color="#175caa"
        disabled={signingOut}
        onPress={() => void signOut()}
        title={signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
      />
    </View>
  );

  if (userId && profile?.role === 'client') {
    return <ClientHome userId={userId} signOutControls={signOutControls} />;
  }
  if (userId && profile?.role === 'provider') {
    return <ProviderHome userId={userId} signOutControls={signOutControls} />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{profile?.full_name ? `Hola, ${profile.full_name}` : 'Bienvenido a SinVararse'}</Text>
      <Text style={styles.label}>Correo: {user?.email ?? 'No disponible'}</Text>
      {profile === undefined && <Text style={styles.label}>Cargando perfil…</Text>}
      {profile === null && <Text style={styles.label}>No se pudo cargar el perfil.</Text>}
      {profile && <Text style={styles.label}>Rol: {roleLabels[profile.role]}</Text>}
      {signOutControls}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 16, backgroundColor: '#fff' },
  title: { fontSize: 28, fontWeight: '700', color: '#142238' },
  label: { fontSize: 16, color: '#142238' },
  signOut: { gap: 8 },
});

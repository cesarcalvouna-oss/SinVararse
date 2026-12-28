import type { Session } from '@supabase/supabase-js';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { SessionContext } from '../src/lib/auth';
import { AssistanceProvider } from '../src/lib/assistance';
import { supabase } from '../src/lib/supabase';
import { color } from '../src/lib/theme';

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: color.gold,
    background: color.canvas,
    card: color.card,
    text: color.text,
    border: color.border,
    notification: color.danger,
  },
};

export default function RootLayout() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (!supabase) return;
    const { auth } = supabase;
    const { data: { subscription } } = auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    const refreshWhenActive = (state: typeof AppState.currentState) => {
      if (state === 'active') void auth.startAutoRefresh();
      else void auth.stopAutoRefresh();
    };
    refreshWhenActive(AppState.currentState);
    const appState = AppState.addEventListener('change', refreshWhenActive);

    return () => {
      subscription.unsubscribe();
      appState.remove();
      void auth.stopAutoRefresh();
    };
  }, []);

  if (!supabase || session === undefined) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        {supabase ? (
          <ActivityIndicator accessibilityLabel="Cargando sesión" color={color.gold} />
        ) : (
          <Text style={styles.message}>
            Configura EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en el
            archivo .env y reinicia Expo. Usa HTTPS para la URL de Supabase; HTTP solo se
            permite con localhost o 127.0.0.1.
          </Text>
        )}
      </View>
    );
  }

  return (
    <SessionContext.Provider value={session}>
      <AssistanceProvider key={session?.user.id} userId={session?.user.id}>
      <StatusBar style="light" />
      <ThemeProvider value={navigationTheme}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: color.canvas },
            headerTintColor: color.gold,
            headerTitleStyle: { color: color.text, fontWeight: '700' },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: color.canvas },
          }}
        >
          <Stack.Protected guard={!session}>
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected guard={!!session}>
            <Stack.Screen name="(app)/home" options={{ title: 'Inicio', headerShown: false }} />
            <Stack.Screen name="(app)/client/request" options={{ title: 'Pedir auxilio' }} />
            <Stack.Screen name="(app)/client/tracking/[id]" options={{ title: 'Seguimiento' }} />
            <Stack.Screen name="(app)/provider/active/[id]" options={{ title: 'Servicio Activo' }} />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
      </AssistanceProvider>
    </SessionContext.Provider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: color.canvas,
    padding: 24,
  },
  message: { textAlign: 'center', color: color.secondary, fontSize: 16 },
});

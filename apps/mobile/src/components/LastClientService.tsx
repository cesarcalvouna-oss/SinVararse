import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { supabase } from '../lib/supabase';
import { color } from '../lib/theme';
import { ActionButton } from './ActionButton';

export function LastClientService({ userId }: { userId: string }) {
  const router = useRouter();
  const [lastId, setLastId] = useState<string | null | undefined>(undefined);

  useFocusEffect(useCallback(() => {
    let active = true;
    void supabase?.from('service_requests').select('id')
      .eq('client_id', userId).eq('status', 'completed').order('updated_at', { ascending: false })
      .limit(1).maybeSingle<{ id: string }>()
      .then(({ data, error }) => {
        if (active) setLastId(error ? null : data?.id);
      });
    return () => { active = false; };
  }, [userId]));

  if (lastId === null) return <Text style={{ color: color.danger }}>No pudimos cargar tu último auxilio.</Text>;
  if (!lastId) return null;
  return (
    <ActionButton
      title="Ver último auxilio recibido"
      onPress={() => router.push({ pathname: '/(app)/client/tracking/[id]', params: { id: lastId } })}
    />
  );
}

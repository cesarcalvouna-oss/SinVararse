import { requireOptionalNativeModule } from 'expo';
import { getLinkingURL } from 'expo-linking';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

const reminder = Platform.OS === 'android'
  ? requireOptionalNativeModule<{ setRequest: (id: string | null) => void }>('AssistanceReminder')
  : null;

export function useReminder(id: string | null) {
  const router = useRouter();
  const path = usePathname();
  const launch = useRef<string | null>(null);
  useEffect(() => {
    // A restored Android task can deliver onNewIntent before Router starts listening.
    if (reminder) launch.current = getLinkingURL();
  }, []);
  useEffect(() => {
    if (!id || !launch.current) return;
    const url = launch.current;
    launch.current = null;
    if (path === '/home' && url === `sinvararse:///client/tracking/${id}`) {
      router.navigate({ pathname: '/(app)/client/tracking/[id]', params: { id } });
    }
  }, [id, path, router]);

  useEffect(() => {
    if (!reminder) return;
    reminder.setRequest(id);
    if (id && Platform.OS === 'android' && Platform.Version >= 33) {
      const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
      let active = true;
      void PermissionsAndroid.check(permission).then(async granted => {
        if (active && !granted) await PermissionsAndroid.request(permission);
      }).catch(() => undefined);
      return () => { active = false; reminder.setRequest(null); };
    }
    return () => reminder.setRequest(null);
  }, [id]);
}

export const webPermission = () => null;
export async function enableWebReminder() { return false; }

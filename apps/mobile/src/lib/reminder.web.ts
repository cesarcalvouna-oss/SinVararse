import { useRouter } from 'expo-router';
import { useEffect } from 'react';

export function webPermission() {
  return typeof window !== 'undefined' && window.isSecureContext && 'Notification' in window &&
    'serviceWorker' in navigator && 'showNotification' in ServiceWorkerRegistration.prototype
    ? Notification.permission : null;
}

function register() {
  return navigator.serviceWorker.register('/reminder.js').then(() => navigator.serviceWorker.ready);
}

export async function enableWebReminder() {
  try {
    if (await Notification.requestPermission() !== 'granted') return false;
    await register();
    return true;
  } catch { return false; }
}

export function useReminder(id: string | null) {
  const router = useRouter();
  useEffect(() => {
    if (!id || !webPermission()) return;
    let active = true;
    let worker: ServiceWorker | null = null;
    function sync() {
      if (webPermission() !== 'granted') return;
      if (worker) {
        worker.postMessage(document.hidden ? 'show-assistance' : 'hide-assistance');
        return;
      }
      void register().then(registration => {
        if (active && registration.active) {
          worker = registration.active;
          sync();
        }
      }).catch(() => undefined);
    }
    const hide = () => worker?.postMessage('hide-assistance');
    function open(event: MessageEvent) {
      if (event.data === 'open-assistance') {
        router.navigate({ pathname: '/(app)/client/tracking/[id]', params: { id: id! } });
      }
    }
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', hide);
    navigator.serviceWorker.addEventListener('message', open);
    sync();
    return () => {
      active = false;
      hide();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pagehide', hide);
      navigator.serviceWorker.removeEventListener('message', open);
    };
  }, [id, router]);
}

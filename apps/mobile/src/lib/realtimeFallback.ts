import { AppState } from 'react-native';

// Only poll a focused screen while the live subscription is unavailable.
export function realtimeFallback(refresh: () => Promise<void>) {
  let connected = false;
  const timer = setInterval(() => {
    if (!connected && AppState.currentState === 'active') void refresh();
  }, 30000);
  return {
    status(state: string) {
      connected = state === 'SUBSCRIBED';
      if (connected) void refresh();
    },
    stop: () => clearInterval(timer),
  };
}

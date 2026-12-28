import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useReminder } from './reminder';
import { realtimeFallback } from './realtimeFallback';
import { supabase } from './supabase';

type Assistance = {
  id: string | null;
  started: (id: string) => void;
  finished: (id: string) => void;
};
const Context = createContext<Assistance | null>(null);
export const useAssistance = () => useContext(Context)!;

export function AssistanceProvider({ userId, children }: { userId?: string; children: ReactNode }) {
  const [id, setId] = useState<string | null>(null);
  const version = useRef(0);
  useReminder(id);

  const started = useCallback((next: string) => {
    version.current++;
    setId(next);
  }, []);
  const finished = useCallback((previous: string) => {
    if (previous === id) {
      version.current++;
      setId(null);
    }
  }, [id]);
  const refresh = useCallback(async () => {
    if (!supabase || !userId) return;
    const seq = ++version.current;
    const { data, error } = await supabase.from('service_requests')
      .select('id').eq('client_id', userId).in('status', ['open', 'accepted', 'on_the_way', 'arrived'])
      .limit(1).maybeSingle<{ id: string }>();
    if (!error && version.current === seq) setId(data?.id ?? null);
  }, [userId]);

  useEffect(() => {
    void refresh();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    return () => { version.current++; listener.remove(); };
  }, [refresh]);

  useEffect(() => {
    if (!supabase || !id) return;
    const client = supabase;
    let active = true;
    const fallback = realtimeFallback(refresh);
    const channel = client.channel(`assistance:${id}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'service_requests', filter: `id=eq.${id}`,
      }, () => { if (active) void refresh(); })
      .subscribe(status => { if (active) fallback.status(status); });
    return () => {
      active = false;
      fallback.stop();
      void client.removeChannel(channel).catch(() => undefined);
    };
  }, [id, refresh]);

  return <Context.Provider value={{ id, started, finished }}>{children}</Context.Provider>;
}

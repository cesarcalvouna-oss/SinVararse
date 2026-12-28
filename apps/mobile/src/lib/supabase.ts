import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { encryptedSessionStorage } from './sessionStorage';

function getProjectUrl(value: string | undefined) {
  try {
    const url = new URL(value?.trim() ?? '');
    const isLoopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    return url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback) ? url.href : null;
  } catch {
    return null;
  }
}

const url = getProjectUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
const storage = Platform.OS === 'web' ? (typeof window === 'undefined' ? undefined : window.sessionStorage) : encryptedSessionStorage({
  getItem: SecureStore.getItemAsync,
  setItem: SecureStore.setItemAsync,
  removeItem: SecureStore.deleteItemAsync,
}, AsyncStorage);

export const supabase =
  url && anonKey
    ? createClient(url, anonKey, {
        global: {
          fetch: (input, init) => fetch(input, {
            ...init,
            signal: init?.signal ?? AbortSignal.timeout(/storage\/v1|submit_identity/.test(String(input)) ? 45000 : 15000),
          }),
        },
        auth: {
          storage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

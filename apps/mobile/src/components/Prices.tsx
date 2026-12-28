import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { currencies, quote, type Currency, type Tariff } from '../lib/money';
import { supabase } from '../lib/supabase';
import { color } from '../lib/theme';
import { glass } from './Surface';

export function useTariff() {
  const [tariff, setTariff] = useState<Tariff | null>();
  const [revision, setRevision] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    let sequence = 0;
    async function refresh() {
      if (!supabase || AppState.currentState !== 'active') return;
      const current = ++sequence;
      const { data, error } = await supabase.rpc('current_tariff');
      if (active && sequence === current) setTariff(error ? null : data);
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
      else { sequence++; setTariff(undefined); }
    });
    return () => { active = false; listener.remove(); clearInterval(timer); };
  }, [revision]));
  return { tariff, reload: () => setRevision(n => n + 1) };
}

export function Prices({ tariff, amount, from = 'USD' }: {
  tariff: Tariff | null | undefined; amount: string; from?: Currency;
}) {
  return (
    <View style={{ gap: 8 }}>
      {currencies.map(code => (
        <View key={code} style={glass.row}>
          <Text style={styles.code}>{code === 'VES' ? 'Bolívares' : code === 'COP' ? 'Pesos' : 'Dólares'}</Text>
          <Text style={styles.price}>{quote(amount, from, code, tariff ?? null)} {code === 'VES' ? 'Bs' : code}</Text>
        </View>
      ))}
      <Text style={styles.date}>{tariff === undefined ? 'Consultando tasas…' : !tariff ? 'Tasas no disponibles' :
        (tariff.day === tariff.today ? 'Tasas del día · ' : 'Tasas vencidas · ') + tariff.day.split('-').reverse().join('/')}</Text>
    </View>
  );
}

export function CurrencyPicker({ value, onSelect, usdOnly }: {
  value: Currency; onSelect: (code: Currency) => void; usdOnly?: boolean;
}) {
  return (
    <View style={glass.row} accessibilityRole="radiogroup">
      {currencies.map(code => (
        <Pressable key={code} accessibilityRole="radio" accessibilityState={{ checked: code === value }}
          disabled={usdOnly && code !== 'USD'} onPress={() => onSelect(code)}
          style={[styles.option, code === value && glass.selected, usdOnly && code !== 'USD' && { opacity: 0.35 }]}>
          <Text style={glass.label}>{code === 'VES' ? 'Bs' : code}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  code: { color: color.secondary, fontSize: 15 },
  price: { flex: 1, textAlign: 'right', color: color.text, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  date: { color: '#8BCFFF', fontSize: 13 },
  option: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: '#88B3ED52' },
});

import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color } from '../lib/theme';

const paths = {
  Inicio: 'M3 10 12 3l9 7v10H15v-6H9v6H3Z',
  Perfil: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  Actividad: 'M2 12h5l3-9 4 18 3-9h5',
  Pagos: 'M3 7V5q0-2 2-2h13v4M3 7h17v14H5q-2 0-2-2ZM20 11h-4a3 3 0 0 0 0 6h4',
  Verificación: 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
};
export type Tab = keyof typeof paths;
type Props = { tab: Tab; navigate: (tab: Tab) => void };

function Item({ name, active, select }: { name: Tab; active: boolean; select: () => void }) {
  const ink = active ? color.goldSoft : '#DFEAFE';
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }}
    onPress={select} style={({ pressed }) => [name === 'Inicio' ? styles.home : styles.item,
      active && styles.active, pressed && { opacity: 0.65 }]}>
    <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
      <Path d={paths[name]} stroke={ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
    <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: ink, fontSize: 11, fontWeight: '700' }}>{name}</Text>
  </Pressable>;
}

export function TopBar({ tab, navigate }: Props) {
  return <View style={styles.top}>
    <Image accessibilityLabel="SinVararse" source={require('../../assets/brand.png')} resizeMode="contain" style={{ width: 152, height: 48 }} />
    <Item name="Inicio" active={tab === 'Inicio'} select={() => navigate('Inicio')} />
  </View>;
}

export function Dock({ tab, navigate }: Props) {
  return <LinearGradient start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
    colors={['#B6DAFF54','#32609650','#081933AA','#738DA950']} style={styles.dock}>
    {(['Perfil','Actividad','Pagos','Verificación'] as const).map(name =>
      <Item key={name} name={name} active={tab === name} select={() => navigate(name)} />)}
  </LinearGradient>;
}

const styles = StyleSheet.create({
  top: { width: '100%', maxWidth: 552, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: 17,
    paddingVertical: 6, alignItems: 'center', justifyContent: 'space-between' },
  home: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, minHeight: 44,
    borderWidth: 1, borderColor: '#B5E6FF60', backgroundColor: '#12346499', borderRadius: 26 },
  dock: { width: '94%', maxWidth: 510, alignSelf: 'center', marginTop: 4, marginBottom: 9, padding: 5,
    borderRadius: 36, borderWidth: 1, borderColor: '#ADDCFF65', borderTopColor: '#DCEFFF99', flexDirection: 'row' },
  item: { flex: 1, gap: 5, alignItems: 'center', justifyContent: 'center', minHeight: 56,
    borderRadius: 29, borderWidth: 1, borderColor: 'transparent' },
  active: { borderColor: '#FFDA8566', backgroundColor: '#FFBD3520' },
});

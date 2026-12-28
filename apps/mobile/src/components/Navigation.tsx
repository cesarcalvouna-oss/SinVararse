import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color } from '../lib/theme';

const paths = {
  Inicio: 'M3 11q0-1 1-2l6.5-5.5q1.5-1.2 3 0L20 9q1 1 1 2v8a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2Z',
  Perfil: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  Actividad: 'M2 12h5l3-9 4 18 3-9h5',
  Pagos: 'M3 8h18M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM6 15h4',
};
export type Tab = keyof typeof paths;
type Props = { tab: Tab; navigate: (tab: Tab) => void };

function Item({ name, active, select }: { name: Tab; active: boolean; select: () => void }) {
  const ink = active ? color.ink : '#D1DFF4';
  return <Pressable accessibilityRole="tab" accessibilityLabel={name} aria-selected={active}
    onPress={select} style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}>
    {active && <LinearGradient pointerEvents="none" colors={['#FFDC80', '#FFAC21']}
      style={[StyleSheet.absoluteFill, styles.active]} />}
    <View>
      <Svg width={23} height={23} viewBox="0 0 24 24" fill="none">
        <Path d={paths[name]} stroke={ink} strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
    <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: ink, fontSize: 11, fontWeight: '700' }}>{name}</Text>
  </Pressable>;
}

export function TopBar() {
  return <View style={styles.top}>
    <Image accessibilityLabel="SinVararse" source={require('../../assets/brand.png')} resizeMode="contain" style={styles.brand} />
    <View style={styles.zone}>
      <Image source={require('../../assets/pin.png')} style={styles.pin} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.city}>San Cristóbal</Text>
    </View>
  </View>;
}

export function Dock({ tab, navigate }: Props) {
  return <LinearGradient start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
    colors={['#9ACDFF4D','#395B8A5C','#20375970','#C3DEFF36']} style={styles.dock}>
    {(['Inicio','Actividad','Pagos','Perfil'] as const).map(name =>
      <Item key={name} name={name} active={tab === name} select={() => navigate(name)} />)}
  </LinearGradient>;
}

const styles = StyleSheet.create({
  top: { width: '100%', maxWidth: 540, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: 18,
    paddingVertical: 8, alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  brand: { width: 144, height: 46, flexShrink: 1 },
  zone: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  pin: { width: 16, height: 16, tintColor: '#FFC459' },
  city: { color: '#DEEBFD', fontWeight: '600', fontSize: 13, flexShrink: 1 },
  dock: { width: '93%', maxWidth: 504, alignSelf: 'center', marginTop: 6, marginBottom: 12, padding: 5,
    borderRadius: 36, borderWidth: 1, borderColor: '#ADDCFF52', borderTopColor: '#DCEFFF88', flexDirection: 'row' },
  item: { flex: 1, gap: 4, alignItems: 'center', justifyContent: 'center', minHeight: 56, paddingVertical: 5, borderRadius: 29 },
  active: { borderColor: '#FFE499', borderWidth: 1, borderRadius: 29 },
});

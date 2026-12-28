import type { PropsWithChildren } from 'react';
import { Image, ImageBackground, ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../lib/theme';
import type { ServiceType } from '../lib/types';

export const icons = {
  grua: require('../../assets/truck.png'),
  traslado: require('../../assets/car.png'),
  mecanico: require('../../assets/tools.png'),
  pin: require('../../assets/pin.png'),
  route: require('../../assets/route.png'),
  shield: require('../../assets/shield.png'),
  camera: require('../../assets/camera.png'),
  lock: require('../../assets/lock.png'),
  mail: require('../../assets/mail.png'),
  share: require('../../assets/share.png'),
} as const;

export function Background({ children }: PropsWithChildren) {
  return <ImageBackground source={require('../../assets/aurora.jpg')} style={{ flex: 1 }}>{children}</ImageBackground>;
}

export function Page({ children, embedded = false, ...props }: ScrollViewProps & { embedded?: boolean }) {
  const { bottom } = useSafeAreaInsets();
  const page = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[glass.page, { paddingBottom: embedded ? 18 : bottom + 24 }]} {...props}>
      {children}
    </ScrollView>
  );
  return embedded ? page : <Background>{page}</Background>;
}

export function Heading({ label, title, icon }: {
  label: string; title: string; icon: ServiceType | 'pin' | 'route' | 'shield';
}) {
  return (
    <View style={glass.row}>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={glass.kicker}>{label}</Text>
        <Text accessibilityRole="header" style={glass.title}>{title}</Text>
      </View>
      <View style={glass.badge}>
        <Image source={icons[icon]} style={icon === 'pin' || icon === 'route' || icon === 'shield' ? glass.glyph : glass.service} />
      </View>
    </View>
  );
}

export const glass = StyleSheet.create({
  page: { width: '100%', maxWidth: 540, alignSelf: 'center', padding: 18, gap: 16, flexGrow: 1 },
  card: {
    padding: 17, gap: 12, borderRadius: 26, backgroundColor: 'rgba(21,37,62,0.62)',
    borderWidth: 1, borderColor: '#ABCFFF38', borderTopColor: '#B6D9FF66',
  },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  badge: {
    width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 20,
    backgroundColor: '#448DE324', borderColor: '#63BDFF61', borderWidth: 1,
  },
  service: { width: 40, height: 40 },
  glyph: { width: 27, height: 27, tintColor: '#76CAFF' },
  kicker: { fontSize: 11, letterSpacing: 1.6, fontWeight: '800', color: '#FFBE52', textTransform: 'uppercase' },
  title: { color: color.text, fontWeight: '800', fontSize: 25, letterSpacing: -0.6 },
  label: { color: color.text, fontWeight: '700', fontSize: 16 },
  body: { color: color.secondary, fontSize: 15, lineHeight: 22 },
  input: {
    backgroundColor: '#020C1B99', borderWidth: 1, borderColor: '#A2CAFF40',
    color: color.text, fontSize: 16, borderRadius: 16, minHeight: 50, paddingHorizontal: 14, paddingVertical: 12,
  },
  selected: { backgroundColor: '#F59E0B25', borderColor: '#FFB432' },
  error: { color: '#FF9B95', lineHeight: 21, fontSize: 15 },
});

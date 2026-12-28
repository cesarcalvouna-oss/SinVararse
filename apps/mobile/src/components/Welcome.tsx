import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color } from '../lib/theme';
import { serviceLabels, type ServiceType } from '../lib/types';

const services = [
  { id: 'grua', icon: require('../../assets/truck.png') },
  { id: 'traslado', icon: require('../../assets/car.png') },
  { id: 'mecanico', icon: require('../../assets/tools.png') },
] as const;

type Props = {
  name: string | null;
  accountControls: ReactNode;
  service: ServiceType | null;
  onSelect: (service: ServiceType | null) => void;
  onStart: () => void;
};

export function Welcome({ name, accountControls, service, onSelect, onStart }: Props) {
  const [showAccount, setShowAccount] = useState(false);
  const { width, height } = useWindowDimensions();
  const compact = width < 360 || height < 710;
  const firstName = name?.trim().split(/\s+/, 1)[0];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.page}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, compact && styles.compact]}>
          <View style={styles.header}>
            <Image accessibilityLabel="SinVararse" source={require('../../assets/brand.png')} style={[styles.brand, compact && styles.smallBrand]} resizeMode="contain" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mi cuenta"
              accessibilityState={{ expanded: showAccount }}
              onPress={() => setShowAccount(open => !open)}
              style={[styles.account, showAccount && styles.selected]}
            >
              <Image source={require('../../assets/user.png')} style={styles.user} />
            </Pressable>
          </View>
          {showAccount && (
            <View style={styles.controls}>
              <Text style={styles.heading}>{name?.trim() || 'Mi cuenta'}</Text>
              {accountControls}
            </View>
          )}

          <LinearGradient
            colors={['#2AAFFF', '#18386E', '#332843', '#FFAA20']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.8 }}
            style={styles.frame}
          >
            <View style={styles.hero}>
              <Image source={require('../../assets/road.jpg')} style={styles.art} resizeMode="stretch" />
              <View style={[styles.greeting, compact && styles.smallGreeting]} accessibilityRole="header" accessible>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.welcome, compact && styles.smallWelcome]}>
                  {firstName ? '¡Bienvenido,' : 'Bienvenido a'}
                </Text>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.name, compact && styles.smallName]}>
                  {firstName ? `${firstName}!` : 'SinVararse'}
                </Text>
                <Text style={[styles.subtitle, compact && styles.smallSubtitle]}>Asistencia vial en{'\n'}San Cristóbal, Táchira</Text>
              </View>
            </View>
          </LinearGradient>

          <View style={[styles.section, compact && styles.smallSection]}>
            <Text accessibilityRole="header" style={styles.heading}>¿Qué necesitas hoy?</Text>
            <View style={styles.row}>
              {services.map(({ id, icon }) => {
                const selected = id === service;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => onSelect(selected ? null : id)}
                    style={({ pressed }) => [styles.tile, id === 'traslado' && styles.amber, selected && styles.selected, pressed && styles.pressed]}
                  >
                    <LinearGradient
                      colors={selected ? ['#684000', '#241704'] : id === 'traslado' ? ['#382817', '#100F13'] : ['#102B50', '#0B101B']}
                      style={[styles.service, compact && styles.smallService]}
                    >
                      <Image source={icon} style={[styles.icon, compact && styles.smallIcon]} />
                      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, selected && styles.highlight]}>
                        {serviceLabels[id]}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <LinearGradient start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} colors={['#102648', '#0C111E']} style={[styles.tip, compact && styles.smallTip]}>
            <View style={styles.badge}>
              <Image source={require('../../assets/shield.png')} style={styles.shield} />
            </View>
            <View style={styles.tipText}>
              <Text style={styles.tipTitle}>Tu seguridad primero</Text>
              <Text style={styles.detail}>Si puedes, aléjate del tráfico antes de pedir ayuda.</Text>
            </View>
          </LinearGradient>
        </ScrollView>
        <View style={[styles.bottom, compact && styles.smallBottom]}>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Abre el mapa para indicar dónde necesitas auxilio"
            onPress={onStart}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <LinearGradient
              colors={['#FFCF43', '#FFAC0B', '#FF8E05']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }}
              style={styles.start}
            >
              <Text style={styles.startLabel}>Iniciar</Text>
              <Image source={require('../../assets/arrow.png')} style={styles.arrow} />
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#05070D' },
  page: { flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center' },
  content: { flexGrow: 1, gap: 22, justifyContent: 'space-evenly', paddingHorizontal: 18, paddingVertical: 14 },
  compact: { gap: 12, paddingVertical: 6 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { width: '55%', maxWidth: 200, aspectRatio: 3 },
  smallBrand: { maxWidth: 150 },
  account: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: color.elevated, borderWidth: 1, borderColor: '#304264' },
  user: { width: 23, height: 23, tintColor: color.text },
  controls: { gap: 10 },
  frame: { padding: 1.5, borderRadius: 30 },
  hero: { overflow: 'hidden', borderRadius: 29, backgroundColor: color.elevated },
  art: { position: 'absolute', width: '100%', height: '100%', top: 0 },
  greeting: { width: '60%', paddingLeft: '6%', paddingVertical: '9%' },
  smallGreeting: { paddingVertical: '6%' },
  welcome: { color: color.text, fontSize: 29, fontWeight: '700', letterSpacing: -0.7 },
  smallWelcome: { fontSize: 24 },
  name: { color: '#FFB31B', fontSize: 42, fontWeight: '900', letterSpacing: -1 },
  smallName: { fontSize: 34 },
  subtitle: { color: '#E1E9F7', fontWeight: '500', fontSize: 15, marginTop: 9 },
  smallSubtitle: { fontSize: 13, marginTop: 5 },
  section: { gap: 14 },
  smallSection: { gap: 8 },
  heading: { color: color.text, fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  row: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#245995' },
  amber: { borderColor: '#83521A' },
  selected: { borderColor: color.goldSoft, borderWidth: 2 },
  service: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, paddingHorizontal: 4 },
  smallService: { paddingVertical: 9, gap: 3 },
  icon: { width: 52, height: 52 },
  smallIcon: { width: 42, height: 42 },
  label: { color: color.text, fontSize: 15, fontWeight: '600' },
  highlight: { color: color.goldSoft },
  tip: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14, borderRadius: 22, borderWidth: 1, borderColor: '#22416C' },
  smallTip: { padding: 10, gap: 10 },
  badge: { backgroundColor: '#153966', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  shield: { width: 26, height: 26, tintColor: '#59BCFF' },
  tipText: { flex: 1, gap: 4 },
  tipTitle: { fontSize: 16, color: color.text, fontWeight: '700' },
  detail: { fontSize: 14, color: color.secondary, lineHeight: 20 },
  bottom: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 16 },
  smallBottom: { paddingVertical: 7 },
  start: { borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 62, gap: 12, paddingVertical: 12 },
  startLabel: { color: color.ink, fontSize: 21, fontWeight: '800' },
  arrow: { width: 25, height: 25, tintColor: color.ink },
  pressed: { opacity: 0.78 },
});

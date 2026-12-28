import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAssistance } from '../lib/assistance';
import { ActionButton } from './ActionButton';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { color } from '../lib/theme';
import { serviceLabels, type ServiceType } from '../lib/types';

const services = [
  { id: 'grua', icon: require('../../assets/truck.png') },
  { id: 'mecanico', icon: require('../../assets/tools.png') },
] as const;

type Props = {
  name: string | null;
  service: ServiceType | null;
  onSelect: (service: ServiceType | null) => void;
  onStart: () => void;
};

export function Welcome({ name, service, onSelect, onStart }: Props) {
  const { id } = useAssistance();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const compact = width < 360 || height < 730;
  const firstName = name?.trim().split(/\s+/, 1)[0];
  const greetingName = firstName ? `${firstName}!` : 'SinVararse';
  const nameSize = Math.min(compact ? 34 : 42, Math.max(20, (Math.min(width, 540) - 36) / greetingName.length));

  return (
      <View style={styles.page}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, compact && styles.compact]}>
          <LinearGradient
            colors={['#2AAFFF', '#18386E', '#332843', '#FFAA20']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.8 }}
            style={styles.frame}
          >
            <View style={styles.hero}>
              <Image source={require('../../assets/road.jpg')} style={styles.art} resizeMode="cover" />
              <LinearGradient colors={['#030C1EBB', '#06152D00']} start={{ x: 0, y: 0 }} end={{ x: 0.73, y: 0 }}
                style={StyleSheet.absoluteFill} />
              <View style={[styles.greeting, compact && styles.smallGreeting]} accessibilityRole="header" accessible>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.welcome, compact && styles.smallWelcome]}>
                  {firstName ? '¡Bienvenido,' : 'Bienvenido a'}
                </Text>
                <Text adjustsFontSizeToFit numberOfLines={2} style={[styles.name, { fontSize: nameSize }]}>
                  {greetingName}
                </Text>
                <Text style={[styles.subtitle, compact && styles.smallSubtitle]}>Asistencia vial</Text>
              </View>
            </View>
          </LinearGradient>

          {id ? <View style={styles.section}>
            <Text style={styles.heading}>Tienes un auxilio en curso</Text>
            <ActionButton title="Volver al seguimiento" icon="pin" variant="primary"
              onPress={() => router.push({ pathname: '/(app)/client/tracking/[id]', params: { id } })} />
          </View> : <View style={[styles.section, compact && styles.smallSection]}>
            <Text accessibilityRole="header" style={styles.heading}>¿Qué necesitas hoy?</Text>
            <View style={styles.row}>
              {services.map(({ id, icon }) => {
                const selected = id === service;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    aria-pressed={selected}
                    onPress={() => onSelect(selected ? null : id)}
                    style={({ pressed }) => [styles.tile, selected && styles.selected, pressed && styles.pressed]}
                  >
                    <LinearGradient
                      colors={selected ? ['#875817A8', '#39281BCD'] : ['#3973AB70', '#15294585']}
                      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                      style={[styles.service, compact && styles.smallService]}
                    >
                      <View style={styles.tileHeader}>
                        <Image source={icon} style={[styles.icon, compact && styles.smallIcon]} />
                        <View style={[styles.radio, selected && styles.checked]}>
                          {selected && <View style={styles.dot} />}
                        </View>
                      </View>
                      <Text numberOfLines={2} adjustsFontSizeToFit style={[styles.label, width < 375 && styles.smallLabel, selected && styles.highlight]}>
                        {serviceLabels[id]}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                );
              })}
            </View>
          </View>}

          <LinearGradient start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} colors={['#1A396FA8', '#0C111E90']} style={[styles.tip, compact && styles.smallTip]}>
            <View style={styles.badge}>
              <Image source={require('../../assets/shield.png')} style={styles.shield} />
            </View>
            <View style={styles.tipText}>
              <Text style={styles.tipTitle}>Tu seguridad primero</Text>
              <Text style={styles.detail}>Si puedes, aléjate del tráfico antes de pedir ayuda.</Text>
            </View>
          </LinearGradient>
        </ScrollView>
        {!id && <View style={[styles.bottom, compact && styles.smallBottom]}>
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
        </View>}
      </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center' },
  content: { flexGrow: 1, gap: 18, justifyContent: 'space-evenly', paddingHorizontal: 18, paddingVertical: 8 },
  compact: { gap: 12, paddingVertical: 4 },
  frame: { padding: 1.5, borderRadius: 30 },
  hero: { overflow: 'hidden', borderRadius: 29, backgroundColor: color.elevated },
  art: { position: 'absolute', width: '100%', height: '100%', top: 0 },
  greeting: { width: '63%', paddingLeft: '6%', paddingVertical: '11%' },
  smallGreeting: { paddingVertical: '6%' },
  welcome: { color: color.text, fontSize: 29, fontWeight: '700', letterSpacing: -0.7 },
  smallWelcome: { fontSize: 24 },
  name: { color: '#FFB31B', fontWeight: '900', letterSpacing: -1 },
  subtitle: { color: '#E1E9F7', fontWeight: '500', fontSize: 15, marginTop: 9 },
  smallSubtitle: { fontSize: 13, marginTop: 5 },
  section: { gap: 14 },
  smallSection: { gap: 8 },
  heading: { color: color.text, fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  row: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: '#8ECBFF54', borderTopColor: '#ADDFFF88' },
  selected: { borderColor: color.goldSoft, borderTopColor: color.goldSoft },
  service: { flex: 1, justifyContent: 'center', gap: 10, padding: 14 },
  smallService: { padding: 10, gap: 5 },
  tileHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#99BDDF99',
    alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  checked: { borderColor: color.goldSoft },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.goldSoft },
  icon: { width: 48, height: 48 },
  smallIcon: { width: 42, height: 42 },
  label: { color: color.text, fontSize: 15, fontWeight: '700', letterSpacing: -0.3 },
  smallLabel: { fontSize: 13 },
  highlight: { color: color.goldSoft },
  tip: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14, borderRadius: 22, borderWidth: 1, borderColor: '#22416C' },
  smallTip: { padding: 10, gap: 10 },
  badge: { backgroundColor: '#153966', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  shield: { width: 26, height: 26, tintColor: '#59BCFF' },
  tipText: { flex: 1, gap: 4 },
  tipTitle: { fontSize: 16, color: color.text, fontWeight: '700' },
  detail: { fontSize: 14, color: color.secondary, lineHeight: 20 },
  bottom: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 8 },
  smallBottom: { paddingVertical: 7 },
  start: { borderRadius: 28, borderWidth: 1, borderColor: '#FFD57D', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 56, gap: 12, paddingVertical: 12 },
  startLabel: { color: color.ink, fontSize: 21, fontWeight: '800' },
  arrow: { width: 25, height: 25, tintColor: color.ink },
  pressed: { opacity: 0.78 },
});

import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, StyleSheet, Text, type PressableProps } from 'react-native';
import { color } from '../lib/theme';
import { icons } from './Surface';

type Props = Pick<PressableProps, 'disabled' | 'onPress'> & {
  title: string;
  icon?: keyof typeof icons;
  variant?: 'primary' | 'secondary';
};

export function ActionButton({ title, icon, variant = 'secondary', disabled, onPress }: Props) {
  const primary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary && styles.primary,
        pressed && (primary ? styles.primaryPressed : styles.secondaryPressed),
        disabled && styles.disabled,
      ]}
    >
      {primary && <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
        colors={['#FFCF52', '#FFAB13', '#FF9105']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.7 }} />}
      {icon && <Image source={icons[icon]} style={styles.icon} />}
      <Text style={[styles.label, primary && styles.primaryLabel]}>{title}</Text>
      {primary && <Image source={require('../../assets/arrow.png')} style={styles.arrow} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    flexDirection: 'row',
    gap: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#ADCFFF3D',
    backgroundColor: '#739ED51A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { minHeight: 56, backgroundColor: color.gold, borderColor: '#FFD674' },
  primaryPressed: { opacity: 0.8 },
  arrow: { width: 21, height: 21, tintColor: color.ink },
  icon: { width: 21, height: 21, tintColor: '#74C7FF' },
  secondaryPressed: { backgroundColor: color.field },
  disabled: { opacity: 0.55 },
  label: { color: '#E1EFFF', fontSize: 15, flexShrink: 1, fontWeight: '600', textAlign: 'center' },
  primaryLabel: { color: color.ink, fontSize: 17, fontWeight: '800' },
});

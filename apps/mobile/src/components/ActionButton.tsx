import { Pressable, StyleSheet, Text, type PressableProps } from 'react-native';
import { color } from '../lib/theme';

type Props = Pick<PressableProps, 'disabled' | 'onPress'> & {
  title: string;
  variant?: 'primary' | 'secondary';
};

export function ActionButton({ title, variant = 'secondary', disabled, onPress }: Props) {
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
      <Text style={[styles.label, primary && styles.primaryLabel]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: color.gold, borderColor: color.gold },
  primaryPressed: { backgroundColor: color.goldDeep, borderColor: color.goldDeep },
  secondaryPressed: { backgroundColor: color.field },
  disabled: { opacity: 0.55 },
  label: { color: color.goldSoft, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  primaryLabel: { color: color.ink },
});

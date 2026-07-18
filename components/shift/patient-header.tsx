import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { Patient } from '@/hooks/use-patient';

type PatientHeaderProps = {
  patient: Patient | null;
  onPress?: () => void;
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function PatientHeader({ patient, onPress }: PatientHeaderProps) {
  const accentSoft = useThemeColor({}, 'accentSoft');
  const accent = useThemeColor({}, 'accent');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && onPress && styles.pressed]}>
      <View style={styles.identity}>
        {patient?.photo_url ? (
          <Image source={{ uri: patient.photo_url }} style={styles.photo} />
        ) : (
          <View style={[styles.photo, styles.photoFallback, { backgroundColor: accentSoft }]}>
            <Text style={[styles.initials, { color: accent }]}>
              {patient ? initials(patient.name) : ''}
            </Text>
          </View>
        )}
        <Text style={[styles.name, { color: text }]} numberOfLines={1}>
          {patient?.name ?? 'Loading…'}
        </Text>
      </View>
      {onPress && <IconSymbol name="chevron.right" size={18} color={muted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  photo: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  photoFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: 14,
    fontWeight: '700',
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
});

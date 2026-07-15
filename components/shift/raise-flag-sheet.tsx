import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { Severity } from '@/hooks/use-shift-screen';
import { getSeverityColor, SEVERITY_LABEL } from '@/lib/severity';

type RaiseFlagSheetProps = {
  visible: boolean;
  onClose: () => void;
  onConfirm: (severity: Severity, description: string) => Promise<{ error: string | null }>;
};

export function RaiseFlagSheet({ visible, onClose, onConfirm }: RaiseFlagSheetProps) {
  const [severity, setSeverity] = useState<Severity | null>(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setSeverity(null);
      setDescription('');
      setErrorMessage(null);
    }
  }, [visible]);

  const severityOptions = (['low', 'med', 'high'] as Severity[]).map((value) => ({
    value,
    label: SEVERITY_LABEL[value],
    color: getSeverityColor(colors, value),
  }));

  const handleConfirm = async () => {
    const trimmed = description.trim();
    if (!severity || !trimmed) return;
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onConfirm(severity, trimmed);
    setSubmitting(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Raise a Flag</Text>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Severity</Text>
          <PillSelect
            options={severityOptions}
            value={severity}
            onChange={setSeverity}
            disabled={submitting}
          />
        </View>

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="What's going on?"
          placeholderTextColor={muted}
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleConfirm}
          disabled={submitting || !severity || description.trim().length === 0}
          style={({ pressed }) => [
            styles.confirmButton,
            { backgroundColor: accent },
            (pressed || submitting || !severity || description.trim().length === 0) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.confirmText}>Raise Flag</Text>
          )}
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    lineHeight: 21,
    minHeight: 100,
  },
  error: {
    fontSize: 14,
  },
  confirmButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  dim: {
    opacity: 0.6,
  },
  confirmText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});

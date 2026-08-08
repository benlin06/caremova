import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { FlagPreset } from '@/hooks/use-flag-presets';
import { useThemeColor } from '@/hooks/use-theme-color';

type FlagPresetSheetProps = {
  visible: boolean;
  // The preset being edited, or null to create a new one. Both share this
  // sheet because the fields are identical — only the copy and the write
  // differ.
  preset: FlagPreset | null;
  onClose: () => void;
  onSave: (label: string, description: string | null) => Promise<{ error: string | null }>;
};

// Add or edit a patient-specific quick-flag preset (Part B #6), e.g. label
// "Fall risk". The description is optional — when left blank the label
// itself is what the raised flag says in the check-in flow.
export function FlagPresetSheet({ visible, preset, onClose, onSave }: FlagPresetSheetProps) {
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setLabel(preset?.label ?? '');
      setDescription(preset?.rawDescription ?? '');
      setErrorMessage(null);
    }
  }, [visible, preset]);

  const handleSave = async () => {
    const trimmed = label.trim();
    if (!trimmed) {
      setErrorMessage('Give the preset a short label.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onSave(trimmed, description.trim() || null);
    setSubmitting(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} showKeyboardDoneBar={false}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>
          {preset ? 'Edit Flag Preset' : 'New Flag Preset'}
        </Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          A quick-tap button in the Check In flow that raises this flag.
        </Text>

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Label (e.g. Fall risk)"
          placeholderTextColor={muted}
          value={label}
          onChangeText={setLabel}
          editable={!submitting}
        />
        <TextInput
          style={[styles.input, styles.multiline, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Flag description (optional — defaults to the label)"
          placeholderTextColor={muted}
          value={description}
          onChangeText={setDescription}
          editable={!submitting}
          multiline
        />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleSave}
          disabled={submitting}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: accent },
            (pressed || submitting) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>{preset ? 'Save Changes' : 'Add Preset'}</Text>
          )}
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: -8,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
  multiline: {
    minHeight: 64,
    textAlignVertical: 'top',
  },
  error: {
    fontSize: 14,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  dim: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { FlagPreset } from '@/hooks/use-flag-presets';
import type { CheckInStatus } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { getSeverityColor } from '@/lib/severity';
import { getStatusColor } from '@/lib/status';

type CheckInSheetProps = {
  visible: boolean;
  flagPresets: FlagPreset[];
  onClose: () => void;
  // status is null when the sheet is used purely to raise preset flags —
  // see the "Flags" section below.
  onConfirm: (
    status: CheckInStatus | null,
    notes: string,
    presets: FlagPreset[]
  ) => Promise<{ error: string | null }>;
};

export function CheckInSheet({ visible, flagPresets, onClose, onConfirm }: CheckInSheetProps) {
  const [status, setStatus] = useState<CheckInStatus | null>(null);
  const [notes, setNotes] = useState('');
  const [selectedPresetIds, setSelectedPresetIds] = useState<string[]>([]);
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
      setStatus(null);
      setNotes('');
      setSelectedPresetIds([]);
      setErrorMessage(null);
    }
  }, [visible]);

  const statusOptions = (['Good', 'Fair', 'Concerning', 'Urgent'] as CheckInStatus[]).map((value) => ({
    value,
    label: value,
    color: getStatusColor(colors, value),
  }));

  const selectedPresets = flagPresets.filter((preset) => selectedPresetIds.includes(preset.id));
  // The sheet can be submitted with a status, with flags, or with both — the
  // two are independent records (see the Flags section below).
  const canSubmit = !!status || selectedPresets.length > 0;
  // Only rename the action once it genuinely isn't a check-in any more:
  // flags picked and no status. The disabled empty state stays "Check In".
  const submitLabel =
    !status && selectedPresets.length > 0
      ? `Raise Flag${selectedPresets.length === 1 ? '' : 's'}`
      : 'Check In';

  const togglePreset = (id: string) =>
    setSelectedPresetIds((ids) =>
      ids.includes(id) ? ids.filter((existing) => existing !== id) : [...ids, id]
    );

  const handleConfirm = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onConfirm(status, notes.trim(), selectedPresets);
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
        <Text style={[styles.title, { color: text }]}>Check In</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          Record the patient&apos;s current status. Notes are optional.
        </Text>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Status</Text>
          <PillSelect
            options={statusOptions}
            value={status}
            onChange={setStatus}
            disabled={submitting}
            allowDeselect
          />
        </View>

        {/* Patient-specific flag presets (Part B #6) — deliberately their own
            section, not extra pills alongside Good/Fair/Concerning/Urgent.
            Status is an assessment of how the patient is overall; a preset is
            one specific concern being raised. They're independent: "Good" plus
            a "Fall risk" flag is a coherent, common check-in. Each selected
            preset becomes a real issue_flag through the same raiseFlag path a
            manual flag uses (see shift-control.tsx's onConfirm) — nothing here
            just pre-fills text, which is what the old version did and why
            presets were easy to miss entirely. */}
        {flagPresets.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.label, { color: muted }]}>Flags</Text>
            <Text style={[styles.hint, { color: muted }]}>
              Tap to raise a flag with this check-in.
            </Text>
            <View style={styles.presetRow}>
              {flagPresets.map((preset) => {
                const active = selectedPresetIds.includes(preset.id);
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => togglePreset(preset.id)}
                    disabled={submitting}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => [
                      styles.presetChip,
                      {
                        backgroundColor: active ? accent : surface,
                        borderColor: active ? accent : border,
                      },
                      (pressed || submitting) && styles.dim,
                    ]}>
                    {/* The dot carries the preset's configured severity, so
                        the caretaker can tell a "high" flag from a "low" one
                        before tapping it. */}
                    <View
                      style={[
                        styles.presetChipDot,
                        {
                          backgroundColor: active
                            ? 'rgba(255,255,255,0.85)'
                            : getSeverityColor(colors, preset.severity),
                        },
                      ]}
                    />
                    <Text style={[styles.presetChipText, { color: active ? '#fff' : text }]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Notes (optional)"
          placeholderTextColor={muted}
          value={notes}
          onChangeText={setNotes}
          editable={!submitting}
          multiline
        />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleConfirm}
          disabled={submitting || !canSubmit}
          style={({ pressed }) => [
            styles.confirmButton,
            { backgroundColor: accent },
            (pressed || submitting || !canSubmit) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.confirmText}>{submitLabel}</Text>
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
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: -8,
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
  hint: {
    fontSize: 13,
    lineHeight: 17,
    marginTop: -4,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  presetChipDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  presetChipText: {
    fontSize: 14,
    fontWeight: '600',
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

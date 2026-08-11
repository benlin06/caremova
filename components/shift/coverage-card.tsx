import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { CoverageSlot } from '@/hooks/use-shift-coverage';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatSlotDayTime, formatSlotTimeRange } from '@/lib/calendar';
import { findClaimConflicts, type ConflictSlot } from '@/lib/scheduled-shift-conflicts';

type CoverageCardProps = {
  slots: CoverageSlot[];
  userId: string;
  // Any active member can claim (scheduled_shift_update_members). False only
  // while my_role() is still resolving, so the button doesn't flash up before
  // there's a membership behind it.
  canClaim: boolean;
  onClaim: (slotId: string) => Promise<{ error: string | null }>;
  onToast: (message: string) => void;
};

// The Shift tab's answer to "who's covering the gap on Thursday?".
//
// Open slots used to exist only on the Calendar tab, which is a page nobody
// opens unless they're already thinking about the rota — so an unclaimed
// shift 12 hours away was invisible to exactly the people who could cover
// it. This puts it in front of them where they already are, and lets them
// take it without leaving the screen.
export function CoverageCard({ slots, userId, canClaim, onClaim, onToast }: CoverageCardProps) {
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ slot: CoverageSlot; clashes: ConflictSlot[] } | null>(
    null
  );

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const warning = useThemeColor({}, 'warning');

  if (slots.length === 0) return null;

  const claim = async (slot: CoverageSlot) => {
    setClaimingId(slot.id);
    const { error } = await onClaim(slot.id);
    setClaimingId(null);
    onToast(error ?? 'Shift claimed');
  };

  const handleClaimPress = async (slot: CoverageSlot) => {
    setClaimingId(slot.id);
    const clashes = await findClaimConflicts(userId, slot);
    setClaimingId(null);
    if (clashes.length > 0) {
      setConflict({ slot, clashes });
      return;
    }
    await claim(slot);
  };

  return (
    <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
      <View style={[styles.stripe, { backgroundColor: warning }]} />
      <View style={styles.body}>
        <Text style={[styles.title, { color: warning }]}>
          {slots.length === 1 ? 'A shift needs cover' : `${slots.length} shifts need cover`}
        </Text>
        {slots.map((slot) => (
          <View key={slot.id} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={[styles.when, { color: text }]}>{formatSlotDayTime(slot.startsAt)}</Text>
              <Text style={[styles.range, { color: muted }]}>
                {formatSlotTimeRange(slot.startsAt, slot.endsAt)}
              </Text>
              {slot.note && (
                <Text style={[styles.note, { color: muted }]} numberOfLines={2}>
                  {slot.note}
                </Text>
              )}
            </View>
            {canClaim && (
              <Pressable
                onPress={() => handleClaimPress(slot)}
                disabled={claimingId === slot.id}
                hitSlop={6}
                style={({ pressed }) => [
                  styles.claimButton,
                  { backgroundColor: accent },
                  (pressed || claimingId === slot.id) && styles.dim,
                ]}>
                {claimingId === slot.id ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.claimButtonText}>Claim</Text>
                )}
              </Pressable>
            )}
          </View>
        ))}
      </View>

      <ConfirmDialog
        visible={!!conflict}
        title="You're already booked then"
        message={
          conflict
            ? `This overlaps ${conflict.clashes
                .map(
                  (clash) =>
                    `${formatSlotDayTime(clash.startsAt)} ${formatSlotTimeRange(
                      clash.startsAt,
                      clash.endsAt
                    )}${clash.patientName ? ` for ${clash.patientName}` : ''}`
                )
                .join(', ')}. Claim it anyway?`
            : ''
        }
        confirmLabel="Claim Anyway"
        onCancel={() => setConflict(null)}
        onConfirm={async () => {
          if (!conflict) return;
          const slot = conflict.slot;
          setConflict(null);
          await claim(slot);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    overflow: 'hidden',
  },
  stripe: {
    width: 4,
    alignSelf: 'stretch',
  },
  body: {
    flex: 1,
    padding: 14,
    gap: 10,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowText: {
    flexShrink: 1,
    gap: 1,
  },
  when: {
    fontSize: 15,
    fontWeight: '600',
  },
  range: {
    fontSize: 13,
  },
  note: {
    fontSize: 13,
    marginTop: 2,
  },
  claimButton: {
    borderRadius: 14,
    paddingVertical: 7,
    paddingHorizontal: 14,
    minWidth: 68,
    alignItems: 'center',
  },
  claimButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  dim: {
    opacity: 0.6,
  },
});

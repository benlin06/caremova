import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';

type ActionTileProps = {
  icon: IconSymbolName;
  label: string;
  onPress: () => void;
  wide?: boolean;
};

export function ActionTile({ icon, label, onPress, wide }: ActionTileProps) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');
  const text = useThemeColor({}, 'text');

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        wide ? styles.tileWide : styles.tileSquare,
        { backgroundColor: surface, borderColor: border },
        pressed && styles.pressed,
      ]}>
      {/* The icon+label pair, as a DOM box, is exactly centered in the tile
          (verified via getBoundingClientRect) — but the visible ink of the
          icon glyph and text baseline sits a few px below that box's
          geometric center on every icon tested, so the pair still reads as
          low. Nudging the box itself up (rather than repositioning the icon
          within the pair) corrects the visual center while leaving the
          icon-to-label relationship untouched. */}
      <View style={[wide ? styles.groupRow : styles.groupColumn, styles.groupNudge]}>
        <View style={styles.iconWrap}>
          <IconSymbol name={icon} size={28} color={accent} />
        </View>
        <Text style={[styles.label, { color: text }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexGrow: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  tileSquare: {
    flexBasis: '48%',
    aspectRatio: 1.3,
  },
  tileWide: {
    flexBasis: '100%',
    paddingVertical: 18,
  },
  pressed: {
    opacity: 0.6,
  },
  // The icon+label pair is centered as a single group (see render), so this
  // group container carries the gap and centering between the two —
  // individual elements aren't nudged independently.
  groupColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  groupNudge: {
    marginTop: -5,
  },
  // A fixed-size slot that centers the icon on its own terms, independent
  // of the label's line-height/padding beside it.
  iconWrap: {
    height: 36,
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    // Tight lineHeight is only needed to counter Android's font-padding
    // inflation (see icon-symbol.tsx). Forcing the same value on iOS isn't
    // needed and only risks squeezing text away from its natural metrics.
    ...Platform.select({
      android: {
        lineHeight: 18,
        textAlignVertical: 'center' as const,
        includeFontPadding: false,
      },
    }),
  },
});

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
      {/* The icon+label pair moves as one group; the lift that makes it read
          as centered lives in the tile's own top/bottom padding (see
          tileSquare / tileWide), not in a margin on this group. Centering the
          group's DOM box in the tile is not the same as centering what you
          see: the box includes the font's leading and the label's descender
          space, so a box-centered group reads low. */}
      <View style={wide ? styles.groupRow : styles.groupColumn}>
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
    paddingHorizontal: 12,
  },
  // Fixed height (aspectRatio), so the group centers between the two
  // paddings and the 10px difference lifts it 5px above the geometric
  // centre. That lift is what makes it read as centered: the label's
  // descender space and the font's leading both hang below the text you
  // actually see, so a box-centered group looks like it has sunk.
  tileSquare: {
    flexBasis: '48%',
    aspectRatio: 1.3,
    paddingTop: 7,
    paddingBottom: 17,
  },
  // Height comes from the content here, not from an aspect ratio, so the
  // group can't drift within spare vertical space and needs no lift —
  // symmetric padding centers it. Applying the square tiles' correction to
  // this variant is exactly what made it hug the top.
  tileWide: {
    flexBasis: '100%',
    paddingVertical: 18,
  },
  pressed: {
    opacity: 0.6,
  },
  // The icon+label pair is positioned as a single group (see render), so this
  // container carries the gap and centering between the two — individual
  // elements aren't nudged independently.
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

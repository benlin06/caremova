// Fallback for using MaterialIcons on Android and web.

import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SymbolWeight, SymbolViewProps } from 'expo-symbols';
import { ComponentProps } from 'react';
import { OpaqueColorValue, type StyleProp, type TextStyle } from 'react-native';

type IconMapping = Record<SymbolViewProps['name'], ComponentProps<typeof MaterialIcons>['name']>;
export type IconSymbolName = keyof typeof MAPPING;

/**
 * Add your SF Symbols to Material Icons mappings here.
 * - see Material Icons in the [Icons Directory](https://icons.expo.fyi).
 * - see SF Symbols in the [SF Symbols](https://developer.apple.com/sf-symbols/) app.
 */
const MAPPING = {
  'house.fill': 'home',
  'paperplane.fill': 'send',
  'chevron.left.forwardslash.chevron.right': 'code',
  'chevron.right': 'chevron-right',
  'chevron.left': 'chevron-left',
  'chevron.down': 'expand-more',
  'chevron.up': 'expand-less',
  'phone.fill': 'call',
  'paintbrush.fill': 'palette',
  'bell.fill': 'notifications',
  'pills.fill': 'medication',
  'drop.fill': 'water-drop',
  'flag.fill': 'flag',
  'checkmark.circle.fill': 'check-circle',
  'heart.fill': 'favorite',
  'rectangle.portrait.and.arrow.right': 'logout',
  'person.fill': 'person',
  'message.fill': 'chat',
  'calendar': 'calendar-today',
  'person.crop.circle.fill': 'account-circle',
  'pencil': 'edit',
  'person.badge.plus': 'person-add',
  'xmark': 'close',
  'moon.fill': 'bedtime',
  'figure.walk': 'directions-walk',
  'eye.fill': 'visibility',
  'eye.slash.fill': 'visibility-off',
  'doc.fill': 'description',
  'photo.fill': 'image',
  'arrow.down.circle': 'file-download',
  'checkmark': 'check',
  'doc.text': 'article',
  'square.and.arrow.up': 'ios-share',
  'clock.arrow.circlepath': 'history',
} as IconMapping;

/**
 * An icon component that uses native SF Symbols on iOS, and Material Icons on Android and web.
 * This ensures a consistent look across platforms, and optimal resource usage.
 * Icon `name`s are based on SF Symbols and require manual mapping to Material Icons.
 */
export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: string | OpaqueColorValue;
  style?: StyleProp<TextStyle>;
  weight?: SymbolWeight;
}) {
  return (
    <MaterialIcons
      color={color}
      size={size}
      name={MAPPING[name]}
      // The icon font's default Android line-height bakes in asymmetric
      // padding above the glyph, which throws off vertical centering of
      // any icon+label stack (e.g. the shift action tiles). Tightening the
      // line box to the icon size removes that offset.
      style={[{ lineHeight: size, includeFontPadding: false }, style]}
    />
  );
}

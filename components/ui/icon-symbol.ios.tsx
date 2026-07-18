import { SymbolView, SymbolViewProps, SymbolWeight } from 'expo-symbols';
import { StyleProp, ViewStyle } from 'react-native';

export function IconSymbol({
  name,
  size = 24,
  color,
  style,
  weight = 'regular',
}: {
  name: SymbolViewProps['name'];
  size?: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  weight?: SymbolWeight;
}) {
  return (
    <SymbolView
      weight={weight}
      tintColor={color}
      resizeMode="scaleAspectFit"
      name={name}
      // SymbolView has its own `size` prop (native point-size configuration,
      // default 24) that's independent of the style width/height. Leaving it
      // unset meant every symbol was configured/rendered at the 24pt default
      // and then stretched via scaleAspectFit into whatever frame `style`
      // requested (28pt for the action tiles) — since SF Symbols aren't all
      // natively square, that render-size/frame-size mismatch can letterbox
      // asymmetrically, throwing off vertical centering. Passing the actual
      // requested size keeps the native configuration and the frame in sync.
      size={size}
      style={[
        {
          width: size,
          height: size,
        },
        style,
      ]}
    />
  );
}

import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';

type PasswordInputProps = Omit<TextInputProps, 'secureTextEntry'> & {
  iconColor?: string;
};

// Drop-in replacement for a plain `<TextInput secureTextEntry />` — adds a
// tap-to-toggle eye icon (shows the typed password in place of dots) to
// every password field in the app: sign-in/sign-up, the password-reset
// email link's landing screen, and the in-app change-password flow.
// `style` is forwarded straight to the underlying TextInput exactly as it
// was passed to the TextInput it replaced; only `paddingRight` is added (via
// style array ordering, so it can't be overridden by an earlier style) to
// keep typed text clear of the icon.
export function PasswordInput({ style, iconColor, ...rest }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const muted = useThemeColor({}, 'muted');

  return (
    <View>
      <TextInput style={[style, styles.input]} secureTextEntry={!visible} {...rest} />
      <Pressable
        onPress={() => setVisible((v) => !v)}
        hitSlop={10}
        style={styles.toggle}
        accessibilityLabel={visible ? 'Hide password' : 'Show password'}>
        <IconSymbol name={visible ? 'eye.slash.fill' : 'eye.fill'} size={18} color={iconColor ?? muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    paddingRight: 44,
  },
  toggle: {
    position: 'absolute',
    right: 12,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
});

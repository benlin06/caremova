import { type PropsWithChildren, useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemeColor } from '@/hooks/use-theme-color';
import { useSheetWidthStyle } from '@/lib/responsive';

type BottomSheetProps = PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
  // The keyboard-dismiss bar above the sheet content is redundant wherever
  // tapping the content already dismisses the keyboard (every field fits on
  // screen at once) — see add-medication-sheet.tsx, which turns it off for
  // exactly that reason. Defaults on for longer forms where scrolling to an
  // empty area to dismiss isn't always convenient.
  showKeyboardDoneBar?: boolean;
}>;

// A modal-based bottom sheet, not a full-screen navigation push — used for
// every logging action so the caretaker never loses the handoff context
// they landed on.
export function BottomSheet({ visible, onClose, children, showKeyboardDoneBar = true }: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');
  // Null on phones — the sheet keeps its full-bleed edge-to-edge shape there.
  const sheetWidthStyle = useSheetWidthStyle();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    // keyboardWill* only fires on iOS; Android only has keyboardDid*.
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View
          style={[
            styles.sheet,
            sheetWidthStyle,
            { backgroundColor: background, borderColor: border, paddingBottom: insets.bottom + 20 },
          ]}>
          <View style={[styles.grabber, { backgroundColor: border }]} />
          {showKeyboardDoneBar && keyboardVisible && (
            <View style={[styles.doneBar, { borderBottomColor: border }]}>
              <Pressable onPress={Keyboard.dismiss} hitSlop={8}>
                <Text style={[styles.doneText, { color: accent }]}>Done</Text>
              </Pressable>
            </View>
          )}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={Keyboard.dismiss}
            showsVerticalScrollIndicator={false}
            style={styles.scroll}>
            <Pressable onPress={Keyboard.dismiss}>{children}</Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 16,
  },
  doneBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 10,
    marginBottom: 12,
  },
  doneText: {
    fontSize: 15,
    fontWeight: '600',
  },
  scroll: {
    flexShrink: 1,
  },
});

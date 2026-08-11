// NOT ROUTED. The Messages tab was replaced by the Shift Calendar (see
// app/(tabs)/_layout.tsx), and app/(tabs)/messages.tsx was deleted with it —
// but nothing about messaging was torn out: the `message` table, its RLS
// policies, the read receipts in 20260724050000_message_read_receipts.sql,
// and every message anyone has sent are all untouched, and this screen plus
// hooks/use-messages.ts still work as-is. Re-adding a route file that
// renders <MessagesScreen /> is all it takes to bring the feature back.
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMessages, type Message } from '@/hooks/use-messages';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatRelativeShort } from '@/lib/format-time';
import { usePatientContext } from '@/lib/patient-context';

function MessageRow({ message }: { message: Message }) {
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');

  const read = message.readByCount > 0;

  return (
    <View style={[styles.row, { borderBottomColor: border }]}>
      <View style={styles.rowHeader}>
        <Text style={[styles.sender, { color: text }]}>{message.sender_name}</Text>
        <Text style={[styles.time, { color: muted }]}>{formatRelativeShort(message.created_at)}</Text>
      </View>
      <Text style={[styles.body, { color: text }]}>{message.body}</Text>
      {/* Read receipt on your own outgoing messages only (Part B #5): a
          double check + count once anyone else has opened the thread since,
          a single "Sent" check before that. */}
      {message.isMine && (
        <Text style={[styles.receipt, { color: read ? accent : muted }]}>
          {read ? `✓✓ Read by ${message.readByCount}` : '✓ Sent'}
        </Text>
      )}
    </View>
  );
}

export function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');

  const { user, patient } = usePatientContext();
  const { messages, loading, sendMessage, markRead } = useMessages(patient.id, user.id);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);

  // Viewing the thread marks everything in it read (and refetches, so your
  // own messages' "Read by N" reflects others' receipts too).
  useFocusEffect(
    useCallback(() => {
      markRead();
    }, [markRead])
  );

  const handleSend = async () => {
    if (!draft.trim() || sending) return;
    setSending(true);
    const { error } = await sendMessage(draft);
    setSending(false);
    if (!error) setDraft('');
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top}>
      <Text style={[styles.title, { color: text }]}>Messages</Text>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <MessageRow message={item} />}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: muted }]}>No messages yet.</Text>
          }
        />
      )}

      <View style={[styles.inputRow, { borderTopColor: border, paddingBottom: insets.bottom + 12 }]}>
        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Write a message…"
          placeholderTextColor={muted}
          value={draft}
          onChangeText={setDraft}
          multiline
        />
        <Pressable
          onPress={handleSend}
          disabled={sending || !draft.trim()}
          style={({ pressed }) => [
            styles.sendButton,
            { backgroundColor: accent },
            (pressed || sending || !draft.trim()) && styles.dim,
          ]}>
          <Text style={styles.sendText}>Send</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingHorizontal: 20,
    flexGrow: 1,
  },
  empty: {
    fontSize: 15,
    marginTop: 24,
    textAlign: 'center',
  },
  row: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    gap: 4,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  sender: {
    fontSize: 14,
    fontWeight: '700',
  },
  time: {
    fontSize: 12,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
  },
  receipt: {
    fontSize: 12,
    fontWeight: '600',
    alignSelf: 'flex-end',
    marginTop: 2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 100,
  },
  sendButton: {
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  dim: {
    opacity: 0.5,
  },
  sendText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
});

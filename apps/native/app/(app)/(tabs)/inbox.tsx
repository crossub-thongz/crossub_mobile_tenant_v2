import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { messageWhen, type InboxFilter, type Thread } from '@/src/demo/model';
import { messagePath } from '@/src/flows/messages';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { PropertyChip } from '@/src/ui/flow-frame';
import { Card, Screen, Section, TabHeader, Tag } from '@/src/ui/ui';

const FILTERS: { id: InboxFilter; label: string }[] = [
  { id: 'All', label: 'All' },
  { id: 'Unread', label: 'Unread' },
];
const CATEGORY_ORDER: Thread['category'][] = ['Maintenance', 'Inspection', 'Leasing', 'General'];

function inboxPreview(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export default function InboxScreen() {
  const router = useRouter();
  const demo = useDemo();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Thread['category'][] | null>(null);
  const categories = CATEGORY_ORDER.filter((name) => demo.threads.some((thread) => thread.category === name));
  const chosen = (picked ?? categories).filter((name) => categories.includes(name));
  const narrowed = chosen.length !== categories.length;
  const threads = demo.threads.filter((thread) => {
    if (!chosen.includes(thread.category)) return false;
    if (demo.inboxFilter === 'Unread' && !thread.unread) return false;
    const needle = query.trim().toLowerCase();
    return !needle || `${thread.subject} ${thread.preview}`.toLowerCase().includes(needle);
  });

  function toggleCategory(name: Thread['category']) {
    setPicked((current) => {
      const base = current ?? categories;
      return base.includes(name) ? base.filter((item) => item !== name) : [...base, name];
    });
  }

  return (
    <Screen tab>
      <TabHeader kicker="" title="Inbox" />
      <PropertyChip switchable />
      <View style={styles.search}>
        <Ionicons name="search" size={16} color="#56766f" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search conversations"
          placeholderTextColor="#56766f"
          style={styles.searchInput}
        />
      </View>
      <Section
        title="Conversations"
        action={
          <Pressable accessibilityRole="button" accessibilityLabel="New message" onPress={() => router.push(messagePath('New message'))}>
            <Text style={styles.link}>New</Text>
          </Pressable>
        }
      />
      <View style={styles.pills}>
        <View style={styles.pillGroup}>
          {FILTERS.map((item, index) => (
            <View key={item.id} style={styles.pillSlot}>
              {index === 1 ? <View style={styles.divider} /> : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => demo.setInboxFilter(item.id)}
                style={[styles.pill, demo.inboxFilter === item.id && styles.pillOn]}
              >
                <Text style={[styles.pillText, demo.inboxFilter === item.id && styles.pillTextOn]}>{item.label}</Text>
              </Pressable>
            </View>
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Filter categories" onPress={() => setMenuOpen(true)} style={styles.filterBtn}>
          <Ionicons name={narrowed ? 'options-outline' : 'options'} size={18} color={narrowed ? colors.ink : colors.greenDark} />
        </Pressable>
      </View>
      {demo.accountStatus === 'ready' && threads.length === 0 ? (
        <Text style={styles.muted}>
          {chosen.length === 0 ? 'Choose a category in the filter.' : demo.inboxFilter === 'Unread' ? 'No unread conversations.' : 'No conversations here.'}
        </Text>
      ) : null}
      {threads.map((thread) => (
        <Card
          key={thread.id}
          onPress={() => {
            if (thread.unread) demo.markThreadRead(thread.id);
            router.push(thread.route);
          }}
        >
          <View style={styles.between}>
            <Text style={styles.subject} numberOfLines={2}>
              {thread.subject}
            </Text>
            <View style={styles.whenCol}>
              <Text style={styles.when}>{messageWhen(thread.lastAt)}</Text>
              {thread.unread ? <View style={styles.unread} /> : null}
            </View>
          </View>
          <Text style={styles.preview} numberOfLines={2}>
            {inboxPreview(thread.preview)}
          </Text>
          <View style={styles.tagRow}>
            <Tag label={thread.category} tone={thread.status === 'Completed' ? 'green' : 'neutral'} />
          </View>
        </Card>
      ))}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable accessibilityLabel="Close filter" style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Categories</Text>
            {categories.map((name) => {
              const on = chosen.includes(name);
              return (
                <Pressable key={name} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleCategory(name)} style={styles.checkRow}>
                  <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.green : colors.muted} />
                  <Text style={styles.checkLabel}>{name}</Text>
                </Pressable>
              );
            })}
            {categories.length === 0 ? <Text style={styles.muted}>No categories on this tenancy.</Text> : null}
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  subject: { flexGrow: 1, flexShrink: 1, flexBasis: 0, color: colors.ink, fontSize: 15, lineHeight: 20, minHeight: 40, fontWeight: '700' },
  preview: { color: colors.muted, fontSize: 12, lineHeight: 18, height: 36 },
  tagRow: { flexDirection: 'row', alignItems: 'center' },
  whenCol: { alignItems: 'flex-end', gap: 6 },
  when: { flexShrink: 0, color: colors.muted, fontSize: 12, lineHeight: 18 },
  unread: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#00ad81' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  link: { color: colors.green, fontWeight: '700' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#deebe6', borderRadius: 14, paddingHorizontal: 12 },
  searchInput: { flex: 1, height: 44, color: colors.ink, fontSize: 14 },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pillGroup: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  pillSlot: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  divider: { width: 0, height: 0 },
  pill: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, borderRadius: 19 },
  filterBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(6, 64, 99, 0.35)', justifyContent: 'flex-start', paddingTop: 120, paddingHorizontal: 20 },
  sheet: { backgroundColor: '#fff', borderRadius: 18, padding: 16, gap: 4 },
  sheetTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  checkLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  pillOn: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { color: '#78857b', fontSize: 12, fontWeight: '600' },
  pillTextOn: { color: '#fff' },
  between: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { downloadAuthedPdf, isApiFile } from '@/src/api/files';
import { loadNoticePrefs } from '@/src/notifications/preferences';
import { pickEvidence } from '@/src/api/pick-evidence';
import type { EvidenceFile } from '@/src/api/tenant';
import { messageWhen, type Thread } from '@/src/demo/model';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { FlowTitle, PropertyChip, SoftNote } from '@/src/ui/flow-frame';
import { BackButton, Button, Card, Field, Input, Notice, Screen, Tag, taskTone } from '@/src/ui/ui';

const CATEGORIES: Thread['category'][] = ['General', 'Maintenance', 'Inspection', 'Leasing'];

function firstParam(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() ?? '';
}

export function messagePath(subject: string, category?: Thread['category']): string {
  const params = new URLSearchParams({ subject });
  if (category) params.set('category', category);
  return `/flow/new-message?${params.toString()}`;
}

/** Compose a message already tied to the task the tenant was looking at. */
export function taskMessagePath(input: {
  subject: string;
  category: Thread['category'];
  caseType: 'MAINTENANCE' | 'INSPECTION' | 'LEASING' | 'RENT_REVIEW';
  caseId: string;
}): string {
  const params = new URLSearchParams({
    subject: input.subject,
    category: input.category,
    caseType: input.caseType,
    caseId: input.caseId,
  });
  return `/flow/new-message?${params.toString()}`;
}

/** Tenants do not have CROS AI. A saved link returns to the inbox. */
export function CrosScreen() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/inbox');
  }, [router]);
  return null;
}

export function NewMessageScreen() {
  const router = useRouter();
  const demo = useDemo();
  const params = useLocalSearchParams<{ subject?: string; category?: string; caseType?: string; caseId?: string }>();
  const presetSubject = firstParam(params.subject);
  const presetCategory = firstParam(params.category);
  const caseType = firstParam(params.caseType);
  const caseId = firstParam(params.caseId);
  const linkedCategory = (CATEGORIES as string[]).includes(presetCategory) ? (presetCategory as Thread['category']) : 'General';
  const [category, setCategory] = useState<Thread['category']>(linkedCategory);
  const [subject, setSubject] = useState(presetSubject);
  const [body, setBody] = useState('');
  useEffect(() => {
    if (presetSubject) setSubject(presetSubject);
    if ((CATEGORIES as string[]).includes(presetCategory)) setCategory(presetCategory as Thread['category']);
  }, [presetSubject, presetCategory]);
  const [file, setFile] = useState<EvidenceFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <Screen>
      <BackButton />
      <Text style={styles.h2}>New message</Text>
      <Text style={styles.muted}>Routed to {demo.scenario.team} for this tenancy.</Text>
      <Card>
        <Field label="Category">
          <View style={styles.pills}>
            {CATEGORIES.map((item) => (
              <Pressable key={item} accessibilityRole="button" onPress={() => setCategory(item)} style={[styles.pill, category === item && styles.pillOn]}>
                <Text style={[styles.pillText, category === item && styles.pillTextOn]}>{item}</Text>
              </Pressable>
            ))}
          </View>
        </Field>
        <Field label="Subject">
          <Input value={subject} onChangeText={setSubject} placeholder="What is this about?" />
        </Field>
        <Field label="Message">
          <Input multiline value={body} onChangeText={setBody} placeholder="How can we help?" />
        </Field>
        <Button label={file ? file.fileName : 'Attach a photo or video'} tone="outline" onPress={() => void chooseFile(setFile, setError)} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          label="Send message"
          onPress={() => {
            const linked =
              caseType === 'MAINTENANCE' || caseType === 'INSPECTION' || caseType === 'LEASING' || caseType === 'RENT_REVIEW'
                ? caseType
                : undefined;
            return demo.createThread({ category, subject, body, file, caseType: linked, caseId: linked && caseId ? caseId : undefined }).then((id) => {
              if (id) router.replace(`/flow/conversation?thread=${id}`);
            });
          }}
        />
      </Card>
    </Screen>
  );
}

function enquiryStatus(unread: boolean, closed: boolean): 'Action Required' | 'In Progress' | 'Completed' {
  if (closed) return 'Completed';
  if (unread) return 'Action Required';
  return 'In Progress';
}

export function ConversationScreen() {
  const router = useRouter();
  const demo = useDemo();
  const params = useLocalSearchParams<{ thread?: string }>();
  const threadId = Array.isArray(params.thread) ? params.thread[0] : params.thread;
  useEffect(() => {
    if (!threadId) return;
    if (!demo.threads.some((item) => item.id === threadId && item.unread)) return;
    demo.markThreadRead(threadId);
  }, [demo, threadId]);
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [file, setFile] = useState<EvidenceFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const thread = demo.threads.find((item) => item.id === threadId);
  const reply = demo.replies[threadId];
  const closed = thread?.status === 'Completed';
  const history = thread?.messages ?? [];
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const composerOpen = Boolean(thread && !closed);
  return (
    <SafeAreaView style={styles.chatSafe} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.chatHeader}>
          <BackButton fallback="/inbox" />
          {thread?.caseRoute ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More"
              onPress={() => setMenu((open) => !open)}
              style={styles.menuBtn}
            >
              <Ionicons name="ellipsis-horizontal" size={20} color="#111111" />
            </Pressable>
          ) : (
            <View style={styles.menuBtnSpacer} />
          )}
        </View>
        {menu && thread?.caseRoute ? (
          <View style={styles.dropdownWrap}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const route = thread.caseRoute;
                setMenu(false);
                if (route) router.push(route);
              }}
              style={styles.dropdownRow}
            >
              <Text style={styles.title}>Open the related case</Text>
            </Pressable>
          </View>
        ) : null}
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.chatScroll, !composerOpen && { paddingBottom: 24 + insets.bottom }]}
        >
          <View style={styles.subjectRow}>
            <Text style={styles.subjectTitle}>{thread?.subject || 'Conversation'}</Text>
            {thread ? <Tag label={enquiryStatus(Boolean(thread.unread), closed)} tone={taskTone(enquiryStatus(Boolean(thread.unread), closed))} /> : null}
          </View>
          <PropertyChip />
          {thread ? <Text style={styles.muted}>{demo.scenario.team}</Text> : null}
          {!thread ? <Notice>This conversation is not on your account.</Notice> : null}
          {closed ? (
            <Card>
              <View style={styles.teamRow}>
                <Image source={require('../../assets/slice2/closed.png')} style={styles.teamIcon} />
                <View style={styles.flex}>
                  <Text style={styles.title}>Closed by your manager</Text>
                  <Text style={styles.muted}>This thread is complete and replies are turned off.</Text>
                </View>
              </View>
            </Card>
          ) : null}
          {closed && history.length > 0 ? <Text style={styles.kicker}>CONVERSATION HISTORY</Text> : null}
          {history.length === 0 && thread?.preview ? (
            <Bubble mine={false} text={thread.preview} meta={[demo.scenario.team, messageWhen(thread.lastAt)].filter(Boolean).join(' · ')} />
          ) : null}
          {history.map((message, index) => (
            <Bubble
              key={`${message.body}-${index}`}
              mine={message.fromSelf}
              text={message.body}
              meta={[message.fromSelf ? 'You' : demo.scenario.team, messageWhen(message.at)].filter(Boolean).join(' · ')}
              attachments={message.attachments}
              onOpenFile={(url, name) => openMessageFile(url, name, setError)}
            />
          ))}
          {reply ? <Bubble mine text={reply} meta="You" /> : null}
          {closed ? (
            <>
              <Text style={styles.center}>Need a follow-up? Start a new thread below.</Text>
              <Button label="Start new enquiry" onPress={() => router.push(messagePath('New enquiry'))} />
            </>
          ) : null}
          {error && !composerOpen ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
        {composerOpen ? (
          <View style={[styles.composerDock, { paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 12) }]}>
            {file ? <Text style={styles.fileName} numberOfLines={1}>{file.fileName}</Text> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.composer}>
              <View style={styles.flex}>
                <Input value={text} onChangeText={setText} placeholder="Write a message" style={styles.composerInput} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Attach a file"
                onPress={() => void chooseFile(setFile, setError)}
                style={styles.attach}
              >
                <Ionicons name="attach-outline" size={22} color={file ? colors.greenDark : '#111111'} />
              </Pressable>
              <Button
                label="Send"
                onPress={() => {
                  return demo.sendChat(threadId, text, file).then((sent) => {
                    if (sent) {
                      setText('');
                      setFile(null);
                    }
                  });
                }}
              />
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function chooseFile(setFile: (file: EvidenceFile | null) => void, setError: (message: string | null) => void) {
  void pickEvidence()
    .then((picked) => {
      if (!picked) return;
      setError(null);
      setFile(picked);
    })
    .catch((err) => setError(err instanceof Error ? err.message : 'Could not open the photo library'));
}

function openMessageFile(url: string, name: string, setError: (message: string | null) => void) {
  if (!url) {
    setError('This file has no link.');
    return;
  }
  if (isApiFile(url)) {
    void downloadAuthedPdf(url, name).catch((err) => setError(err instanceof Error ? err.message : 'Could not open this file'));
    return;
  }
  void Linking.openURL(url).catch(() => setError('Could not open this file'));
}

export function CompletedChatScreen() {
  const router = useRouter();
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Conversation" badge="Closed" tone="amber" />
      <PropertyChip />
      <Card>
        <View style={styles.teamRow}>
          <Image source={require('../../assets/slice2/closed.png')} style={styles.teamIcon} />
          <View style={styles.flex}>
            <Text style={styles.title}>Closed by your manager</Text>
            <Text style={styles.muted}>This thread is complete and replies are turned off.</Text>
          </View>
        </View>
      </Card>
      <Text style={styles.center}>Need a follow-up? Start a new thread below.</Text>
      <Button label="Start new enquiry" onPress={() => router.push(messagePath('New enquiry'))} />
    </Screen>
  );
}

export function NotificationsScreen() {
  const router = useRouter();
  const { notices, markNoticeRead, markAllNoticesRead } = useDemo();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  useFocusEffect(
    useCallback(() => {
      void loadNoticePrefs().then((prefs) => {
        setHidden(new Set(Object.entries(prefs).filter(([, on]) => !on).map(([id]) => id)));
      });
    }, []),
  );
  const [filter, setFilter] = useState<'All' | 'Unread' | string>('All');
  const [menu, setMenu] = useState(false);
  const visible = notices.filter((item) => !hidden.has(item.type));
  const unread = visible.filter((item) => !item.read);
  const types = [...new Set(visible.map((item) => item.type))];
  const shown = visible.filter((item) => {
    if (filter === 'All') return true;
    if (filter === 'Unread') return !item.read;
    return item.type === filter;
  });
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Notifications" />
      <View style={styles.filters}>
        <FilterChip label={`All (${visible.length})`} on={filter === 'All'} onPress={() => setFilter('All')} />
        <FilterChip label={`Unread (${unread.length})`} on={filter === 'Unread'} onPress={() => setFilter('Unread')} />
        {types.map((type) => (
          <FilterChip
            key={type}
            label={`${noticeLabel(type)} (${visible.filter((item) => item.type === type).length})`}
            on={filter === type}
            onPress={() => setFilter(type)}
          />
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={() => setMenu((value) => !value)} style={styles.more}>
          <Text style={styles.title}>···</Text>
        </Pressable>
      </View>
      {menu ? (
        <Card>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setMenu(false);
              markAllNoticesRead();
            }}
            style={styles.menuRow}
          >
            <Image source={require('../../assets/slice2/mark-read.png')} style={styles.menuIcon} />
            <Text style={styles.title}>Mark all as read</Text>
          </Pressable>
        </Card>
      ) : null}
      {shown.length === 0 ? <Notice>No notices.</Notice> : null}
      {shown.map((item) => (
        <Card
          key={item.id}
          onPress={() => {
            if (!item.read) markNoticeRead(item.id);
            router.push(item.href);
          }}
        >
          <View style={styles.noticeRow}>
            <Image source={noticeIcon(item.type)} style={styles.menuIcon} />
            <View style={styles.flex}>
              <View style={styles.noticeHead}>
                <Text style={styles.noticeTitle}>{item.title}</Text>
                {item.createdAt ? <Text style={styles.when}>{ago(item.createdAt)}</Text> : null}
              </View>
              <Text style={styles.muted}>{item.body}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

function FilterChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.filter, on && styles.filterOn]}>
      <Text style={[styles.filterText, on && styles.filterTextOn]}>{label}</Text>
    </Pressable>
  );
}

function ago(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

function noticeLabel(type: string): string {
  if (type === 'MAINTENANCE') return 'Maintenance';
  if (type === 'INSPECTION') return 'Inspection';
  if (type === 'MESSAGE') return 'Messages';
  if (type === 'RENT_REVIEW') return 'Rent review';
  if (type === 'LEASE') return 'Lease';
  if (type === 'RENT_DUE' || type === 'RENT_RECEIVED') return 'Rent';
  return type.replaceAll('_', ' ');
}

function noticeIcon(type: string): ImageSourcePropType {
  if (type === 'MAINTENANCE') return require('../../assets/slice2/maint.png');
  if (type === 'INSPECTION') return require('../../assets/slice2/inspection.png');
  if (type === 'LEASE') return require('../../assets/slice2/bond.png');
  return require('../../assets/slice2/scheduled.png');
}

function Bubble({
  mine,
  text,
  meta,
  attachments,
  onOpenFile,
}: {
  mine: boolean;
  text: string;
  meta: string;
  attachments?: { fileName: string; url: string }[];
  onOpenFile?: (url: string, name: string) => void;
}) {
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      {text ? <Text style={styles.body}>{text}</Text> : null}
      {attachments?.map((file) => (
        <Text key={file.url} style={styles.link} onPress={() => onOpenFile?.(file.url, file.fileName)}>
          {file.fileName}
        </Text>
      ))}
      <Text style={styles.meta}>{meta}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h2: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  title: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  body: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  meta: { color: '#8b998c', fontSize: 11, marginTop: 6 },
  bubble: { maxWidth: '88%', borderRadius: 15, padding: 12 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.greenWash },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  chatSafe: { flex: 1, backgroundColor: colors.bg },
  chatHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 4 },
  menuBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBtnSpacer: { width: 44, height: 44 },
  chatScroll: { padding: 20, gap: 12 },
  subjectRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  subjectTitle: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 28, fontWeight: '700', letterSpacing: -0.4 },
  composerDock: { paddingHorizontal: 16, paddingTop: 8, gap: 8, backgroundColor: colors.bg },
  composer: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  composerInput: { borderRadius: 24 },
  attach: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileName: { color: colors.greenDark, fontSize: 12, fontWeight: '700' },
  dropdownWrap: {
    alignSelf: 'flex-end',
    marginTop: 8,
    marginRight: 20,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    minWidth: 220,
  },
  dropdownRow: { paddingHorizontal: 14, paddingVertical: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { borderWidth: 1, borderColor: colors.line, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.card },
  pillOn: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  pillTextOn: { color: '#fff' },
  error: { color: colors.danger, fontSize: 13 },
  link: { color: colors.green, fontSize: 13, fontWeight: '700', marginTop: 6 },
  kicker: { color: colors.green, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  teamIcon: { width: 22, height: 22 },
  flex: { flex: 1, minWidth: 0 },
  center: { color: colors.ink, textAlign: 'center', fontSize: 14 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  filter: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  filterOn: { backgroundColor: colors.green, borderColor: colors.green },
  filterText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  filterTextOn: { color: '#fff' },
  more: { marginLeft: 'auto', padding: 6 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  menuIcon: { width: 22, height: 22 },
  noticeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  noticeHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  noticeTitle: { flex: 1, flexShrink: 1, color: colors.ink, fontSize: 15, fontWeight: '700' },
  when: { flexShrink: 0, color: colors.muted, fontSize: 12, lineHeight: 18 },
  chevron: { color: colors.muted, fontSize: 20 },
});

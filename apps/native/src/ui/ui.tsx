import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter, type Href } from 'expo-router';
import { createContext, forwardRef, useContext, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Animated, Easing, Image, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { ScrollView as GestureScrollView, type GestureType } from 'react-native-gesture-handler';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { sliceSource, type SliceName } from '@/src/ui/slice';

const BackBarContext = createContext<((fallback: Href | null) => void) | null>(null);
export const TabSwipeContext = createContext<RefObject<GestureType | undefined> | null>(null);
const TabHeaderContext = createContext<((header: { kicker: string; title: string } | null) => void) | null>(null);
const HeaderSwitchContext = createContext<(handler: (() => void) | null) => void>(() => {});

/** Top-right control. Four arrows mean this screen can switch to another view. */
export function HeaderSwitch({ onPress }: { onPress: () => void }) {
  const register = useContext(HeaderSwitchContext);
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;
  useLayoutEffect(() => {
    register(() => onPressRef.current());
    return () => register(null);
  }, [register]);
  return null;
}

export function Screen({
  children,
  tab = false,
  background,
  footer,
  avoidKeyboard = false,
}: {
  children: ReactNode;
  tab?: boolean;
  background?: string;
  footer?: ReactNode;
  avoidKeyboard?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { refreshAccount, accountStatus } = useDemo();
  const [pulling, setPulling] = useState(false);
  const [back, setBack] = useState<Href | null>(null);
  const [tabHeader, setTabHeader] = useState<{ kicker: string; title: string } | null>(null);
  const refreshControl =
    accountStatus === 'idle' ? undefined : (
      <RefreshControl
        refreshing={pulling}
        tintColor={colors.green}
        onRefresh={() => {
          setPulling(true);
          void refreshAccount().finally(() => setPulling(false));
        }}
      />
    );
  const claim = useMemo(() => (fallback: Href | null) => setBack(fallback), []);
  const swipe = useContext(TabSwipeContext);
  const claimHeader = useMemo(() => (header: { kicker: string; title: string } | null) => setTabHeader(header), []);
  const switchRef = useRef<(() => void) | null>(null);
  const [showSwitch, setShowSwitch] = useState(false);
  const registerSwitch = useMemo(
    () => (handler: (() => void) | null) => {
      switchRef.current = handler;
      setShowSwitch((current) => (current === Boolean(handler) ? current : Boolean(handler)));
    },
    [],
  );
  const frame = (
    <HeaderSwitchContext.Provider value={registerSwitch}>
    <SafeAreaView style={[styles.safe, background ? { backgroundColor: background } : null]} edges={tab ? ['top'] : ['top', 'bottom']}>
          {back != null ? (
            <View style={styles.backBar}>
              <BackButton fallback={back} pinned />
              <HeaderTools showSwitch={showSwitch} onSwitch={() => switchRef.current?.()} />
            </View>
          ) : null}
          {tabHeader ? (
            <View style={styles.headerBar}>
              <TabHeaderView kicker={tabHeader.kicker} title={tabHeader.title} pinned showSwitch={showSwitch} onSwitch={() => switchRef.current?.()} />
            </View>
          ) : null}
          {tab ? (
            <GestureScrollView
              style={styles.fill}
              directionalLockEnabled
              nestedScrollEnabled
              {...(swipe ? { waitFor: swipe } : {})}
              contentContainerStyle={[
                styles.scroll,
                back != null && styles.scrollWithBack,
                tabHeader != null && styles.scrollWithHeader,
                { paddingBottom: footer ? 16 : 125 + Math.max(insets.bottom, 10) },
              ]}
              keyboardShouldPersistTaps="handled"
              refreshControl={refreshControl}
            >
              {children}
            </GestureScrollView>
          ) : (
            <ScrollView
              style={styles.fill}
              contentContainerStyle={[
                styles.scroll,
                back != null && styles.scrollWithBack,
                tabHeader != null && styles.scrollWithHeader,
                { paddingBottom: footer ? 16 : 24 + Math.max(insets.bottom, 12) },
              ]}
              keyboardShouldPersistTaps="handled"
              refreshControl={refreshControl}
            >
              {children}
            </ScrollView>
          )}
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </SafeAreaView>
    </HeaderSwitchContext.Provider>
  );
  return (
    <BackBarContext.Provider value={claim}>
      <TabHeaderContext.Provider value={claimHeader}>
        {avoidKeyboard ? (
          <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {frame}
          </KeyboardAvoidingView>
        ) : (
          frame
        )}
      </TabHeaderContext.Provider>
    </BackBarContext.Provider>
  );
}

function HeaderTools({ showSwitch = false, onSwitch }: { showSwitch?: boolean; onSwitch?: () => void }) {
  const router = useRouter();
  const unreadNotices = useDemo().notices.some((item) => !item.read);
  return (
    <View style={styles.headerTools}>
      {showSwitch ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Demo options" onPress={onSwitch} style={styles.iconBtn}>
          <Ionicons name="move-outline" size={18} color={colors.ink} />
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Notifications"
        onPress={() => router.push('/flow/notifications')}
        style={styles.iconBtn}
      >
        <Ionicons name="notifications-outline" size={18} color={colors.ink} />
        {unreadNotices ? <View style={styles.badge} /> : null}
      </Pressable>
    </View>
  );
}

function TabHeaderView({
  kicker,
  title,
  pinned = false,
  showSwitch = false,
  onSwitch,
}: {
  kicker: string;
  title: string;
  pinned?: boolean;
  showSwitch?: boolean;
  onSwitch?: () => void;
}) {
  return (
    <View style={[styles.top, pinned && styles.topPinned]}>
      <View style={styles.grow}>
        {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
        <Text style={styles.h1}>{title}</Text>
      </View>
      <HeaderTools showSwitch={showSwitch} onSwitch={onSwitch} />
    </View>
  );
}

export function TabHeader({ kicker, title }: { kicker: string; title: string }) {
  const claim = useContext(TabHeaderContext);
  useLayoutEffect(() => {
    if (!claim) return;
    claim({ kicker, title });
    return () => claim(null);
  }, [claim, kicker, title]);
  if (claim) return null;
  return <TabHeaderView kicker={kicker} title={title} />;
}

export function BackButton({
  fallback = '/',
  pinned = false,
  inline = false,
  onPress,
}: {
  fallback?: Href;
  pinned?: boolean;
  inline?: boolean;
  onPress?: () => void;
}) {
  const router = useRouter();
  const claim = useContext(BackBarContext);
  const scale = useRef(new Animated.Value(1)).current;
  const [hovered, setHovered] = useState(false);
  useLayoutEffect(() => {
    if (!claim || pinned || inline) return;
    claim(fallback);
    return () => claim(null);
  }, [claim, pinned, inline, fallback]);
  if (claim && !pinned && !inline) return null;
  const animate = (to: number) => {
    Animated.timing(scale, {
      toValue: to,
      duration: 150,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
  };
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => (onPress ? onPress() : router.canGoBack() ? router.back() : router.replace(fallback))}
        onPressIn={() => animate(0.95)}
        onPressOut={() => animate(1)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={({ pressed }) => [styles.back, (pressed || hovered) && styles.backHot]}
      >
        <Ionicons name="arrow-back" size={20} color="#115B5C" />
      </Pressable>
    </Animated.View>
  );
}

export function Card({
  children,
  soft = false,
  onPress,
  style,
}: {
  children: ReactNode;
  soft?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const cardStyle = [styles.card, soft && styles.soft, style];
  if (!onPress) return <View style={cardStyle}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={cardStyle}>
      {children}
    </Pressable>
  );
}

export function Section({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action}
    </View>
  );
}

export function RowItem({
  icon,
  title,
  subtitle,
  tag,
  tagTone,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  tag?: string;
  tagTone?: 'neutral' | 'green' | 'amber' | 'red';
  onPress?: () => void;
}) {
  const body = (
    <View style={styles.row}>
      <View style={styles.glyph}>
        <Ionicons name={icon} size={18} color={colors.ink} />
      </View>
      <View style={styles.grow}>
        <Text style={styles.itemTitle}>{title}</Text>
        {subtitle ? <Text style={styles.itemSub}>{subtitle}</Text> : null}
      </View>
      {tag ? <Tag label={tag} tone={tagTone ?? taskTone(tag)} /> : null}
      <Ionicons name="chevron-forward" size={16} color="#9bad9f" />
    </View>
  );
  if (!onPress) return <View style={styles.item}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.item}>
      {body}
    </Pressable>
  );
}

export function taskTone(label: string): 'neutral' | 'green' | 'amber' | 'red' {
  if (label === 'Action required') return 'red';
  if (label === 'In progress') return 'amber';
  if (label === 'Completed') return 'green';
  return 'neutral';
}

export function Tag({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'green' | 'amber' | 'red' }) {
  return (
    <View style={[styles.tag, tone === 'green' && styles.tagGreen, tone === 'amber' && styles.tagAmber, tone === 'red' && styles.tagRed]}>
      <Text style={[styles.tagText, tone === 'green' && styles.tagTextGreen, tone === 'amber' && styles.tagTextAmber, tone === 'red' && styles.tagTextRed]}>{label}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  tone = 'primary',
  disabled = false,
  icon,
  glyph,
  glyphColor,
}: {
  label: string;
  onPress: () => unknown;
  tone?: 'primary' | 'secondary' | 'outline';
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  glyph?: SliceName;
  glyphColor?: string;
}) {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const blocked = disabled || pending;

  function handlePress() {
    if (locked.current || disabled) return;
    locked.current = true;
    setPending(true);
    Promise.resolve(onPress()).finally(() => {
      locked.current = false;
      setPending(false);
    });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: blocked }}
      disabled={blocked}
      onPress={handlePress}
      style={[styles.button, tone === 'secondary' && styles.buttonSecondary, tone === 'outline' && styles.buttonOutline, blocked && styles.buttonDisabled]}
    >
      {glyph ? (
        <Image source={sliceSource(glyph)} style={styles.buttonGlyph} resizeMode="contain" tintColor={glyphColor} />
      ) : icon ? (
        <Ionicons name={icon} size={16} color={tone === 'primary' ? '#fff' : colors.greenDark} />
      ) : null}
      <Text style={[styles.buttonText, tone !== 'primary' && styles.buttonTextDark]}>{label}</Text>
    </Pressable>
  );
}

export function Notice({ children }: { children: string }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

export const Input = forwardRef<ComponentRef<typeof TextInput>, TextInputProps>(function Input({ style, multiline, ...props }, ref) {
  return <TextInput ref={ref} placeholderTextColor="#8b9b90" {...props} multiline={multiline} style={[styles.input, multiline && styles.multiline, style]} />;
});

export function Choice({
  selected,
  title,
  body,
  onPress,
}: {
  selected: boolean;
  title: string;
  body?: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.choice, selected && styles.choiceOn]}>
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={18} color={selected ? colors.green : colors.muted} />
      <View style={styles.grow}>
        <Text style={styles.itemTitle}>{title}</Text>
        {body ? <Text style={styles.itemSub}>{body}</Text> : null}
      </View>
    </Pressable>
  );
}

export function TaskHeader({ title, status }: { title: string; status: string }) {
  const tone = status === 'Completed' || status === 'Scheduled' ? 'green' : 'amber';
  return (
    <View style={styles.taskHead}>
      <View style={styles.grow}>
        <Text style={styles.h2}>{title}</Text>
        <PropertyLine />
      </View>
      <Tag label={status} tone={tone} />
    </View>
  );
}

export function PropertyLine() {
  const { property } = useDemo();
  return <Text style={styles.itemSub}>{property.title}</Text>;
}

export function Timeline({ status }: { status: string }) {
  const { scenario } = useDemo();
  const events = [
    ['Task created', 'Your property management team opened this task.'],
    ['Under review', `Updated by ${scenario.team}.`],
    ['Current stage', status],
  ];
  return (
    <View style={styles.section}>
      <Section title="Timeline" />
      <Card>
        {events.map(([title, body]) => (
          <View key={title} style={styles.event}>
            <View style={styles.dot} />
            <Text style={styles.itemTitle}>{title}</Text>
            <Text style={styles.itemSub}>{body}</Text>
          </View>
        ))}
      </Card>
    </View>
  );
}

export function ToastHost() {
  const { toast } = useDemo();
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={styles.toastWrap}>
      <View style={styles.toast}>
        <Text style={styles.toastText}>{toast}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8, backgroundColor: colors.bg },
  backBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4, backgroundColor: colors.bg },
  headerBar: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4, backgroundColor: colors.bg },
  scroll: { padding: 20, gap: 12 },
  scrollWithBack: { paddingTop: 8 },
  scrollWithHeader: { paddingTop: 8 },
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  topPinned: { marginBottom: 0 },
  headerTools: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  kicker: { color: colors.green, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  h1: { color: colors.ink, fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  h2: { color: colors.ink, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: { position: 'absolute', top: 6, right: 6, width: 7, height: 7, borderRadius: 4, backgroundColor: '#00ad81' },
  back: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#D6E6E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backHot: { backgroundColor: '#edf7f3' },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
    padding: 16,
    gap: 10,
  },
  soft: { backgroundColor: colors.soft, borderColor: colors.greenLine },
  section: { gap: 10, marginTop: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  item: { paddingVertical: 8 },
  glyph: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: '#f0f4f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  itemSub: { color: colors.muted, fontSize: 12, marginTop: 3, lineHeight: 17 },
  tag: { flexShrink: 0, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#eef1ef' },
  tagGreen: { backgroundColor: colors.greenTag },
  tagAmber: { backgroundColor: colors.amberBg },
  tagRed: { backgroundColor: '#fde8ea' },
  tagText: { fontSize: 10, fontWeight: '700', color: '#75847a' },
  tagTextGreen: { color: colors.greenDark },
  tagTextAmber: { color: colors.amber },
  tagTextRed: { color: colors.danger },
  button: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
  },
  buttonGlyph: { width: 16, height: 16 },
  buttonSecondary: { backgroundColor: '#f0f4f1' },
  buttonOutline: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.greenLine },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  buttonTextDark: { color: colors.green },
  notice: { backgroundColor: colors.notice, borderRadius: 12, padding: 12 },
  noticeText: { color: colors.noticeText, fontSize: 12, lineHeight: 18 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#58695e' },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    borderColor: '#e4eeea',
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: colors.ink,
    fontSize: 14,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  choice: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 13,
    padding: 14,
    backgroundColor: colors.card,
  },
  choiceOn: { borderColor: colors.green, backgroundColor: colors.soft },
  taskHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 4 },
  event: { paddingLeft: 14, borderLeftWidth: 2, borderLeftColor: colors.greenLine, paddingBottom: 14, gap: 4 },
  dot: {
    position: 'absolute',
    left: -6,
    top: 4,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.green,
  },
  toastWrap: { position: 'absolute', left: 20, right: 20, bottom: 28 },
  toast: { backgroundColor: '#213d2c', borderRadius: 13, padding: 14 },
  toastText: { color: '#fff', fontSize: 13, lineHeight: 18 },
});

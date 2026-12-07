import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/src/theme';
import { SliceIcon, type SliceName } from '@/src/ui/slice';

const NUMBERS: SliceName[] = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'];

export function PageTitle({ title, subtitle, trailing }: { title: string; subtitle?: string; trailing?: ReactNode }) {
  return (
    <View style={styles.titleBlock}>
      <View style={styles.titleRow}>
        <Text style={styles.h1}>{title}</Text>
        {trailing}
      </View>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function Kicker({ children, tone = 'green' }: { children: string; tone?: 'green' | 'red' }) {
  return <Text style={[styles.kicker, tone === 'red' && styles.kickerRed]}>{children}</Text>;
}

export function StatusChips({ items }: { items: string[] }) {
  return (
    <View style={styles.chips}>
      {items.map((item) => (
        <View key={item} style={styles.chip}>
          <Text style={styles.chipText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

export function FilterChips({
  items,
  selected,
  onSelect,
}: {
  items: { id: string; label: string }[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <View style={styles.chips}>
      {items.map((item) => {
        const on = item.id === selected;
        return (
          <Pressable key={item.id} accessibilityRole="button" onPress={() => onSelect(item.id)} style={[styles.filter, on && styles.filterOn]}>
            <Text style={[styles.filterText, on && styles.filterTextOn]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function IconCard({
  icon,
  title,
  subtitle,
  onPress,
  trailing,
}: {
  icon: SliceName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: ReactNode;
}) {
  const body = (
    <>
      <SliceIcon name={icon} size={42} />
      <View style={styles.grow}>
        <Text style={styles.cardTitle}>{title}</Text>
        {subtitle ? <Text style={styles.cardSub}>{subtitle}</Text> : null}
      </View>
      {trailing ?? <Ionicons name="chevron-forward" size={18} color="#c5d0ca" />}
    </>
  );
  if (!onPress) return <View style={styles.iconCard}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.iconCard}>
      {body}
    </Pressable>
  );
}

export function StepCard({
  index,
  icon,
  title,
  body,
  onPress,
}: {
  index: number;
  icon: SliceName;
  title: string;
  body: string;
  onPress?: () => void;
}) {
  const inner = (
    <>
      <View style={styles.stepIcon}>
        <SliceIcon name={icon} size={42} />
        {index >= 1 && index <= NUMBERS.length ? <SliceIcon name={NUMBERS[index - 1]} size={18} style={styles.stepBadge} /> : null}
      </View>
      <View style={styles.grow}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardSub}>{body}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#c5d0ca" />
    </>
  );
  if (!onPress) return <View style={styles.iconCard}>{inner}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.iconCard}>
      {inner}
    </Pressable>
  );
}

export function PropertyCard({ address, status, tone = 'neutral' }: { address: string; status?: string; tone?: 'neutral' | 'green' }) {
  return (
    <View style={styles.property}>
      <SliceIcon name="property" size={36} />
      <View style={styles.grow}>
        <Text style={styles.propertyKicker}>Current property</Text>
        <Text style={styles.propertyAddress}>{address}</Text>
      </View>
      {status ? (
        <View style={[styles.status, tone === 'green' && styles.statusGreen]}>
          <Text style={[styles.statusText, tone === 'green' && styles.statusTextGreen]}>{status}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function SoftNote({ icon = 'info', children }: { icon?: SliceName; children: string }) {
  return (
    <View style={styles.note}>
      <SliceIcon name={icon} size={18} />
      <Text style={styles.noteText}>{children}</Text>
    </View>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function MetaRow({ label, value, icon }: { label: string; value: string; icon?: SliceName }) {
  return (
    <View style={styles.meta}>
      <Text style={styles.metaLabel}>{label}</Text>
      <View style={styles.metaValue}>
        {icon ? <SliceIcon name={icon} size={16} /> : null}
        <Text style={styles.metaText}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  titleBlock: { gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  h1: { flexShrink: 1, color: '#17324a', fontSize: 32, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { color: '#607068', fontSize: 15, lineHeight: 21 },
  kicker: { color: colors.green, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  kickerRed: { color: '#e23b32' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { color: '#5d6b64', fontSize: 13, fontWeight: '600' },
  filter: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  filterOn: { backgroundColor: colors.green },
  filterText: { color: '#3d4c45', fontSize: 14, fontWeight: '700' },
  filterTextOn: { color: '#fff' },
  iconCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { color: '#17324a', fontSize: 16, fontWeight: '700' },
  cardSub: { color: '#7b8b84', fontSize: 13, lineHeight: 18 },
  stepIcon: { width: 46, height: 46 },
  stepBadge: { position: 'absolute', top: -2, right: -4 },
  property: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#e7f6ef',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  propertyKicker: { color: '#7b8b84', fontSize: 12 },
  propertyAddress: { color: '#17324a', fontSize: 15, fontWeight: '700' },
  status: { backgroundColor: '#eef1ef', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  statusGreen: { backgroundColor: '#dff6ea' },
  statusText: { color: '#75847a', fontSize: 12, fontWeight: '700' },
  statusTextGreen: { color: colors.greenDark },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#e7f6ef',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  noteText: { flex: 1, color: '#3f6b58', fontSize: 14, lineHeight: 20 },
  panel: { backgroundColor: '#fff', borderRadius: 22, padding: 16, gap: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8 },
  metaLabel: { color: '#17324a', fontSize: 15 },
  metaValue: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  metaText: { color: '#17324a', fontSize: 15, fontWeight: '700', textAlign: 'right' },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { addressLines } from '@/src/api/address-lines';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { PropertySwitchBar } from '@/src/ui/property-switch-bar';

export function FlowTitle({
  title,
  badge,
  tone = 'amber',
  compact = false,
}: {
  title: string;
  badge?: string;
  tone?: 'amber' | 'green' | 'red';
  compact?: boolean;
}) {
  return (
    <View style={styles.titleRow}>
      <Text style={[styles.h1, compact && styles.h1Compact]}>{title}</Text>
      {badge ? (
        <View style={[styles.pill, tone === 'green' && styles.pillGreen, tone === 'red' && styles.pillRed]}>
          <Text style={[styles.pillText, tone === 'green' && styles.pillTextGreen, tone === 'red' && styles.pillTextRed]}>{badge}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function PropertyChip({ address, locked = false }: { address?: string; locked?: boolean; switchable?: boolean }) {
  const { property } = useDemo();
  if (locked || address) {
    const lines = addressLines(address || property.title, address ? '' : property.place);
    return <PropertySwitchBar locked street={lines.street || 'No property selected'} locality={lines.locality} />;
  }
  return <PropertySwitchBar />;
}

export function SoftNote({
  children,
  icon,
  symbol,
}: {
  children: ReactNode;
  icon?: ImageSourcePropType;
  symbol?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.note}>
      {symbol ? (
        <Ionicons name={symbol} size={18} color={colors.greenDark} style={styles.noteGlyph} />
      ) : icon ? (
        <Image source={icon} style={styles.noteIcon} />
      ) : (
        <Ionicons name="information-circle" size={18} color={colors.greenDark} />
      )}
      <Text style={styles.noteText}>{children}</Text>
    </View>
  );
}

export function DangerNote({ children }: { children: string }) {
  return (
    <View style={styles.danger}>
      <Image source={require('../../assets/slice/danger.png')} style={styles.noteIcon} />
      <Text style={styles.dangerText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  h1: { color: colors.ink, fontSize: 28, fontWeight: '700', flex: 1 },
  h1Compact: { fontSize: 22, lineHeight: 28 },
  pill: { backgroundColor: '#fff4e5', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginTop: 6 },
  pillGreen: { backgroundColor: '#e5f6ee' },
  pillRed: { backgroundColor: '#fde8ea' },
  pillText: { color: '#c47b12', fontSize: 12, fontWeight: '700' },
  pillTextGreen: { color: colors.greenDark },
  pillTextRed: { color: colors.danger },
  property: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#e7f6ef',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#d5eee4',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  propertySwitch: { backgroundColor: '#fff', borderColor: colors.green, borderWidth: 1.5 },
  propertyIcon: { width: 28, height: 28 },
  grow: { flex: 1, gap: 2 },
  kicker: { color: colors.muted, fontSize: 12 },
  kickerSwitch: { color: colors.greenDark, fontWeight: '700' },
  address: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  change: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.greenDark, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7 },
  changeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  note: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    backgroundColor: '#e7f6ef',
    borderRadius: 16,
    padding: 14,
  },
  noteIcon: { width: 18, height: 18, marginTop: 1 },
  noteGlyph: { marginTop: 1 },
  noteText: { color: colors.greenDark, fontSize: 13, lineHeight: 18, flex: 1 },
  danger: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    backgroundColor: '#fde8ea',
    borderRadius: 16,
    padding: 14,
  },
  dangerText: { color: '#9b1c2c', fontSize: 13, lineHeight: 18, flex: 1, fontWeight: '600' },
});

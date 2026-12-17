import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { addressLines } from '@/src/api/address-lines';
import { useDemo } from '@/src/demo/store';
import { messagePath } from '@/src/flows/messages';
import { colors } from '@/src/theme';
import { SwitchArrows } from '@/src/ui/switch-arrows';

function joinPlace(address: string, place: string): string {
  const left = address.trim();
  const right = place.trim();
  if (!left) return right;
  if (!right || left.toLowerCase().includes(right.toLowerCase())) return left;
  return `${left}, ${right}`;
}

export function PropertySwitchBar({
  locked = false,
  street,
  locality,
  variant = 'card',
}: {
  locked?: boolean;
  street?: string;
  locality?: string;
  variant?: 'card' | 'line';
}) {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const { tenancies, selectedTenancyId, selectTenancy } = useDemo();
  const [open, setOpen] = useState(false);
  const sheetY = useRef(new Animated.Value(height)).current;
  const motion = useRef<Animated.CompositeAnimation | null>(null);
  const closing = useRef(false);
  const current = tenancies.filter((item) => item.current);
  const shown = current.find((item) => item.id === selectedTenancyId) ?? current[0] ?? null;
  const lines = street ? { street, locality: locality ?? '' } : shown ? addressLines(shown.address, shown.place) : null;

  useEffect(() => {
    if (locked || street || !shown || shown.id === selectedTenancyId) return;
    selectTenancy(shown.id);
  }, [locked, street, shown, selectedTenancyId, selectTenancy]);

  useEffect(() => {
    if (!open) return;
    const rise = Animated.timing(sheetY, {
      toValue: 0,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    motion.current = rise;
    rise.start();
    return () => rise.stop();
  }, [open, sheetY]);

  function openSheet() {
    motion.current?.stop();
    closing.current = false;
    sheetY.setValue(height);
    setOpen(true);
  }

  function closeSheet(after?: () => void) {
    if (closing.current) return;
    closing.current = true;
    motion.current?.stop();
    const fall = Animated.timing(sheetY, {
      toValue: height,
      duration: 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    motion.current = fall;
    fall.start(({ finished }) => {
      closing.current = false;
      if (!finished) return;
      setOpen(false);
      after?.();
    });
  }

  const fullLine = street ? joinPlace(street, locality ?? '') : shown ? joinPlace(shown.address, shown.place) : '';
  const sheet = (
    <Modal visible={open} transparent animationType="none" onRequestClose={() => closeSheet()}>
      <View style={styles.frame}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={styles.backdrop} onPress={() => closeSheet()} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY: sheetY }] }]}>
          <View style={styles.handle} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Switch property</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => closeSheet()}>
              <Ionicons name="close" size={22} color={colors.ink} />
            </Pressable>
          </View>
          <Text style={styles.group}>Tenant · {current.length}</Text>
          <ScrollView style={styles.list} bounces={false}>
            {current.map((item) => {
              const row = addressLines(item.address, item.place);
              const selected = item.id === shown?.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    const next = item.id !== shown?.id ? item.id : null;
                    closeSheet(() => {
                      if (next) selectTenancy(next);
                    });
                  }}
                  style={[styles.place, selected && styles.placeOn]}
                >
                  <View style={styles.placeIcon}>
                    <Ionicons name="home-outline" size={18} color="#116750" />
                  </View>
                  <View style={styles.where}>
                    <Text style={[styles.placeStreet, selected && styles.placeOnText]} numberOfLines={1}>
                      {row.street}
                    </Text>
                    {row.locality ? <Text style={styles.locality}>{row.locality}</Text> : null}
                  </View>
                  {selected ? <Text style={styles.check}>✓</Text> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={() => closeSheet(() => router.push('/flow/properties'))} style={styles.sheetLink}>
            <Text style={styles.sheetLinkText}>View all properties</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => closeSheet(() => router.push(messagePath('Property access')))} style={styles.sheetLink}>
            <Text style={styles.sheetLinkText}>Can&apos;t find your property?</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );

  if (variant === 'line') {
    if (!fullLine) return null;
    const canSwitch = !locked && current.length > 1;
    const row = (
      <>
        <Ionicons name="home-outline" size={17} color="#158866" style={styles.lineIcon} />
        <Text style={styles.lineText}>{fullLine}</Text>
        {canSwitch ? <SwitchArrows size={20} color="#008566" /> : null}
      </>
    );
    if (!canSwitch) return <View style={styles.line}>{row}</View>;
    return (
      <>
        <Pressable accessibilityRole="button" accessibilityLabel={`Switch property, ${fullLine}`} onPress={openSheet} style={styles.line}>
          {row}
        </Pressable>
        {sheet}
      </>
    );
  }

  if (!lines?.street) return null;

  const bar = (
    <>
      <View style={styles.icon}>
        <Ionicons name="home-outline" size={18} color="#116750" />
      </View>
      <View style={styles.where}>
        <Text style={styles.street} numberOfLines={1}>
          {lines.street}
        </Text>
        {lines.locality ? (
          <Text style={styles.locality} numberOfLines={1}>
            {lines.locality}
          </Text>
        ) : null}
      </View>
      <Text style={styles.tag}>Tenant</Text>
      <SwitchArrows size={20} color="#008566" />
    </>
  );

  if (locked) return <View style={styles.bar}>{bar}</View>;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Switch property, Tenant, ${lines.street}${lines.locality ? `, ${lines.locality}` : ''}`}
        onPress={openSheet}
        style={styles.bar}
      >
        {bar}
      </Pressable>
      {sheet}
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginVertical: 4 },
  lineIcon: { marginTop: 1 },
  lineText: { flex: 1, color: colors.ink, fontSize: 13, lineHeight: 18 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d6eae3',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#edf7f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  where: { flex: 1, minWidth: 0 },
  street: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  locality: { color: '#627774', fontSize: 12, marginTop: 1 },
  tag: {
    color: '#09654f',
    backgroundColor: '#dcf5ec',
    overflow: 'hidden',
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: '700',
  },
  frame: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#092f4166' },
  sheet: {
    maxHeight: '88%',
    backgroundColor: '#f4fbf8',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 3, backgroundColor: '#d6e3df', marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  group: { color: '#61817c', fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  list: { flexGrow: 0 },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    marginBottom: 3,
  },
  placeOn: { backgroundColor: '#edf9f4', borderColor: '#91d8bf' },
  placeStreet: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  placeOnText: { color: '#066f56' },
  placeIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#edf7f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: { color: '#066f56', fontSize: 16, fontWeight: '700' },
  sheetLink: { alignItems: 'center', paddingVertical: 8, marginTop: 6 },
  sheetLinkText: { color: '#08795e', fontSize: 14, fontWeight: '700' },
});

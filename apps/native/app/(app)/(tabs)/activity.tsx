import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { inspectionPath, type LiveMaintenance } from '@/src/api/load-account';
import { formatDisplayDate } from '@/src/api/dates';
import { STATUS_LABEL } from '@/src/demo/applications';
import type { ActivityFilter } from '@/src/demo/model';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { PropertyChip } from '@/src/ui/flow-frame';
import { Screen, TabHeader } from '@/src/ui/ui';

const FILTERS: { id: ActivityFilter; label: string }[] = [
  { id: 'All', label: 'All' },
  { id: 'Active', label: 'Active' },
  { id: 'Upcoming', label: 'Upcoming' },
  { id: 'Completed', label: 'Completed' },
];
const CLOSED_INSPECTION = new Set(['COMPLETED', 'PUBLISHED', 'CANCELLED']);

type CaseStatus = 'Action required' | 'In progress' | 'Completed';

type ActivityCase = {
  key: string;
  category: string;
  title: string;
  subtitle: string;
  status: CaseStatus;
  icon: keyof typeof Ionicons.glyphMap;
  href: Href;
  upcoming?: boolean;
};

const CATEGORY_ORDER = ['Maintenance', 'Inspections', 'Lease renewal', 'Rent review', 'Key collection', 'General enquiries'];

type TagLabel = 'Action required' | 'In progress' | 'Scheduled' | 'Completed';

function tagLabel(item: ActivityCase): TagLabel {
  if (item.status === 'Completed') return 'Completed';
  if (item.upcoming) return 'Scheduled';
  return item.status;
}

const TAG_COLOR: Record<TagLabel, { backgroundColor: string; color: string }> = {
  'Action required': { backgroundColor: '#fff3d9', color: '#936412' },
  'In progress': { backgroundColor: '#e8f3ff', color: '#235e94' },
  Scheduled: { backgroundColor: '#eeeaff', color: '#5b519e' },
  Completed: { backgroundColor: '#e7f6ee', color: '#077758' },
};

function bucket(item: ActivityCase): Exclude<ActivityFilter, 'All'> {
  if (item.status === 'Completed') return 'Completed';
  if (item.upcoming) return 'Upcoming';
  return 'Active';
}

function selectedFilter(value: string): ActivityFilter {
  if (value === 'Active' || value === 'Upcoming' || value === 'Completed' || value === 'All') return value;
  if (value === 'Open' || value === 'Action required' || value === 'In progress') return 'Active';
  return 'Active';
}

function statusLabel(status: string): string {
  const words = status.replaceAll('_', ' ').toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

function repairAttention(item: LiveMaintenance): number {
  const ackOpen = item.responsibilityAckRequired && item.responsibilityAckStatus !== 'agreed' && item.responsibilityAckStatus !== 'disagreed';
  return (item.scheduleApprovalPending ? 1 : 0) + (item.completionApprovalPending ? 1 : 0) + (ackOpen ? 1 : 0) + item.questions.filter((question) => !question.answer).length;
}

function repairStatus(item: LiveMaintenance): CaseStatus {
  if (repairAttention(item) > 0) return 'Action required';
  if (item.status.toUpperCase() === 'COMPLETED' || item.status.toUpperCase() === 'CANCELLED') return 'Completed';
  return 'In progress';
}

function repairSubtitle(item: LiveMaintenance): string {
  if (item.scheduleApprovalPending) return 'Respond to the proposed time';
  if (item.completionApprovalPending) return 'Confirm the finished work';
  if (item.responsibilityAckRequired && item.responsibilityAckStatus !== 'agreed' && item.responsibilityAckStatus !== 'disagreed') return 'Confirm responsibility';
  const unanswered = item.questions.find((question) => !question.answer);
  if (unanswered) return unanswered.question;
  return [statusLabel(item.status), item.createdAt ? formatDisplayDate(item.createdAt) : ''].filter(Boolean).join(' · ');
}

function inspectionStatus(item: { status: string; actionRequired?: boolean }, needsAttendance: boolean): CaseStatus {
  if (needsAttendance || item.actionRequired) return 'Action required';
  if (CLOSED_INSPECTION.has(item.status.toUpperCase())) return 'Completed';
  return 'In progress';
}

export default function ActivityScreen() {
  const router = useRouter();
  const demo = useDemo();
  const params = useLocalSearchParams<{ category?: string }>();
  const filter = selectedFilter(demo.activityFilter);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[] | null>(params.category ? [String(params.category)] : null);
  const cases: ActivityCase[] = [];

  for (const item of demo.maintenance) {
    cases.push({
      key: `maintenance-${item.id}`,
      category: 'Maintenance',
      title: item.title,
      subtitle: repairSubtitle(item),
      status: repairStatus(item),
      icon: 'construct-outline',
      href: `/flow/maintenance?job=${item.id}`,
    });
  }

  const inspections = demo.inspections.filter((item) => item.status.toUpperCase() !== 'DRAFT');
  const selfId = demo.routineAction?.flow === 'self' ? demo.routineAction.id : null;
  for (const item of inspections) {
    const needsAttendance = item.type === 'ROUTINE' && !item.tenantAttendance && !demo.inspectionConfirmed && !CLOSED_INSPECTION.has(item.status.toUpperCase());
    cases.push({
      key: `inspection-${item.id}`,
      category: 'Inspections',
      title: item.title,
      subtitle: needsAttendance ? 'Confirm attendance' : [statusLabel(item.status), item.when].filter(Boolean).join(' · '),
      status: inspectionStatus(item, needsAttendance),
      icon: 'clipboard-outline',
      href: inspectionPath(item.type, item.id, selfId) as Href,
      upcoming: !needsAttendance && !item.actionRequired && /schedul/i.test(item.status),
    });
  }
  if (demo.routineAction && !inspections.some((item) => item.id === demo.routineAction?.id)) {
    const extra = demo.routineAction;
    const closed = CLOSED_INSPECTION.has(extra.status.toUpperCase());
    cases.push({
      key: `inspection-${extra.id}`,
      category: 'Inspections',
      title: extra.flow === 'self' ? 'Self inspection' : 'Routine inspection',
      subtitle: extra.actionRequired ? 'Confirm attendance' : statusLabel(extra.status),
      status: extra.actionRequired ? 'Action required' : closed ? 'Completed' : 'In progress',
      icon: 'clipboard-outline',
      href: inspectionPath('ROUTINE', extra.id, extra.flow === 'self' ? extra.id : null) as Href,
    });
  }

  for (const item of demo.applications.filter((entry) => entry.isRenewal)) {
    const open = item.status !== 'approved' && item.status !== 'declined';
    cases.push({
      key: `renewal-${item.id}`,
      category: 'Lease renewal',
      title: item.reference || 'Lease renewal',
      subtitle: open ? 'Review renewal offer' : STATUS_LABEL[item.status],
      status: open ? 'Action required' : 'Completed',
      icon: 'checkmark-circle-outline',
      href: `/applications/${item.id}`,
    });
  }

  const review = demo.rentReview;
  if (review) {
    const pending = review.status === 'pending';
    const moving = review.status === 'countered' || review.status === 'vacating';
    cases.push({
      key: `rent-review-${review.id}`,
      category: 'Rent review',
      title: 'Rent review',
      subtitle: pending ? 'Review the notice' : review.status === 'accepted' ? 'Accepted' : review.status === 'vacating' ? 'Moving out' : 'Counter offer sent',
      status: pending ? 'Action required' : moving ? 'In progress' : 'Completed',
      icon: 'home-outline',
      href: `/rent-review/${review.id}`,
    });
  }

  const leasingKeys = demo.onboardingPropertyId === demo.propertyUuid && demo.onboardingActive && demo.onboardingStepIds.includes('key_pickup');
  if (leasingKeys) {
    const done = demo.onboarding.key_pickup === 'completed';
    cases.push({
      key: 'keys-pickup',
      category: 'Key collection',
      title: 'Key collection',
      subtitle: done ? 'Collected' : 'Confirm key collected',
      status: done ? 'Completed' : 'In progress',
      icon: 'key-outline',
      href: '/onboarding/key_pickup',
    });
  }
  const vacatingKeys = demo.vacating?.status === 'open';
  if (vacatingKeys && demo.vacating) {
    const done = Boolean(demo.vacating.keysReturned || demo.keyReturnSubmitted);
    cases.push({
      key: `keys-return-${demo.vacating.id}`,
      category: 'Key collection',
      title: 'Key return',
      subtitle: done ? 'Returned' : 'Confirm key return',
      status: done ? 'Completed' : 'In progress',
      icon: 'key-outline',
      href: '/flow/keys',
    });
  }
  if (!leasingKeys && !vacatingKeys && demo.keyCollection) {
    const done = /complete/i.test(demo.keyCollection.status);
    cases.push({
      key: 'keys-collection',
      category: 'Key collection',
      title: 'Key collection',
      subtitle: done ? 'Collected' : 'Confirm key collected',
      status: done ? 'Completed' : 'In progress',
      icon: 'key-outline',
      href: '/flow/keys',
    });
  }

  for (const item of demo.threads.filter((thread) => thread.category === 'General')) {
    const open = item.status !== 'Completed';
    cases.push({
      key: `enquiry-${item.id}`,
      category: 'General enquiries',
      title: item.subject,
      subtitle: item.unread ? 'Unread' : open ? 'Open' : 'Closed',
      status: item.unread ? 'Action required' : open ? 'In progress' : 'Completed',
      icon: 'chatbubble-ellipses-outline',
      href: item.route as Href,
    });
  }

  const categories = CATEGORY_ORDER.filter((name) => cases.some((item) => item.category === name));
  const chosen = (picked ?? categories).filter((name) => categories.includes(name));
  const filtered = chosen.length === categories.length;
  const visible = cases
    .filter((item) => chosen.includes(item.category))
    .filter((item) => filter === 'All' || bucket(item) === filter)
    .filter((item) => {
      const needle = query.trim().toLowerCase();
      return !needle || `${item.title} ${item.subtitle} ${item.category}`.toLowerCase().includes(needle);
    })
    .sort((left, right) => toneRank(left.status) - toneRank(right.status));

  function toggleCategory(name: string) {
    const current = picked ?? categories;
    setPicked(current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);
  }

  return (
    <Screen tab>
      <TabHeader kicker="" title="Activity" />
      <PropertyChip switchable />
      <View style={styles.search}>
        <Ionicons name="search" size={16} color="#56766f" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search activity"
          placeholderTextColor="#56766f"
          style={styles.searchInput}
        />
      </View>
      <View style={styles.pills}>
        <View style={styles.pillGroup}>
          {FILTERS.map((item, index) => (
            <View key={item.id} style={styles.pillSlot}>
              {index === 1 ? <View style={styles.divider} /> : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => demo.setActivityFilter(item.id)}
                style={[styles.pill, filter === item.id && styles.pillOn]}
              >
                <Text style={[styles.pillText, filter === item.id && styles.pillTextOn]}>{item.label}</Text>
              </Pressable>
            </View>
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Filter categories" onPress={() => setMenuOpen(true)} style={styles.filterBtn}>
          <Ionicons name={filtered ? 'options-outline' : 'options'} size={18} color={filtered ? colors.ink : colors.greenDark} />
        </Pressable>
      </View>
      {visible.length === 0 ? (
        <Text style={styles.empty}>{chosen.length === 0 ? 'Choose a category in the filter.' : `Nothing in ${filter.toLowerCase()} for this tenancy.`}</Text>
      ) : (
        <View style={styles.group}>
          {visible.map((item, index) => {
            const label = tagLabel(item);
            const tag = TAG_COLOR[label];
            return (
              <Pressable key={item.key} accessibilityRole="button" onPress={() => router.push(item.href)} style={[styles.row, index > 0 && styles.rule]}>
                <View style={styles.icon}>
                  <Ionicons name={item.icon} size={18} color="#077758" />
                </View>
                <View style={styles.grow}>
                  <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
                  <Text numberOfLines={2} style={styles.muted}>{item.subtitle}</Text>
                  <View style={[styles.tag, { backgroundColor: tag.backgroundColor }]}>
                    <Text style={[styles.tagText, { color: tag.color }]}>{label}</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#849b99" />
              </Pressable>
            );
          })}
        </View>
      )}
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

function toneRank(status: CaseStatus): number {
  if (status === 'Action required') return 0;
  if (status === 'In progress') return 1;
  return 2;
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pillGroup: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  pillSlot: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  divider: { width: 0, height: 0 },
  pill: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, borderRadius: 19 },
  pillOn: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { color: '#78857b', fontSize: 12, fontWeight: '600' },
  pillTextOn: { color: '#fff' },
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
  group: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#dfebe7', borderRadius: 20, paddingHorizontal: 17 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 14 },
  rule: { borderTopWidth: 1, borderTopColor: '#e6eeeb' },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#e7f6ef',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1, minWidth: 0 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  muted: { color: '#607673', fontSize: 13, marginTop: 3 },
  tag: { alignSelf: 'flex-start', marginTop: 6, borderRadius: 10, paddingHorizontal: 8, height: 22, justifyContent: 'center' },
  tagText: { fontSize: 11, fontWeight: '600', lineHeight: 22 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#deebe6', borderRadius: 14, paddingHorizontal: 12 },
  searchInput: { flex: 1, height: 44, color: colors.ink, fontSize: 14 },
  empty: { color: '#8b9b90', textAlign: 'center', padding: 24 },
  backdrop: { flex: 1, backgroundColor: 'rgba(6, 64, 99, 0.35)', justifyContent: 'flex-start', paddingTop: 120, paddingHorizontal: 20 },
  sheet: { backgroundColor: '#fff', borderRadius: 18, padding: 16, gap: 4 },
  sheetTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  checkLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
});

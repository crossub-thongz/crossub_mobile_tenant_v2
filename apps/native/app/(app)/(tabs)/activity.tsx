import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { STATUS_LABEL } from '@/src/demo/applications';
import type { ActivityFilter } from '@/src/demo/model';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { PropertyChip } from '@/src/ui/flow-frame';
import { Card, Screen, TabHeader, Tag } from '@/src/ui/ui';

const FILTERS: { id: ActivityFilter; label: string }[] = [
  { id: 'All', label: 'All' },
  { id: 'Upcoming', label: 'Upcoming' },
  { id: 'Completed', label: 'Completed' },
];
const CLOSED_INSPECTION = new Set(['COMPLETED', 'PUBLISHED', 'CANCELLED']);
const CLOSED_REPAIR = new Set(['COMPLETED', 'CANCELLED']);

type ModuleStatus = 'Action Required' | 'In Progress' | 'Completed';

type ActivityModule = {
  key: string;
  title: string;
  subtitle: string;
  tasks: number;
  status: ModuleStatus;
  icon: keyof typeof Ionicons.glyphMap;
  href: Href;
};

function tone(status: ModuleStatus): 'red' | 'amber' | 'green' {
  if (status === 'Action Required') return 'red';
  if (status === 'In Progress') return 'amber';
  return 'green';
}

function bucket(status: ModuleStatus): Exclude<ActivityFilter, 'All'> {
  return status === 'Completed' ? 'Completed' : 'Upcoming';
}

function selectedFilter(value: string): ActivityFilter {
  if (value === 'Upcoming' || value === 'Completed' || value === 'All') return value;
  if (value === 'Action Required' || value === 'In Progress') return 'Upcoming';
  return 'All';
}

function taskCount(filter: ActivityFilter, upcoming: number, completed: number): number {
  if (filter === 'Upcoming') return upcoming;
  if (filter === 'Completed') return completed;
  return upcoming + completed;
}

function statusLabel(status: string): string {
  return status
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

export default function ActivityScreen() {
  const router = useRouter();
  const demo = useDemo();
  const filter = selectedFilter(demo.activityFilter);
  const modules: ActivityModule[] = [];

  const repairs = demo.maintenance;
  if (repairs.length > 0) {
    const action = repairs.find((item) => item.scheduleApprovalPending || item.completionApprovalPending || item.responsibilityAckRequired);
    const open = repairs.filter((item) => !CLOSED_REPAIR.has(item.status));
    const status: ModuleStatus = action ? 'Action Required' : open.length > 0 ? 'In Progress' : 'Completed';
    const subtitle = action
      ? action.scheduleApprovalPending
        ? 'Respond to the proposed time'
        : action.completionApprovalPending
          ? 'Confirm the finished work'
          : 'Confirm responsibility'
      : open.length === 1
        ? statusLabel(open[0].status)
        : open.length > 1
          ? `${open.length} open`
          : 'Closed';
    modules.push({
      key: 'maintenance',
      title: 'Maintenance Requests',
      subtitle,
      tasks: taskCount(filter, open.length, repairs.length - open.length),
      status,
      icon: 'construct-outline',
      href: open.length === 1 ? `/flow/maintenance?job=${open[0].id}` : '/flow/maintenance',
    });
  }

  const inspections = demo.inspections.filter((item) => item.status.toUpperCase() !== 'DRAFT');
  const extraRoutine = demo.routineAction && !inspections.some((item) => item.id === demo.routineAction?.id) ? demo.routineAction : null;
  if (inspections.length > 0 || extraRoutine) {
    const openItems = inspections.filter((item) => !CLOSED_INSPECTION.has(item.status.toUpperCase()));
    const extraOpen = extraRoutine && !CLOSED_INSPECTION.has(extraRoutine.status.toUpperCase());
    const routine = openItems.find((item) => item.type === 'ROUTINE') ?? extraRoutine;
    const needsAttendance = Boolean(
      routine &&
        'tenantAttendance' in routine &&
        !routine.tenantAttendance &&
        !demo.inspectionConfirmed &&
        !CLOSED_INSPECTION.has(routine.status.toUpperCase()),
    );
    const openCount = openItems.length + (extraOpen ? 1 : 0);
    const total = inspections.length + (extraRoutine ? 1 : 0);
    const status: ModuleStatus = needsAttendance || (routine && 'actionRequired' in routine && routine.actionRequired) ? 'Action Required' : openCount > 0 ? 'In Progress' : 'Completed';
    modules.push({
      key: 'inspection',
      title: 'Inspections',
      subtitle: needsAttendance ? 'Confirm attendance' : openCount === 1 ? statusLabel(openItems[0]?.status || extraRoutine?.status || '') : openCount > 1 ? `${openCount} open` : 'Closed',
      tasks: taskCount(filter, openCount, total - openCount),
      status: needsAttendance ? 'In Progress' : status,
      icon: 'clipboard-outline',
      href: '/flow/inspections',
    });
  }

  const renewals = demo.applications.filter((item) => item.isRenewal);
  if (renewals.length > 0) {
    const pending = renewals.find((item) => item.status !== 'approved' && item.status !== 'declined');
    const renewalOpen = renewals.filter((item) => item.status !== 'approved' && item.status !== 'declined').length;
    modules.push({
      key: 'renewal',
      title: 'Lease Renewal',
      subtitle: pending ? 'Review renewal offer' : STATUS_LABEL[renewals[0].status],
      tasks: taskCount(filter, renewalOpen, renewals.length - renewalOpen),
      status: pending ? 'Action Required' : 'Completed',
      icon: 'checkmark-circle-outline',
      href: '/flow/renewal',
    });
  }

  const review = demo.rentReview;
  if (review) {
    const pending = review.status === 'pending';
    const moving = review.status === 'countered' || review.status === 'vacating';
    modules.push({
      key: 'rent-review',
      title: 'Rent Review',
      subtitle: pending ? 'Review the notice' : review.status === 'accepted' ? 'Accepted' : review.status === 'vacating' ? 'Moving out' : 'Counter offer sent',
      tasks: taskCount(filter, review.status === 'accepted' ? 0 : 1, review.status === 'accepted' ? 1 : 0),
      status: pending ? 'Action Required' : moving ? 'In Progress' : 'Completed',
      icon: 'home-outline',
      href: `/rent-review/${review.id}`,
    });
  }

  const leasingKeys = demo.onboardingPropertyId === demo.propertyUuid && demo.onboardingActive && demo.onboardingStepIds.includes('key_pickup');
  const vacatingKeys = demo.vacating?.status === 'open';
  const keyOpen = (leasingKeys && demo.onboarding.key_pickup !== 'completed') || (vacatingKeys && !demo.keyReturnSubmitted && !demo.vacating?.keysReturned);
  if (leasingKeys || vacatingKeys || demo.keyCollection) {
    const keyUpcoming = (leasingKeys && demo.onboarding.key_pickup !== 'completed' ? 1 : 0) + (vacatingKeys && !demo.keyReturnSubmitted && !demo.vacating?.keysReturned ? 1 : 0) + (!leasingKeys && !vacatingKeys && demo.keyCollection && demo.keyCollection.status !== 'completed' ? 1 : 0);
    const keyCompleted = (leasingKeys && demo.onboarding.key_pickup === 'completed' ? 1 : 0) + (vacatingKeys && (demo.keyReturnSubmitted || Boolean(demo.vacating?.keysReturned)) ? 1 : 0) + (!leasingKeys && !vacatingKeys && demo.keyCollection?.status === 'completed' ? 1 : 0);
    modules.push({
      key: 'keys',
      title: 'Key Collection',
      subtitle: keyOpen ? 'Confirm key collected or return' : 'Closed',
      tasks: taskCount(filter, keyUpcoming, keyCompleted),
      status: keyOpen ? 'In Progress' : 'Completed',
      icon: 'key-outline',
      href: '/flow/keys',
    });
  }

  const enquiries = demo.threads.filter((item) => item.category === 'General');
  if (enquiries.length > 0) {
    const unread = enquiries.find((item) => item.unread);
    const open = enquiries.find((item) => item.status !== 'Completed');
    const enquiryOpen = enquiries.filter((item) => item.status !== 'Completed').length;
    modules.push({
      key: 'enquiries',
      title: 'General Enquiries',
      subtitle: unread ? 'Unread' : open ? 'Open' : 'Closed',
      tasks: taskCount(filter, enquiryOpen, enquiries.length - enquiryOpen),
      status: unread ? 'Action Required' : open ? 'In Progress' : 'Completed',
      icon: 'chatbubble-ellipses-outline',
      href: (open ?? enquiries[0]).route,
    });
  }

  const visible = modules
    .filter((item) => filter === 'All' || bucket(item.status) === filter)
    .sort((left, right) => Number(bucket(left.status) === 'Completed') - Number(bucket(right.status) === 'Completed'));

  return (
    <Screen tab>
      <TabHeader kicker="" title="Activity" />
      <PropertyChip switchable />
      <View style={styles.pills}>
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
      {visible.length === 0 ? <Text style={styles.empty}>Nothing in {filter.toLowerCase()} for this tenancy.</Text> : null}
      {visible.map((item) => (
        <Card key={item.key} onPress={() => router.push(item.href)}>
          <View style={styles.row}>
            <View style={styles.icon}>
              <Ionicons name={item.icon} size={18} color={colors.greenDark} />
            </View>
            <View style={styles.grow}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.muted}>{item.subtitle}</Text>
            </View>
            <View style={styles.meta}>
              <View accessibilityLabel={`${item.tasks} ${item.tasks === 1 ? 'task' : 'tasks'}`} style={styles.bubble}>
                <Text style={styles.bubbleText}>{item.tasks}</Text>
              </View>
              <Tag label={item.status} tone={tone(item.status)} />
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  pillSlot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  divider: { width: 1, height: 18, backgroundColor: colors.line },
  pill: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, borderRadius: 30, paddingHorizontal: 12, paddingVertical: 8 },
  pillOn: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { color: '#78857b', fontSize: 12, fontWeight: '600' },
  pillTextOn: { color: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e7f6ef',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1, minWidth: 0 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 12, marginTop: 2 },
  meta: { alignItems: 'flex-end', gap: 6, flexShrink: 0 },
  bubble: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  empty: { color: '#8b9b90', textAlign: 'center', padding: 24 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { apiJson } from '@/src/api/http';
import { formatDisplayDate, routineSelfOpen } from '@/src/api/dates';
import { inspectionPath } from '@/src/api/load-account';
import { useAuth } from '@/src/auth/auth-context';
import { money } from '@/src/demo/model';
import { colors } from '@/src/theme';
import { PropertySwitchBar } from '@/src/ui/property-switch-bar';
import { useDemo } from '@/src/demo/store';
import { useRentArrears } from '@/src/flows/arrears-banner';
import { BackButton, Button, Screen } from '@/src/ui/ui';

type IonName = keyof typeof Ionicons.glyphMap;

function rowIcon(title: string, id: string): IonName {
  const value = title.toLowerCase();
  if (id === 'arrears') return 'card-outline';
  if (value.includes('inspection')) return 'home-outline';
  if (value.includes('key')) return 'key-outline';
  if (value.includes('review')) return 'home-outline';
  if (value.includes('lease') || value.includes('vacat')) return 'exit-outline';
  return 'construct-outline';
}

function actionLabel(detail: string, id: string): string {
  const value = detail.toLowerCase();
  if (value.includes('photo')) return 'Upload photo →';
  if (value.includes('complete')) return 'Confirm the work →';
  if (value.includes('time')) return 'Respond to the time →';
  if (value.includes('responsib')) return 'Confirm responsibility →';
  if (value.includes('self-inspection') || value.includes('begin')) return 'Begin inspection →';
  if (id === 'onboarding' || value.includes('key') || value.includes('checklist')) return 'Open checklist →';
  if (value.includes('proposed') || value.includes('review')) return 'Review notice →';
  if (id === 'arrears') return 'View amount →';
  if (value.includes('vacat')) return 'View notice →';
  return 'Open →';
}

function statusText(status: string): string {
  const words = status.replaceAll('_', ' ').toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

export default function PortalHomeScreen({ tab = false }: { tab?: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const demo = useDemo();
  const [accountName, setAccountName] = useState('');
  useEffect(() => {
    let cancelled = false;
    void apiJson<{ user?: { firstName?: string | null; lastName?: string | null } }>('/api/auth/me')
      .then((body) => {
        const next = [body.user?.firstName, body.user?.lastName].map((part) => part?.trim()).filter(Boolean).join(' ');
        if (!cancelled && next) setAccountName(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user?.email]);
  const arrears = useRentArrears();
  const unreadNotices = demo.notices.some((item) => !item.read);
  const openRepairs = demo.maintenance.filter((item) => item.status !== 'COMPLETED' && item.status !== 'CANCELLED');
  const needsCompletion = openRepairs.find((item) => item.completionApprovalPending);
  const onboardingOpen =
    demo.onboardingActive &&
    (['deposit', 'bond', 'lease_signing', 'key_pickup'] as const).some((id) => demo.onboarding[id] !== 'completed');
  const pendingReview = demo.rentReview && demo.rentReviewStatus === 'pending' ? demo.rentReview : null;
  const accountsRent = demo.scenario.ledger;
  const showsLedger = demo.accountingKnown && accountsRent && demo.ledgerConnected && demo.current;
  const attention: { id: string; icon: IonName; title: string; subtitle: string; href: Href }[] = [];
  if (demo.routineAction) {
    const routine = demo.routineAction;
    attention.push({
      id: 'routine',
      icon: 'clipboard-outline',
      title: 'Routine inspection',
      subtitle: routineSelfOpen(routine.status, routine.flow) ? 'Begin your self-inspection' : formatDisplayDate(routine.scheduledAt) || 'Open the visit',
      href: routineSelfOpen(routine.status, routine.flow) ? `/flow/self-inspection?record=${routine.id}` : `/flow/inspection?record=${routine.id}`,
    });
  }
  if (onboardingOpen) {
    attention.push({
      id: 'onboarding',
      icon: 'key-outline',
      title: 'Move-in checklist',
      subtitle: 'Deposit, bond, lease, and keys',
      href: '/onboarding',
    });
  }
  if (pendingReview) {
    attention.push({
      id: 'review',
      icon: 'trending-up-outline',
      title: 'Rent review',
      subtitle: `Proposed ${money(pendingReview.proposedRent)} / week`,
      href: `/rent-review/${pendingReview.id}`,
    });
  }
  if (demo.terminationStarted && demo.vacating) {
    attention.push({
      id: 'vacating',
      icon: 'exit-outline',
      title: 'End of lease',
      subtitle: `Vacate ${demo.vacating.vacateDate || 'the date on the notice'}`,
      href: '/termination',
    });
  }
  if (needsCompletion) {
    attention.push({
      id: 'repair-done',
      icon: 'construct-outline',
      title: 'Repair finished',
      subtitle: 'Confirm the work is complete',
      href: `/flow/maintenance?job=${needsCompletion.id}`,
    });
  }

  const closedInspection = (status: string) => ['completed', 'cancelled', 'COMPLETED', 'CANCELLED', 'PUBLISHED'].includes(status);
  const requiredIds = new Set<string>(attention.map((item) => item.id));
  if (demo.routineAction) requiredIds.add(demo.routineAction.id);
  if (needsCompletion) requiredIds.add(needsCompletion.id);
  const required = [
    ...(showsLedger && arrears
      ? [{ id: 'arrears', title: 'Rent past the paid-to date', detail: `Due on ${arrears.paidToLabel} · ${money(arrears.outstanding)}`, href: '/payments' as Href }]
      : []),
    ...attention.map((item) => ({ id: item.id, title: item.title, detail: item.subtitle, href: item.href })),
  ];
  const upcoming = demo.inspections
    .filter((item) => !closedInspection(item.status) && /schedul/i.test(item.status) && !requiredIds.has(item.id))
    .slice(0, 2)
    .map((item) => ({
      id: item.id,
      title: item.title,
      detail: item.when || statusText(item.status),
      href: inspectionPath(item.type, item.id, null) as Href,
    }));
  const upcomingIds = new Set(upcoming.map((item) => item.id));
  const inProgress = [
    ...openRepairs
      .filter((item) => item.id !== needsCompletion?.id)
      .map((item) => ({
        id: item.id,
        title: item.title,
        detail: item.urgent ? `Urgent · ${item.status}` : item.status,
        href: `/flow/maintenance?job=${item.id}` as Href,
      })),
    ...demo.inspections
      .filter((item) => !closedInspection(item.status) && !requiredIds.has(item.id) && !upcomingIds.has(item.id))
      .map((item) => ({
        id: item.id,
        title: item.title,
        detail: item.when || statusText(item.status),
        href: inspectionPath(item.type, item.id, null) as Href,
      })),
  ].slice(0, 3);
  const recent = [
    ...demo.maintenance
      .filter((item) => item.status === 'COMPLETED' || item.status === 'CANCELLED')
      .map((item) => ({ id: item.id, title: item.title, detail: item.status, href: `/flow/maintenance?job=${item.id}` as Href })),
    ...demo.inspections
      .filter((item) => closedInspection(item.status))
      .map((item) => ({ id: item.id, title: item.title, detail: statusText(item.status), href: inspectionPath(item.type, item.id, null) as Href })),
  ].slice(0, 2);
  const caughtUp = demo.accountStatus !== 'loading' && required.length === 0 && upcoming.length === 0 && inProgress.length === 0;
  const actions: { icon: IonName; title: string; href: Href }[] = [
    { icon: 'construct-outline', title: 'Report issue', href: '/flow/report' },
    { icon: 'chatbubbles-outline', title: 'Message', href: '/flow/new-message' },
    { icon: 'calendar-outline', title: 'Inspections', href: '/(app)/(tabs)/activity?category=Inspections' },
    { icon: 'folder-outline', title: 'Documents', href: '/flow/documents' },
  ];
  const name = demo.tenantName || accountName || [user?.firstName, user?.lastName].map((part) => part?.trim()).filter(Boolean).join(' ');

  return (
    <Screen tab={tab} background={colors.bg}>
      {tab ? null : <BackButton fallback="/" />}
      <View style={styles.helloRow}>
        <Text style={styles.hello}>{name ? `Hi, ${name}` : 'Hi'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.push('/flow/notifications')} style={styles.round}>
          <Ionicons name="notifications-outline" size={20} color={colors.ink} />
          {unreadNotices ? <View style={styles.dot} /> : null}
        </Pressable>
      </View>
      {demo.tenancies.some((item) => item.current) ? (
        <PropertySwitchBar />
      ) : (
        <Pressable accessibilityRole="button" onPress={() => router.push('/listings')} style={styles.address}>
          <Text style={styles.addressTitle}>No property linked</Text>
          <Ionicons name="chevron-down" size={16} color={colors.muted} />
        </Pressable>
      )}

      <View style={styles.grid}>
        {actions.map((action) => (
          <Pressable key={action.title} accessibilityRole="button" onPress={() => {
            if (action.title === 'Inspections') demo.setActivityFilter('All');
            router.push(action.href);
          }} style={styles.action}>
            <View style={styles.actionIcon}>
              <Ionicons name={action.icon} size={20} color="#00856b" />
            </View>
            <Text style={styles.actionTitle}>{action.title}</Text>
          </Pressable>
        ))}
      </View>

      {demo.accountStatus === 'loading' ? <Text style={styles.meta}>Loading your tenancy…</Text> : null}
      {demo.accountError && /system access agreement/i.test(demo.accountError) ? (
        <View style={styles.agreement}>
          <Text style={styles.agreementText}>{demo.accountError}</Text>
          <Button label="Review and sign" onPress={() => router.push('/help/agreement')} />
        </View>
      ) : demo.accountError ? (
        <Text style={styles.error}>{demo.accountError}</Text>
      ) : null}

      {required.length > 0 ? (
        <View style={styles.block}>
          <Text style={styles.section}>Action required</Text>
          {required.map((item) => (
            <View key={item.id} style={styles.attentionCard}>
              <Pressable accessibilityRole="button" onPress={() => router.push(item.href)} style={styles.attentionRow}>
                <View style={styles.taskIconWarm}>
                  <Ionicons name={rowIcon(item.title, item.id)} size={18} color="#9c5a06" />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.attentionTitle}>{item.title}</Text>
                  <Text style={styles.detail}>{item.detail}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#849b99" />
              </Pressable>
              <Text style={styles.textLink} onPress={() => router.push(item.href)}>{actionLabel(item.detail, item.id)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {upcoming.length > 0 ? (
        <View style={styles.block}>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>Upcoming</Text>
            <Text style={styles.viewAll} onPress={() => { demo.setActivityFilter('Upcoming'); router.push('/(app)/(tabs)/activity'); }}>View all</Text>
          </View>
          <View style={styles.group}>
            {upcoming.map((item, index) => (
              <Pressable key={item.id} accessibilityRole="button" onPress={() => router.push(item.href)} style={[styles.taskRow, index > 0 && styles.taskRule]}>
                <View style={styles.taskIcon}>
                  <Ionicons name={rowIcon(item.title, item.id)} size={18} color="#116750" />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.detail}>{item.detail}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#849b99" />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {inProgress.length > 0 ? (
        <View style={styles.block}>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>In progress</Text>
            <Text style={styles.viewAll} onPress={() => { demo.setActivityFilter('Active'); router.push('/(app)/(tabs)/activity'); }}>View all</Text>
          </View>
          <View style={styles.group}>
            {inProgress.map((item, index) => (
              <Pressable key={item.id} accessibilityRole="button" onPress={() => router.push(item.href)} style={[styles.taskRow, index > 0 && styles.taskRule]}>
                <View style={styles.taskIcon}>
                  <Ionicons name={rowIcon(item.title, item.id)} size={18} color="#116750" />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.detail}>{item.detail}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#849b99" />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {caughtUp ? (
        <View style={styles.caughtUp}>
          <Text style={styles.jobTitle}>You’re all caught up</Text>
          <Text style={styles.meta}>No pending actions or upcoming appointments.</Text>
        </View>
      ) : null}

      {caughtUp && recent.length > 0 ? (
        <View style={styles.block}>
          <View style={styles.sectionRow}>
            <Text style={styles.section}>Recently completed</Text>
            <Text style={styles.viewAll} onPress={() => { demo.setActivityFilter('Completed'); router.push('/(app)/(tabs)/activity'); }}>View all</Text>
          </View>
          <View style={styles.group}>
            {recent.map((item, index) => (
              <Pressable key={item.id} accessibilityRole="button" onPress={() => router.push(item.href)} style={[styles.taskRow, index > 0 && styles.taskRule]}>
                <View style={styles.taskIcon}>
                  <Ionicons name={rowIcon(item.title, item.id)} size={18} color="#116750" />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.detail}>{item.detail}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#849b99" />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  helloRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hello: { flex: 1, color: '#073F5D', fontSize: 27, fontWeight: '700' },
  round: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: '#deebe7', borderRadius: 14 },
  dot: { position: 'absolute', top: 6, right: 6, width: 7, height: 7, borderRadius: 4, backgroundColor: '#00ad81', borderWidth: 2, borderColor: '#fff' },
  address: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.soft, borderRadius: 16, padding: 12 },
  addressSwitch: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: colors.green },
  addressKicker: { color: colors.muted, fontSize: 11 },
  addressKickerSwitch: { color: colors.greenDark, fontWeight: '700' },
  addressTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  change: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.greenDark, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7 },
  changeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  flex: { flex: 1 },
  section: { color: '#073F5D', fontSize: 17, fontWeight: '700' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  viewAll: { color: '#00785c', fontSize: 13, fontWeight: '600' },
  grid: { flexDirection: 'row', gap: 3 },
  action: { flex: 1, alignItems: 'center', gap: 6 },
  actionIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#dcece6', alignItems: 'center', justifyContent: 'center' },
  actionTitle: { color: '#073F5D', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  block: { gap: 8, marginTop: 8 },
  group: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#dfebe7', borderRadius: 20, paddingHorizontal: 17 },
  attentionCard: { backgroundColor: '#fffdf7', borderWidth: 1, borderColor: '#f0dfb9', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 14 },
  attentionRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 14 },
  taskRule: { borderTopWidth: 1, borderTopColor: '#e6eeeb' },
  taskIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#edf7f3', alignItems: 'center', justifyContent: 'center' },
  attentionTitle: { color: '#007e60', fontSize: 15, fontWeight: '700' },
  cardTitle: { color: '#073F5D', fontSize: 15, fontWeight: '700' },
  detail: { color: '#607673', fontSize: 13, marginTop: 3, lineHeight: 18 },
  textLink: { color: '#00785c', fontSize: 13, fontWeight: '600', marginTop: 11, marginLeft: 47 },
  taskIconWarm: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#fff1d3', alignItems: 'center', justifyContent: 'center' },
  caughtUp: { backgroundColor: '#fff', borderRadius: 17, padding: 24, alignItems: 'center', gap: 4 },
  slideRow: { gap: 12, paddingRight: 8 },
  alert: { width: 280, backgroundColor: colors.danger, borderRadius: 22, padding: 16, gap: 12 },
  alertTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  alertBody: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  alertMeta: { color: '#ffe4e4', fontSize: 12 },
  alertValue: { color: '#fff', fontSize: 22, fontWeight: '800' },
  pay: { backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  payText: { color: colors.green, fontSize: 12, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  error: { color: colors.danger, fontSize: 13 },
  agreement: { backgroundColor: '#fff', borderRadius: 22, padding: 16, gap: 12 },
  agreementText: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  job: { width: 260, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 22, padding: 14 },
  jobIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  jobTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  pill: { alignSelf: 'flex-start', marginTop: 6, backgroundColor: '#fff1d6', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  pillDone: { backgroundColor: colors.greenTag },
  pillAlert: { backgroundColor: '#ffe1e1' },
  pillText: { color: colors.amber, fontSize: 11, fontWeight: '700' },
  pillTextDone: { color: colors.green },
  pillTextAlert: { color: colors.danger },
});


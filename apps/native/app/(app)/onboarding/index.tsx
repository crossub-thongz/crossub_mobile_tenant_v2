import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ONBOARDING_STEPS, type OnboardingStep, type OnboardingStepId } from '@/src/demo/applications';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { SliceIcon, type SliceName } from '@/src/ui/slice';
import { PageTitle, PropertyCard } from '@/src/ui/slice-layout';
import { BackButton, Notice, Screen } from '@/src/ui/ui';

const ICONS: Record<OnboardingStepId, SliceName> = {
  deposit: 'n1',
  bond: 'n2',
  lease_signing: 'n3',
  key_pickup: 'n4',
  ingoing_report: 'n5',
  account_setup: 'n6',
};

const ACTION: Record<OnboardingStepId, string> = {
  deposit: 'Start step',
  bond: 'Upload proof',
  lease_signing: 'Start step',
  key_pickup: 'Start step',
  ingoing_report: 'Review report',
  account_setup: 'Start step',
};

export default function OnboardingScreen() {
  const router = useRouter();
  const { onboarding, onboardingStepIds, property } = useDemo();
  const order: OnboardingStepId[] = ['deposit', 'bond', 'lease_signing', 'key_pickup', 'ingoing_report', 'account_setup'];
  const steps = order
    .map((id) => ONBOARDING_STEPS.find((step) => step.id === id))
    .filter((step): step is OnboardingStep => {
      if (!step) return false;
      return onboardingStepIds.includes(step.id);
    });
  const done = steps.filter((step) => onboarding[step.id] === 'completed').length;

  return (
    <Screen>
      <BackButton fallback="/profile" />
      <PageTitle title="Onboarding" />
      <PropertyCard address={property.title} />
      {steps.length === 0 ? <Notice>No move-in checklist is open on this account.</Notice> : null}
      {steps.length > 0 ? (
        <View style={styles.progressBlock}>
          <Text style={styles.progressLabel}>{`Complete the move-in checklist below.  ${done}/${steps.length} complete`}</Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${steps.length ? (done / steps.length) * 100 : 0}%` }]} />
          </View>
        </View>
      ) : null}
      {steps.map((step) => {
        const status = onboarding[step.id];
        const label = status === 'completed' ? 'Completed' : status === 'uploaded' ? 'In progress' : 'Not started';
        return (
          <Pressable key={step.id} accessibilityRole="button" onPress={() => router.push(`/onboarding/${step.id}`)} style={styles.card}>
            <View style={styles.top}>
              <SliceIcon name={ICONS[step.id]} size={28} />
              <View style={styles.pill}>
                <Text style={styles.pillText}>{label}</Text>
              </View>
            </View>
            <Text style={styles.title}>{step.title}</Text>
            <Text style={styles.body}>{step.description}</Text>
            <Text style={styles.action}>{ACTION[step.id]} →</Text>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  progressBlock: { gap: 8 },
  progressLabel: { color: '#607068', fontSize: 14 },
  track: { height: 6, borderRadius: 99, backgroundColor: '#d7eee4', overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.green },
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 16, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { backgroundColor: '#eef1ef', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { color: '#75847a', fontSize: 12, fontWeight: '700' },
  title: { color: '#17324a', fontSize: 18, fontWeight: '700' },
  body: { color: '#7b8b84', fontSize: 14, lineHeight: 20 },
  action: { color: colors.greenDark, fontSize: 15, fontWeight: '700', marginTop: 4 },
});

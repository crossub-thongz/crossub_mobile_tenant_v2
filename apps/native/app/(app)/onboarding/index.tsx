import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ONBOARDING_STEPS, type OnboardingStatus } from '@/src/demo/applications';
import { useDemo } from '@/src/demo/store';
import { UtilityConnectionCard } from '@/src/flows/utility-connection';
import { colors } from '@/src/theme';
import { BackButton, Card, Notice, Screen, Tag, taskTone } from '@/src/ui/ui';

type ChecklistStatus = 'Action required' | 'In progress' | 'Completed';

function stepStatus(status: OnboardingStatus): ChecklistStatus {
  if (status === 'completed') return 'Completed';
  if (status === 'uploaded') return 'In progress';
  return 'Action required';
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { onboarding, applications, onboardingActive, onboardingStepIds } = useDemo();
  const steps = ONBOARDING_STEPS.filter((step) => onboardingStepIds.includes(step.id));
  const approved = applications.find((item) => item.status === 'approved');
  const done = steps.filter((step) => onboarding[step.id] === 'completed').length;
  const checklist: ChecklistStatus = steps.length > 0 && done === steps.length
    ? 'Completed'
    : steps.some((step) => onboarding[step.id] === 'pending')
      ? 'Action required'
      : 'In progress';

  return (
    <Screen>
      <BackButton fallback="/profile" />
      <Text style={styles.title}>Onboarding</Text>
      {steps.length > 0 ? <UtilityConnectionCard /> : null}
      {steps.length === 0 ? <Notice>No move-in checklist is open on this account.</Notice> : null}
      {onboardingActive && approved ? (
      <Text style={styles.body}>{`Approved for ${approved.propertyAddress}.`}</Text>
      ) : null}
      {steps.length > 0 ? (
        <Card>
          <View style={styles.head}>
            <View style={styles.grow}>
              <Text style={styles.address}>Move-in checklist</Text>
              <Text style={styles.body}>{done}/{steps.length} complete</Text>
            </View>
            <Tag label={checklist} tone={taskTone(checklist)} />
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${(done / steps.length) * 100}%` }]} />
          </View>
        </Card>
      ) : null}
      {steps.map((step, index) => {
        const status = stepStatus(onboarding[step.id]);
        return (
          <Card key={step.id} onPress={() => router.push(`/onboarding/${step.id}`)}>
            <View style={styles.head}>
              <View style={styles.grow}>
                <Text style={styles.step}>Step {index + 1}</Text>
                <Text style={styles.address}>{step.title}</Text>
                <Text style={styles.body}>{step.description}</Text>
              </View>
              <Tag label={status} tone={taskTone(status)} />
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  grow: { flex: 1, minWidth: 0, gap: 4 },
  body: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  address: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  step: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  progressTrack: { height: 8, borderRadius: 99, backgroundColor: colors.greenSoft, overflow: 'hidden' },
  progressFill: { height: 8, backgroundColor: colors.green },
});

import { useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { BackButton, Button, Card, Screen } from '@/src/ui/ui';

const STEPS: { title: string; body: string }[] = [
  {
    title: 'Home',
    body: 'The centre tab shows this property. Report Issue starts a repair, Contact Us messages your property manager, and Inspections opens visits. A move-in checklist, rent review, or finished repair appears here only when there is something for you to do.',
  },
  {
    title: 'Activity',
    body: 'Open work for the selected property is grouped into All, Upcoming, and Completed. Upcoming includes anything still open. The number on each row is how many tasks are in that area.',
  },
  {
    title: 'Inbox',
    body: 'Messages with your property manager live here. Open a thread to reply, attach a photo or video, or open the related case from the menu on that conversation.',
  },
  {
    title: 'Payments',
    body: 'Rent for this tenancy, the ledger, receipts, and invoices. Pay from here when a balance is due.',
  },
  {
    title: 'My tenancy',
    body: 'The Profile tab shows your name and email, then your properties, tenancy details, documents, and household. Notification preferences, privacy, and help are in Account & preferences. Sign out is at the bottom of that page.',
  },
  {
    title: 'Switch property',
    body: 'Home and Activity show the current property. The switch appears only when you have more than one current tenancy. Choosing one takes you straight back. A repair case stays on the property it was logged for.',
  },
  {
    title: 'Log a repair',
    body: 'From Home, choose Report Issue. Pick the area, describe the problem, and add at least one photo or video. You can attach up to 10 files. Mark it urgent only for a burst pipe, no hot water, or a power loss. If someone is in immediate danger, call emergency services. Do not wait for the app.',
  },
];

export default function TutorialScreen() {
  const router = useRouter();
  const { finishTutorial } = useDemo();

  return (
    <Screen>
      <BackButton fallback="/help" />
      <Text style={styles.title}>How to use the app</Text>
      {STEPS.map((step, index) => (
        <Card key={step.title}>
          <Text style={styles.item}>
            {index + 1}. {step.title}
          </Text>
          <Text style={styles.body}>{step.body}</Text>
        </Card>
      ))}
      <Button
        label="Got it — go to Home"
        onPress={() => {
          finishTutorial();
          router.dismissTo('/');
        }}
      />
      <Button label="I'm looking for a property" tone="outline" onPress={() => router.push('/listings')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  item: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 18 },
});

import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDisplayDate } from '@/src/api/dates';
import { type CleaningChoice } from '@/src/demo/model';
import { CLEANING } from '@/src/flows/lifecycle';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { SliceIcon, type SliceName } from '@/src/ui/slice';
import { PageTitle } from '@/src/ui/slice-layout';
import { BackButton, Button, Notice, Screen } from '@/src/ui/ui';

const ICONS: Record<CleaningChoice, SliceName> = {
  'Crossub Cleaning': 'cleanCrossub',
  "Agent's Cleaner": 'cleanAgent',
  'Tenant Arranged': 'cleanTenant',
};

const COPY: Record<CleaningChoice, { title: string; body: string }> = {
  'Crossub Cleaning': {
    title: 'Crossub Cleaning',
    body: 'Brightness coordinates cleaning. This is a request, not a book quote.',
  },
  "Agent's Cleaner": {
    title: "Agent's Cleaner",
    body: "Your agent's preferred supplier. The agent confirms completion.",
  },
  'Tenant Arranged': {
    title: 'Tenant Arranged',
    body: 'Your cleaner, or you. Upload completion photos and the date.',
  },
};

export default function MoveOutServicesScreen() {
  const router = useRouter();
  const demo = useDemo();
  const open = demo.terminationStarted || demo.rentReviewStatus === 'vacating';

  return (
    <Screen>
      <BackButton fallback="/flow/vacating" />
      <PageTitle title="Move-out services" subtitle="After a move-out date is confirmed, Crossub can arrange optional services. A request is not a book quote." />
      {open ? (
        CLEANING.map((option) => {
          const selected = demo.cleaning === option.id;
          const copy = COPY[option.id];
          return (
            <Pressable key={option.id} accessibilityRole="button" onPress={() => demo.setCleaning(option.id)} style={[styles.card, selected && styles.cardOn]}>
              <View style={styles.head}>
                <SliceIcon name={ICONS[option.id]} size={28} />
                <Text style={styles.title}>{copy.title}</Text>
                {option.recommended ? <Text style={styles.badge}>Recommended</Text> : null}
              </View>
              <View style={styles.row}>
                <View style={[styles.radio, selected && styles.radioOn]} />
                <Text style={styles.body}>{copy.body}</Text>
              </View>
            </Pressable>
          );
        })
      ) : (
        <Notice>No vacating date.</Notice>
      )}
      <Text style={styles.section}>Request a moving service</Text>
      <Text style={styles.body}>Partner referral. A quote comes back separately.</Text>
      {demo.vacating?.id ? (
        demo.vacating.movingReferralRequestedAt ? (
          <Notice>{`A moving referral was requested${referralWhen(demo.vacating.movingReferralRequestedAt)}.`}</Notice>
        ) : (
          <Button label="Send moving request" onPress={() => demo.requestMoving()} />
        )
      ) : (
        <Notice>No vacating case.</Notice>
      )}
      <Button label="Back to vacating steps" tone="outline" onPress={() => router.dismissTo('/flow/vacating')} />
    </Screen>
  );
}

function referralWhen(iso: string): string {
  const date = formatDisplayDate(iso);
  return date ? ` on ${date}` : '';
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 14, gap: 8, borderWidth: 1, borderColor: 'transparent' },
  cardOn: { borderColor: colors.green },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: '#17324a', fontSize: 16, fontWeight: '800' },
  badge: { color: colors.greenDark, backgroundColor: '#e7f6ef', borderRadius: 999, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 3, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: '#c5d0ca', marginTop: 2 },
  radioOn: { borderColor: colors.green, backgroundColor: colors.green },
  body: { flex: 1, color: '#607068', fontSize: 14, lineHeight: 20 },
  section: { color: '#17324a', fontSize: 16, fontWeight: '700' },
});

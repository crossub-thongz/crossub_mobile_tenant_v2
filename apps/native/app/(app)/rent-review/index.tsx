import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { money } from '@/src/demo/model';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { FlowTitle, PropertyChip, SoftNote } from '@/src/ui/flow-frame';
import { BackButton, Card, Screen, Tag, taskTone } from '@/src/ui/ui';

const TASK = {
  pending: 'Action Required',
  accepted: 'Completed',
  countered: 'In Progress',
  vacating: 'In Progress',
} as const;

export default function RentReviewListScreen() {
  const router = useRouter();
  const { rentReviewStatus, rentReview } = useDemo();

  const delta = rentReview ? rentReview.proposedRent - rentReview.currentRent : 0;
  return (
    <Screen>
      <BackButton fallback="/" />
      <FlowTitle title="Rent review" />
      <Text style={styles.body}>Official rent notices from your property manager.</Text>
      <PropertyChip />
      {rentReview ? (
        <Card>
          <View style={styles.badgeRow}>
            <Text style={styles.kicker}>NEW WEEKLY RENT</Text>
            <Tag label={TASK[rentReviewStatus]} tone={taskTone(TASK[rentReviewStatus])} />
          </View>
          <Text style={styles.amount}>{money(rentReview.proposedRent)}<Text style={styles.per}> /week</Text></Text>
          <Text style={styles.body}>Previous rent: {money(rentReview.currentRent)} / week</Text>
          {delta !== 0 ? <Text style={styles.delta}>{delta > 0 ? '+' : '−'}{money(Math.abs(delta))}/wk</Text> : null}
          <View style={styles.row}>
            <Image source={require('../../../assets/slice2/date.png')} style={styles.icon} />
            <Text style={styles.title}>Effective {rentReview.effective || 'the date on the notice'}</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push(`/rent-review/${rentReview.id}`)}>
              <Text style={styles.link}>View notice ›</Text>
            </Pressable>
          </View>
        </Card>
      ) : (
        <Card>
          <Text style={styles.body}>No rent review is open on this tenancy.</Text>
        </Card>
      )}
      {rentReviewStatus === 'accepted' ? (
        <SoftNote>Accepted rent changes take effect on the date shown above. Contact your manager if you have questions.</SoftNote>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 15, fontWeight: '700', flex: 1 },
  body: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  amount: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  per: { color: colors.muted, fontSize: 16, fontWeight: '600' },
  delta: { color: colors.greenDark, fontSize: 13, fontWeight: '700' },
  badgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  icon: { width: 18, height: 18 },
  link: { color: colors.greenDark, fontSize: 13, fontWeight: '700' },
});

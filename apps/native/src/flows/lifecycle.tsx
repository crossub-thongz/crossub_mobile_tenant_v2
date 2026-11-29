import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { formatDisplayDateTime } from '@/src/api/dates';
import { getApiOrigin } from '@/src/config/api-url';
import { sameProperty } from '@/src/api/load-account';
import { pickEvidence } from '@/src/api/pick-evidence';
import { tenantApi } from '@/src/api/tenant';
import { money, type CleaningChoice } from '@/src/demo/model';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { FlowTitle, PropertyChip, SoftNote } from '@/src/ui/flow-frame';
import { BackButton, Button, Card, Field, Input, Notice, Screen, Tag, taskTone } from '@/src/ui/ui';

export { FinalScreen } from '@/src/flows/outgoing-report';

export const CLEANING: { id: CleaningChoice; body: string; recommended?: boolean; icon: ImageSourcePropType }[] = [
  {
    id: 'Crossub Cleaning',
    body: 'Our partners team (Brightness) coordinates a quote for you. Request only — no commitment yet.',
    recommended: true,
    icon: require('../../assets/slice/clean-crossub.png'),
  },
  {
    id: "Agent's Cleaner",
    body: "Use your agent's preferred supplier. Your agent confirms completion.",
    icon: require('../../assets/slice/clean-agent.png'),
  },
  {
    id: 'Tenant Arranged',
    body: 'Clean yourself or hire your own. Upload completion photos and date later.',
    icon: require('../../assets/slice/clean-tenant.png'),
  },
];

function reviewTask(status: string): 'Action Required' | 'In Progress' | 'Completed' {
  if (status === 'accepted') return 'Completed';
  if (status === 'countered' || status === 'vacating') return 'In Progress';
  return 'Action Required';
}

export function RenewalScreen() {
  const router = useRouter();
  const { applications, rentReview } = useDemo();
  const renewals = applications.filter((item) => item.isRenewal);
  const pending = rentReview?.status === 'pending';
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Lease Renewal" badge={pending ? 'Action required' : undefined} tone="amber" />
      <PropertyChip />
      {!rentReview && renewals.length === 0 ? <Notice>No lease renewal offer is on this tenancy.</Notice> : null}
      {rentReview ? (
        <Card onPress={() => router.push(`/rent-review/${rentReview.id}`)}>
          <View style={styles.between}>
            <Text style={styles.title}>Renewal offer</Text>
            <Tag label={reviewTask(rentReview.status)} tone={taskTone(reviewTask(rentReview.status))} />
          </View>
          <Text style={styles.amount}>{money(rentReview.proposedRent)} / week</Text>
          <Text style={styles.muted}>Current: {money(rentReview.currentRent)}/wk</Text>
          <Text style={styles.body}>Effective {rentReview.effective || 'the date on the notice'}</Text>
        </Card>
      ) : null}
      {renewals.map((item) => {
        const status = item.status === 'approved' || item.status === 'declined' ? 'Completed' : 'Action Required';
        return (
          <Card key={item.id} onPress={() => router.push(`/applications/${item.id}`)}>
            <View style={styles.between}>
              <Text style={styles.rowTitle}>{item.reference}</Text>
              <Tag label={status} tone={taskTone(status)} />
            </View>
            <Text style={styles.body}>{item.propertyAddress}</Text>
            <Text style={styles.muted}>Submitted {item.submittedAt || 'date not recorded'}</Text>
          </Card>
        );
      })}
    </Screen>
  );
}

export function KeysScreen() {
  const router = useRouter();
  const demo = useDemo();
  const [photoError, setPhotoError] = useState<string | null>(null);
  const leasingKeys = demo.onboardingPropertyId === demo.propertyUuid && demo.onboardingActive && demo.onboardingStepIds.includes('key_pickup');
  const returning = demo.vacating?.status === 'open';
  const pending = returning && !demo.vacating?.keysReturned && !demo.keyReturnSubmitted;
  const collection = demo.keyCollection;
  const collected = Boolean(
    collection && (collection.time || collection.location || collection.report || collection.photos.length > 0 || /complete/i.test(collection.status)),
  );
  const handovers = demo.vacatingCases.filter(
    (item) =>
      sameProperty({ propertyId: item.propertyId, address: item.address }, demo.propertyUuid, demo.property.title) &&
      (item.keysReturned || item.submitted || item.photoUrls.length > 0 || Boolean(item.keysReturnAddress)),
  );
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Key collection" badge={pending ? 'In Progress' : collected || handovers.length > 0 ? 'Completed' : undefined} tone={pending ? 'amber' : 'green'} />
      <PropertyChip />
      {!collected && handovers.length === 0 && !leasingKeys && !returning ? <Notice>No key collection or handover is on this tenancy yet.</Notice> : null}
      {collected && collection ? (
        <Card>
          <View style={styles.between}>
            <Text style={styles.rowTitle}>Key collection</Text>
            <Tag label={/complete/i.test(collection.status) ? 'Completed' : 'In Progress'} tone={/complete/i.test(collection.status) ? 'green' : 'amber'} />
          </View>
          {collection.location ? <Text style={styles.body}>{collection.location}</Text> : null}
          {collection.time ? (
            <Text style={styles.muted}>
              {formatDisplayDateTime(collection.time)}
              {collection.timeEnd ? ` – ${formatDisplayDateTime(collection.timeEnd)}` : ''}
            </Text>
          ) : null}
          {collection.report ? <Text style={styles.muted}>{collection.report}</Text> : null}
          <KeyPhotos photos={collection.photos} />
        </Card>
      ) : null}
      {handovers.map((item) => {
        const done = item.keysReturned || item.submitted;
        return (
          <Card key={item.id}>
            <View style={styles.between}>
              <Text style={styles.rowTitle}>Key handover</Text>
              <Tag label={done ? 'Completed' : 'In Progress'} tone={done ? 'green' : 'amber'} />
            </View>
            {item.vacateDate ? <Text style={styles.body}>Vacate {item.vacateDate}</Text> : null}
            <Text style={styles.muted}>{done ? 'Keys returned' : 'Return not recorded yet'}</Text>
            {item.keysReturnAddress ? <Text style={styles.muted}>{item.keysReturnAddress}</Text> : null}
            <KeyPhotos photos={item.photoUrls} />
          </Card>
        );
      })}
      {leasingKeys && demo.onboarding.key_pickup !== 'completed' ? (
        <Card>
          <View style={styles.between}>
            <Text style={styles.rowTitle}>Key collection</Text>
            <Tag label="In Progress" tone="amber" />
          </View>
          <Button label="Open key collection" onPress={() => router.push('/onboarding/key_pickup')} />
        </Card>
      ) : null}
      {pending ? (
        <>
          <Card>
            <View style={styles.between}>
              <Text style={styles.rowTitle}>Return location</Text>
              <Tag label={demo.vacating?.keysReturned || demo.keyReturnSubmitted ? 'Completed' : 'In Progress'} tone={demo.vacating?.keysReturned || demo.keyReturnSubmitted ? 'green' : 'amber'} />
            </View>
            <Text style={styles.body}>
              {demo.vacating?.keysReturnAddress || 'Your property manager will send the key drop off location and instructions shortly.'}
            </Text>
            {!demo.vacating?.keysReturnAddress ? (
              <View style={styles.awaiting}>
                <Image source={require('../../assets/slice/awaiting.png')} style={styles.rowIcon} />
                <Text style={styles.awaitingText}>Awaiting drop-off instructions</Text>
              </View>
            ) : null}
            {demo.vacating?.keysReturned ? <Notice>Keys are marked returned on this vacating case.</Notice> : null}
          </Card>
          <Card>
            <Text style={styles.title}>Returned Keys & Devices</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void pickEvidence()
                  .then((file) => {
                    if (!file) return;
                    setPhotoError(demo.addKeyReturnPhoto(file));
                  })
                  .catch((err) => setPhotoError(err instanceof Error ? err.message : 'Could not open the photo library'));
              }}
              style={styles.photoDrop}
            >
              <Image source={require('../../assets/slice/camera.png')} style={styles.dropIcon} />
              <Text style={styles.dropTitle}>Add photo</Text>
              <Text style={styles.muted}>Camera or photo library (Max 4)</Text>
            </Pressable>
            <Text style={styles.muted}>Add a clear photo of the keys, remotes, or cards you returned.</Text>
            {demo.keyReturnPhotos.map((name) => (
              <Button key={name} label={`Remove ${name}`} tone="outline" onPress={() => demo.removeKeyReturnPhoto(name)} />
            ))}
            {photoError ? <Text style={styles.error}>{photoError}</Text> : null}
            <Button label={demo.keyReturnSubmitted ? 'Return submitted' : 'Submit'} onPress={demo.submitKeyReturn} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

export function VacatingScreen() {
  const router = useRouter();
  const { cleaning, vacating, terminationMoveOut } = useDemo();
  const vacateDate = vacating?.vacateDate || terminationMoveOut;
  const done = [
    Boolean(vacateDate),
    Boolean(cleaning),
    false,
    false,
    Boolean(vacating?.keysReturned),
    vacating?.settlementStatus === 'accepted',
  ].filter(Boolean).length;
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Moving out" />
      <PropertyChip />
      <View style={styles.between}>
        <View style={styles.dateChip}>
          <Image source={require('../../assets/slice/vacate-date.png')} style={styles.rowIcon} />
          <Text style={styles.dateChipText}>{vacateDate ? `Vacating: ${vacateDate}` : 'Vacating date not set'}</Text>
        </View>
        <Text style={styles.muted}>{done} of 6 completed</Text>
      </View>
      <Card>
        <MoveRow icon={require('../../assets/slice/vacating.png')} title="Vacating details" subtitle={vacateDate || 'Not set yet'} chip={vacateDate ? 'Confirmed' : 'To do'} chipTone={vacateDate ? 'green' : 'amber'} onPress={() => router.push(vacateDate ? '/flow/tenancy' : '/termination')} />
        <MoveRow icon={require('../../assets/slice/cleaning.png')} title="Cleaning" subtitle={cleaning ?? 'Choose your cleaning arrangement'} chip={cleaning ? 'Confirmed' : 'To do'} chipTone={cleaning ? 'green' : 'amber'} onPress={() => router.push('/flow/cleaning')} />
        <MoveRow icon={require('../../assets/slice/services.png')} title="Move-out services" subtitle="Moving & utility referrals" chip="Optional" chipTone="muted" onPress={() => router.push('/move-out-services')} />
        <MoveRow icon={require('../../assets/slice/inspection.png')} title="Final inspection" subtitle="Review condition findings" onPress={() => router.push('/flow/final')} />
        <MoveRow icon={require('../../assets/slice/keys.png')} title="Key return" subtitle="Arrange or record handover" onPress={() => router.push('/flow/keys')} />
        <MoveRow icon={require('../../assets/slice/settlement.png')} title="Final settlement" subtitle="Review bond & final charges" onPress={() => router.push('/flow/settlement')} />
      </Card>
      <SoftNote icon={require('../../assets/slice/info.png')}>
        Completing these steps prepares your move-out. Your property manager will officially close the tenancy.
      </SoftNote>
    </Screen>
  );
}

export function CleaningScreen() {
  const router = useRouter();
  const demo = useDemo();
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Move-out cleaning" />
      <PropertyChip />
      <Text style={styles.body}>Choose how you’d like to handle cleaning</Text>
      {CLEANING.map((option) => {
        const selected = demo.cleaning === option.id;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => demo.setCleaning(option.id)}
            style={[styles.clean, selected && styles.cleanOn]}
          >
            <View style={styles.cleanHead}>
              <View style={[styles.radio, selected && styles.radioOn]} />
              <Image source={option.icon} style={styles.rowIcon} />
              <Text style={styles.title}>{option.id}</Text>
              {option.recommended ? <Text style={styles.recommend}>Recommended</Text> : null}
            </View>
            <Text style={styles.muted}>{option.body}</Text>
          </Pressable>
        );
      })}
      <Button
        label="Save choice"
        onPress={() => {
          if (!demo.cleaning) {
            demo.notify('Select an option');
            return;
          }
          demo.notify('Choice recorded.');
          router.dismissTo('/flow/vacating');
        }}
      />
    </Screen>
  );
}

const SETTLEMENT_STATUS = { PENDING: 'pending', ACCEPTED: 'accepted', DECLINED: 'declined' } as const;
const RESPONSIBILITY = { PENDING: 'pending', ACCEPTED: 'accepted', DECLINED: 'declined' } as const;
const QUOTE = { PENDING: 'pending', NONE: 'none' } as const;
const CASE_OPEN = 'open';

export function SettlementScreen() {
  const demo = useDemo();
  const vacating = demo.vacating;
  const [method, setMethod] = useState<string | null>(demo.settlementMethod);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = Boolean(vacating && (vacating.refund != null || vacating.debt != null));
  const waiting = vacating?.settlementStatus === SETTLEMENT_STATUS.PENDING && ready;
  const reviewResponsibilities = vacating?.status === CASE_OPEN && vacating.responsibilityStatus === RESPONSIBILITY.PENDING;
  const reviewQuote = vacating?.status === CASE_OPEN && vacating.repairQuoteStatus === QUOTE.PENDING && vacating.bondAckSent;

  async function accept() {
    if (!vacating || busy) return;
    setBusy(true);
    setError(null);
    try {
      await tenantApi.acceptSettlement(vacating.id);
      demo.notify('Settlement accepted');
      await demo.refreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept the settlement');
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    if (!vacating || busy) return;
    const note = reason.trim();
    if (!note) {
      setError('Say why you are declining the settlement');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await tenantApi.declineSettlement(vacating.id, note);
      demo.notify('Settlement declined');
      await demo.refreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decline the settlement');
    } finally {
      setBusy(false);
    }
  }

  const agreed = vacating?.hasSummary ? vacating.deductions + vacating.bills + vacating.arrears : null;
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Final Settlement" />
      <PropertyChip />
      {!vacating ? <Notice>No vacating case is open.</Notice> : null}
      {vacating && !ready ? <Notice>No settlement figures yet.</Notice> : null}
      {reviewResponsibilities && vacating ? (
        <Card>
          <Text style={styles.title}>Repair responsibilities</Text>
          {vacating.responsibilityItems.map((item) => (
            <Text key={`${item.area}-${item.description}`} style={styles.body}>
              {item.area}: {item.description}{item.quote ? ` · ${item.quote}` : ''}{item.bondDeductible ? ' · bond deductible' : ''}
            </Text>
          ))}
          <Field label="Reason if you disagree">
            <Input multiline value={reason} onChangeText={setReason} placeholder="What should be reviewed?" />
          </Field>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label={busy ? 'Sending…' : 'I acknowledge these items'}
            onPress={() => {
              setBusy(true);
              setError(null);
              return tenantApi.acceptResponsibilities(vacating.id)
                .then(() => demo.refreshAccount())
                .then(() => demo.notify('Responsibilities acknowledged'))
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not save that answer'))
                .finally(() => setBusy(false));
            }}
          />
          <Button
            label="I disagree"
            tone="outline"
            onPress={() => {
              const note = reason.trim();
              if (!note) {
                setError('Say why you disagree');
                return;
              }
              setBusy(true);
              setError(null);
              return tenantApi.declineResponsibilities(vacating.id, note)
                .then(() => demo.refreshAccount())
                .then(() => demo.notify('Disagreement sent'))
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not save that answer'))
                .finally(() => setBusy(false));
            }}
          />
        </Card>
      ) : null}
      {vacating && vacating.responsibilityStatus === RESPONSIBILITY.ACCEPTED ? <Notice>You acknowledged the repair responsibilities.</Notice> : null}
      {vacating && vacating.responsibilityStatus === RESPONSIBILITY.DECLINED ? <Notice>You disagreed with the repair responsibilities.</Notice> : null}
      {reviewQuote && vacating ? (
        <Card>
          <Text style={styles.title}>Repair quote</Text>
          <Field label="Reason if you disagree">
            <Input multiline value={reason} onChangeText={setReason} placeholder="What should be reviewed?" />
          </Field>
          {error && !reviewResponsibilities ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label={busy ? 'Sending…' : 'Agree to the quote'}
            onPress={() => {
              setBusy(true);
              setError(null);
              return tenantApi.acceptRepairQuote(vacating.id)
                .then(() => demo.refreshAccount())
                .then(() => demo.notify('Quote accepted'))
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not accept the quote'))
                .finally(() => setBusy(false));
            }}
          />
          <Button
            label="Disagree with the quote"
            tone="outline"
            onPress={() => {
              const note = reason.trim();
              if (!note) {
                setError('Say why you disagree');
                return;
              }
              setBusy(true);
              setError(null);
              return tenantApi.declineRepairQuote(vacating.id, note)
                .then(() => demo.refreshAccount())
                .then(() => demo.notify('Quote disagreement sent'))
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not decline the quote'))
                .finally(() => setBusy(false));
            }}
          />
        </Card>
      ) : null}
      {vacating ? (
        <Card>
          <View style={styles.between}>
            <Text style={styles.kicker}>AGREED CHARGES</Text>
            <Text style={styles.amount}>{agreed == null ? '—' : money(agreed)}</Text>
          </View>
          <Text style={styles.body}>Bond held: {vacating.bond > 0 ? money(vacating.bond) : '—'}</Text>
          <Text style={styles.muted}>Agreeing to a finding does not collect money or claim the bond.</Text>
        </Card>
      ) : null}
      {vacating ? (
        <View style={styles.stack}>
          <Text style={styles.title}>Preferred arrangement</Text>
          <Text style={styles.muted}>All arrangements require manager confirmation.</Text>
          <Arrange
            icon={require('../../assets/slice/separate.png')}
            title="Separate payment"
            body={agreed == null ? 'Pay the agreed charges directly.' : `Pay ${money(agreed)} directly without deducting from your bond.`}
            selected={method === 'separate'}
            onPress={() => setMethod('separate')}
          />
          <Arrange
            icon={require('../../assets/slice/bond.png')}
            title="Bond deduction"
            body={agreed == null ? 'Deduct the agreed charges from the bond before release.' : `Deduct ${money(agreed)} from your held bond before release.`}
            selected={method === 'bond'}
            onPress={() => setMethod('bond')}
          />
          <Arrange
            icon={require('../../assets/slice/split.png')}
            title="Split settlement"
            body="Combine direct payment and partial bond deduction."
            selected={method === 'split'}
            onPress={() => setMethod('split')}
          />
          <Button
            label="Request arrangement"
            disabled={!method}
            onPress={() => {
              if (method) demo.requestSettlement(method);
            }}
          />
          <SoftNote icon={require('../../assets/slice/info.png')}>
            Only the responsible manager can verify a settlement payment and close it. Invoice status in payments is a different record.
          </SoftNote>
        </View>
      ) : null}
      {vacating && ready ? (
        <Card>
          {vacating.hasSummary ? <Amount label="Unpaid rent" value={vacating.arrears} /> : null}
          {vacating.hasSummary ? <Amount label="Unpaid bills" value={vacating.bills} /> : null}
          {vacating.hasSummary ? <Amount label="Maintenance" value={vacating.deductions} /> : null}
          {vacating.hasSummary ? <Amount label="Bond held" value={vacating.bond} /> : null}
          {vacating.refund != null ? <Amount label="Proposed refund" value={vacating.refund} /> : null}
          {vacating.debt != null ? <Amount label="Amount still owing" value={vacating.debt} /> : null}
          <Text style={styles.muted}>Status: {vacating.settlementStatus}</Text>
        </Card>
      ) : null}
      {waiting ? (
        <Card>
          <Field label="Reason if you decline">
            <Input multiline value={reason} onChangeText={setReason} placeholder="What should be reviewed?" />
          </Field>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button label={busy ? 'Sending…' : 'Accept settlement'} onPress={() => accept()} />
          <Button label="Decline settlement" tone="outline" onPress={() => decline()} />
        </Card>
      ) : null}
      {error && !waiting ? <Text style={styles.error}>{error}</Text> : null}
    </Screen>
  );
}

function MoveRow({
  icon,
  title,
  subtitle,
  chip,
  chipTone = 'muted',
  onPress,
}: {
  icon: ImageSourcePropType;
  title: string;
  subtitle: string;
  chip?: string;
  chipTone?: 'green' | 'amber' | 'muted';
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.moveRow}>
      <Image source={icon} style={styles.rowIcon} />
      <View style={styles.flex}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.muted}>{subtitle}</Text>
      </View>
      {chip ? (
        <Text style={[styles.chip, chipTone === 'green' && styles.chipGreen, chipTone === 'amber' && styles.chipAmber]}>{chip}</Text>
      ) : null}
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

function Arrange({
  icon,
  title,
  body,
  selected,
  onPress,
}: {
  icon: ImageSourcePropType;
  title: string;
  body: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={[styles.clean, selected && styles.cleanOn]}>
      <View style={styles.cleanHead}>
        <View style={[styles.radio, selected && styles.radioOn]} />
        <Image source={icon} style={styles.rowIcon} />
        <View style={styles.flex}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.muted}>{body}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function photoUri(value: string): string | null {
  const raw = value.trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('/')) return `${getApiOrigin()}${raw}`;
  return null;
}

function KeyPhotos({ photos }: { photos: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const uris = photos.map(photoUri).filter((item): item is string => Boolean(item));
  if (uris.length === 0) return null;
  return (
    <>
      <View style={styles.thumbs}>
        {uris.map((uri) => (
          <Pressable key={uri} accessibilityRole="imagebutton" accessibilityLabel="Open photo" onPress={() => setOpen(uri)} style={styles.thumb}>
            <Image source={{ uri }} style={styles.thumbImage} />
          </Pressable>
        ))}
      </View>
      <Modal visible={open != null} animationType="fade" transparent onRequestClose={() => setOpen(null)}>
        <Pressable accessibilityRole="button" onPress={() => setOpen(null)} style={styles.preview}>
          {open ? <Image source={{ uri: open }} style={styles.previewImage} resizeMode="contain" /> : null}
          <Text style={styles.previewClose}>Close</Text>
        </Pressable>
      </Modal>
    </>
  );
}

function Amount({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.between}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.title}>{money(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h2: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  rowTitle: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 15, fontWeight: '700' },
  amount: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  body: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 13 },
  stack: { gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  rowIcon: { width: 28, height: 28 },
  dateChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#e5f6ee', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  dateChipText: { color: colors.greenDark, fontSize: 12, fontWeight: '700' },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  chip: { color: colors.muted, backgroundColor: colors.soft, borderRadius: 999, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 3, fontSize: 11, fontWeight: '700' },
  chipGreen: { color: colors.greenDark, backgroundColor: '#e5f6ee' },
  chipAmber: { color: '#c47b12', backgroundColor: '#fff4e5' },
  chevron: { color: colors.muted, fontSize: 22, fontWeight: '400' },
  clean: { borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, backgroundColor: colors.card, gap: 8 },
  cleanOn: { borderColor: colors.green },
  cleanHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.muted },
  radioOn: { borderColor: colors.green, backgroundColor: colors.green },
  recommend: { marginLeft: 'auto', color: colors.greenDark, backgroundColor: '#e5f6ee', overflow: 'hidden', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, fontSize: 11, fontWeight: '700' },
  awaiting: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: '#fff4e5', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  awaitingText: { color: '#c47b12', fontSize: 12, fontWeight: '700' },
  photoDrop: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line, borderRadius: 16, alignItems: 'center', gap: 4, paddingVertical: 22, backgroundColor: '#f7fbf9' },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 96, height: 96, borderRadius: 12, overflow: 'hidden', backgroundColor: '#f0f4f1' },
  thumbImage: { width: '100%', height: '100%' },
  preview: { flex: 1, backgroundColor: 'rgba(0,0,0,0.88)', alignItems: 'center', justifyContent: 'center', padding: 20, gap: 16 },
  previewImage: { width: '100%', height: '70%' },
  previewClose: { color: '#fff', fontWeight: '700', fontSize: 16 },
  dropIcon: { width: 28, height: 28 },
  dropTitle: { color: colors.greenDark, fontSize: 15, fontWeight: '700' },
});

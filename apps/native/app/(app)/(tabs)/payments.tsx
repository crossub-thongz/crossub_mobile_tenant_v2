import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { formatDisplayDate } from '@/src/api/dates';
import { pickPaymentProof } from '@/src/api/pick-evidence';
import { cycleAmount, normalizeCycle, trustRentSchedule, type PaymentCycle } from '@/src/api/rent';
import { messageAttachment, tenantApi, type EvidenceFile } from '@/src/api/tenant';
import { messagePath } from '@/src/flows/messages';
import { money } from '@/src/demo/model';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { PropertySwitchBar } from '@/src/ui/property-switch-bar';
import { BackButton, Button, Card, RowItem, Screen, Section, TabHeader } from '@/src/ui/ui';

const PROOF_MAX_BYTES = 4 * 1024 * 1024;

function proofBytes(file: EvidenceFile): number {
  return Math.ceil((file.contentBase64.length * 3) / 4);
}

export default function PaymentsScreen() {
  const demo = useDemo();
  const { scenario, property, current, notify, paymentReference, propertyUuid, refreshAccount } = demo;
  const showsLedger = scenario.ledger && current;
  const cycle = normalizeCycle(demo.paymentCycle ?? property.frequency);
  const address = demo.liveProperty ? [demo.liveProperty.title, demo.liveProperty.place].filter(Boolean).join(', ') : '';
  const shared = {
    weeklyRent: current && property.rent > 0 ? property.rent : null,
    cycle,
    cycleKnown: Boolean(demo.paymentCycle),
    address,
    accountName: demo.rentAccountName,
    bsb: demo.rentAccountBsb,
    accountNumber: demo.rentAccountNumber,
    reference: paymentReference,
    propertyUuid,
    notify,
    refreshAccount,
  };

  if (!demo.accountingKnown) {
    return (
      <Screen tab>
        <TabHeader kicker="" title="Payments" />
        <PropertySwitchBar />
        <Card>
          <Text style={styles.title}>Payment details stay hidden until this tenancy&apos;s accounting is confirmed.</Text>
          <Button label="Retry" tone="outline" onPress={() => void refreshAccount()} />
        </Card>
      </Screen>
    );
  }

  if (!showsLedger) return <NonTrustPayments {...shared} />;
  return (
    <TrustPayments
      {...shared}
      ledgerConnected={demo.ledgerConnected}
      rentPaidToIso={demo.rentPaidToIso}
    />
  );
}

function frequencyLabel(cycle: PaymentCycle): string {
  if (cycle === 'monthly') return 'Monthly';
  if (cycle === 'fortnightly') return 'Fortnightly';
  return 'Weekly';
}

function amountError(value: string): string | null {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return 'Enter an amount greater than zero, with at most two decimal places.';
  return Number(value) > 0 ? null : 'Enter an amount greater than zero, with at most two decimal places.';
}

function dateError(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return 'Enter the payment date as DD/MM/YYYY.';
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return 'Enter a real payment date.';
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (date.getTime() > today.getTime()) return 'Payment date cannot be in the future.';
  return null;
}

function TrustPayments({
  weeklyRent,
  cycle,
  cycleKnown,
  accountName,
  bsb,
  accountNumber,
  reference,
  propertyUuid,
  notify,
  refreshAccount,
  ledgerConnected,
  rentPaidToIso,
}: {
  weeklyRent: number | null;
  cycle: PaymentCycle;
  cycleKnown: boolean;
  accountName: string;
  bsb: string;
  accountNumber: string;
  reference: string;
  propertyUuid: string | null;
  notify: (message: string) => void;
  refreshAccount: () => Promise<void>;
  ledgerConnected: boolean;
  rentPaidToIso: string | null;
}) {
  const router = useRouter();
  const [page, setPage] = useState<'home' | 'proof' | 'history' | 'detail'>('home');
  const [bankOpen, setBankOpen] = useState(true);
  const [breakdown, setBreakdown] = useState(false);
  const [records, setRecords] = useState<ProofRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [kind, setKind] = useState('Rent');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState(todayLabel);
  const [method, setMethod] = useState('Bank transfer');
  const [proofReference, setProofReference] = useState(reference);
  const [notes, setNotes] = useState('');
  const [proof, setProof] = useState<EvidenceFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const schedule = ledgerConnected && rentPaidToIso && weeklyRent ? trustRentSchedule({ weekly: weeklyRent, cycle, paidTo: rentPaidToIso }) : null;
  const frequency = frequencyLabel(cycle);
  const selected = records.find((item) => item.id === selectedId) ?? null;
  useEffect(() => {
    setRecords([]);
    setSelectedId(null);
    setPage('home');
    setProofReference(reference);
  }, [propertyUuid, reference]);
  const bankRows =
    accountName && bsb && accountNumber
      ? [
          { label: 'Account name', value: accountName },
          { label: 'BSB', value: bsb },
          { label: 'Account number', value: accountNumber },
          ...(reference ? [{ label: 'Reference', value: reference }] : []),
        ]
      : [];
  const title = page === 'proof' ? 'Submit payment proof' : page === 'detail' ? 'Submission details' : page === 'history' ? 'Payment submissions' : 'Payments';

  const submit = () => {
    if (busy) return;
    const paidError = amountError(amount);
    if (paidError) {
      setError(paidError);
      return;
    }
    const whenError = dateError(day);
    if (whenError) {
      setError(whenError);
      return;
    }
    if (!proof || !/\.(png|jpe?g|pdf)$/i.test(proof.fileName)) {
      setError('Choose a JPG, PNG or PDF.');
      return;
    }
    const paid = Number(amount);
    if (!propertyUuid) {
      setError('This tenancy has no property to attach the proof to.');
      return;
    }
    setBusy(true);
    setError(null);
    const noteLine = notes.trim() ? `Notes: ${notes.trim()}.` : '';
    const referenceLine = proofReference.trim() ? `Reference: ${proofReference.trim()}.` : '';
    void tenantApi
      .createMessage({
        subject: 'Payment proof',
        department: 'ACCOUNTING',
        propertyId: propertyUuid,
        body: [`Payment for ${kind}.`, `Amount paid: ${money(paid)}.`, `Date: ${day.trim()}.`, `Method: ${method}.`, referenceLine, noteLine, 'Proof is attached.']
          .filter(Boolean)
          .join(' '),
        attachments: [messageAttachment(proof)],
      })
      .then(async () => {
        setRecords((current) => [
          { id: `${Date.now()}`, kind, amount: paid.toFixed(2), day: day.trim(), method, reference: proofReference.trim(), notes: notes.trim(), fileName: proof.fileName, submittedAt: formatDisplayDate(new Date()) },
          ...current,
        ]);
        setProof(null);
        setAmount('');
        setNotes('');
        notify('Proof submitted');
        setPage('history');
        await refreshAccount();
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not send the payment proof'))
      .finally(() => setBusy(false));
  };

  return (
    <Screen tab={page === 'home'}>
      <TabHeader kicker="" title={title} />
      {page !== 'home' ? (
        <BackButton inline onPress={() => setPage(page === 'detail' ? 'history' : 'home')} />
      ) : null}
      <PropertySwitchBar />

      {page === 'detail' && selected ? (
        <Card>
          <Text style={styles.muted}>Submitted</Text>
          <Text style={styles.amount}>{money(Number(selected.amount))}</Text>
          <View style={styles.detailRow}><Text style={styles.muted}>Payment for</Text><Text style={styles.title}>{selected.kind}</Text></View>
          <View style={styles.detailRow}><Text style={styles.muted}>Payment date</Text><Text style={styles.title}>{selected.day}</Text></View>
          <View style={styles.detailRow}><Text style={styles.muted}>Method</Text><Text style={styles.title}>{selected.method}</Text></View>
          <View style={styles.detailRow}><Text style={styles.muted}>Submitted</Text><Text style={styles.title}>{selected.submittedAt}</Text></View>
          <Text style={styles.muted}>Reference: {selected.reference || '—'} · Notes: {selected.notes || '—'}</Text>
          <Text style={styles.title}>{selected.fileName}</Text>
        </Card>
      ) : null}

      {page === 'history' ? (
        <Card>
          {records.length === 0 ? <Text style={styles.muted}>No submissions yet</Text> : null}
          {records.map((record) => (
            <Pressable key={record.id} accessibilityRole="button" onPress={() => { setSelectedId(record.id); setPage('detail'); }} style={styles.detailRow}>
              <View style={styles.flex}>
                <Text style={styles.title}>{record.kind} · {money(Number(record.amount))}</Text>
                <Text style={styles.muted}>{record.day} · Submitted</Text>
              </View>
            </Pressable>
          ))}
          <Text style={styles.muted}>Submitted proofs do not confirm receipt of funds.</Text>
          <Button label="Submit payment proof" onPress={() => setPage('proof')} />
        </Card>
      ) : null}

      {page === 'proof' ? (
        <Card>
          <Text style={styles.fieldLabel}>Payment for</Text>
          <View style={styles.pills}>
            {['Rent', 'Other'].map((item) => (
              <Pressable key={item} accessibilityRole="button" onPress={() => setKind(item)} style={[styles.pill, kind === item && styles.pillOn]}>
                <Text style={[styles.pillText, kind === item && styles.pillTextOn]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.fieldLabel}>Amount paid (AUD)</Text>
          <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.muted} style={styles.input} />
          <Text style={styles.fieldLabel}>Payment date</Text>
          <TextInput value={day} onChangeText={setDay} placeholder="DD/MM/YYYY" placeholderTextColor={colors.muted} style={styles.input} />
          <Text style={styles.fieldLabel}>Payment method</Text>
          <View style={styles.pills}>
            {['Bank transfer', 'BPAY'].map((item) => (
              <Pressable key={item} accessibilityRole="button" onPress={() => setMethod(item)} style={[styles.pill, method === item && styles.pillOn]}>
                <Text style={[styles.pillText, method === item && styles.pillTextOn]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.fieldLabel}>Payment reference</Text>
          <TextInput value={proofReference} onChangeText={setProofReference} style={styles.input} />
          <Button
            label={proof ? proof.fileName : 'Proof of payment'}
            tone="outline"
            onPress={() => {
              setError(null);
              void pickPaymentProof()
                .then((file) => {
                  if (!file) return;
                  if (proofBytes(file) > PROOF_MAX_BYTES) {
                    setError('That file is over 4 MB. Choose a smaller one.');
                    return;
                  }
                  setProof(file);
                })
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not open the file'));
            }}
          />
          <Text style={styles.fieldLabel}>Notes (optional)</Text>
          <TextInput value={notes} onChangeText={setNotes} multiline style={[styles.input, styles.notes]} />
          <Text style={styles.muted}>Submission does not confirm receipt of funds. The ledger changes only when the payment is recorded.</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button label={busy ? 'Sending proof' : 'Submit'} onPress={submit} />
        </Card>
      ) : null}

      {page === 'home' ? (
        <>
          <Card style={styles.rentCard}>
            <View style={styles.detailRow}>
              <Text style={styles.rentLabel}>Current rent</Text>
              {schedule?.badge ? <Text style={[styles.badge, schedule.tone === 'late' && styles.badgeLate]}>{schedule.badge}</Text> : null}
            </View>
            {weeklyRent != null ? (
              <Text style={styles.amount}>
                {money(weeklyRent)} <Text style={styles.perWeek}>/ week</Text>
              </Text>
            ) : (
              <Text style={styles.muted}>Rent is unavailable.</Text>
            )}
            {schedule ? (
              <>
                <View style={styles.detailRow}>
                  <Text style={styles.muted}>Rent paid to</Text>
                  <Text style={styles.title}>{formatDisplayDate(schedule.paidTo)}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.muted}>{schedule.headline}</Text>
                  <Text style={styles.title}>{money(schedule.amount)}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.muted}>{schedule.dueLabel}</Text>
                  <Text style={styles.title}>{formatDisplayDate(schedule.due)}</Text>
                </View>
                <Pressable accessibilityRole="button" onPress={() => setBreakdown((open) => !open)} style={styles.methodHeader}>
                  <Text style={styles.centerLinkText}>Rent breakdown</Text>
                  <Ionicons name={breakdown ? 'chevron-up' : 'chevron-down'} size={16} color="#077758" />
                </Pressable>
                {breakdown ? (
                  <View>
                    {cycleKnown ? (
                      <View style={styles.detailRow}>
                        <Text style={styles.muted}>Payment frequency</Text>
                        <Text style={styles.title}>{frequency}</Text>
                      </View>
                    ) : null}
                    <View style={styles.detailRow}>
                      <Text style={styles.muted}>Rent period</Text>
                      <Text style={styles.title}>{formatDisplayDate(schedule.period.start)} – {formatDisplayDate(schedule.period.end)}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.muted}>Period rent</Text>
                      <Text style={styles.title}>{money(schedule.period.amount)}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.muted}>Remaining</Text>
                      <Text style={styles.title}>{money(schedule.amount)}</Text>
                    </View>
                    {schedule.extra.map((period) => (
                      <View key={period.end.toISOString()} style={styles.detailRow}>
                        <Text style={styles.muted}>Also due {formatDisplayDate(period.end)}</Text>
                        <Text style={styles.title}>{money(period.amount)}</Text>
                      </View>
                    ))}
                    <Text style={styles.muted}>Rent only. Invoices are listed separately.</Text>
                  </View>
                ) : null}
              </>
            ) : (
              <>
                {cycleKnown ? (
                  <View style={styles.detailRow}>
                    <Text style={styles.muted}>Payment frequency</Text>
                    <Text style={styles.title}>{frequency}</Text>
                  </View>
                ) : null}
                {ledgerConnected ? null : <Text style={styles.muted}>The ledger is unavailable. The rent above is the contract amount.</Text>}
                {ledgerConnected ? null : <Button label="Retry" tone="outline" onPress={() => void refreshAccount()} />}
              </>
            )}
          </Card>

          <Section title="Payment methods" />
          {bankRows.length === 0 ? (
            <Pressable accessibilityRole="button" onPress={() => router.push(messagePath('Rent payment'))}>
              <Text style={styles.muted}>No payment method is on file for this tenancy.</Text>
              <Text style={styles.centerLinkText}>Contact property manager</Text>
            </Pressable>
          ) : (
            <Card>
              <Pressable accessibilityRole="button" onPress={() => setBankOpen((open) => !open)} style={styles.methodHeader}>
                <Ionicons name="business-outline" size={20} color={colors.green} />
                <Text style={styles.title}>Bank transfer</Text>
                <Ionicons name={bankOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
              </Pressable>
              {bankOpen
                ? bankRows.map((row) => (
                    <Pressable key={row.label} accessibilityRole="button" accessibilityLabel={`Copy ${row.label}`} onPress={() => void copyField(row.value, notify)} style={styles.detailRow}>
                      <Text style={styles.muted}>{row.label}</Text>
                      <Text style={styles.title}>
                        {row.value} <Ionicons name="copy-outline" size={14} color={colors.green} />
                      </Text>
                    </Pressable>
                  ))
                : null}
            </Card>
          )}
          <Button label="Submit payment proof" onPress={() => setPage('proof')} />
          <Card>
            {ledgerConnected ? <RowItem icon="time-outline" title="Rent history & receipts" onPress={() => router.push('/flow/ledger')} /> : null}
            <RowItem icon="document-text-outline" title="Invoices" onPress={() => router.push('/flow/invoices')} />
            <RowItem icon="card-outline" title="Payment submissions" onPress={() => setPage('history')} />
          </Card>
          <Pressable accessibilityRole="button" onPress={() => router.push(messagePath('Rent payment'))} style={styles.centerLink}>
            <Text style={styles.centerLinkText}>Contact property manager</Text>
          </Pressable>
        </>
      ) : null}
    </Screen>
  );
}

type ProofRecord = {
  id: string;
  kind: string;
  amount: string;
  day: string;
  method: string;
  reference: string;
  notes: string;
  fileName: string;
  submittedAt: string;
};

function todayLabel(): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${now.getFullYear()}`;
}

function copyField(value: string, notify: (message: string) => void) {
  void Clipboard.setStringAsync(value).then(() => notify('Copied'));
}

function NonTrustPayments({
  weeklyRent,
  cycle,
  cycleKnown,
  accountName,
  bsb,
  accountNumber,
  reference,
  propertyUuid,
  notify,
  refreshAccount,
}: {
  weeklyRent: number | null;
  cycle: ReturnType<typeof normalizeCycle>;
  cycleKnown: boolean;
  accountName: string;
  bsb: string;
  accountNumber: string;
  reference: string;
  propertyUuid: string | null;
  notify: (message: string) => void;
  refreshAccount: () => Promise<void>;
}) {
  const router = useRouter();
  const [page, setPage] = useState<'home' | 'proof' | 'history'>('home');
  const [bankOpen, setBankOpen] = useState(true);
  const [records, setRecords] = useState<ProofRecord[]>([]);
  const [kind, setKind] = useState('Rent');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState(todayLabel);
  const [method, setMethod] = useState('Bank transfer');
  const [proofReference, setProofReference] = useState(reference);
  const [notes, setNotes] = useState('');
  const [proof, setProof] = useState<EvidenceFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bankRows =
    accountName && bsb && accountNumber
      ? [
          { label: 'Account name', value: accountName },
          { label: 'BSB', value: bsb },
          { label: 'Account number', value: accountNumber },
          ...(reference ? [{ label: 'Reference', value: reference }] : []),
        ]
      : [];
  const frequency = cycle === 'monthly' ? 'Monthly' : cycle === 'fortnightly' ? 'Fortnightly' : 'Weekly';
  const cycleRent = weeklyRent != null ? cycleAmount(weeklyRent, cycle) : null;

  const title = page === 'proof' ? 'Submit payment proof' : page === 'history' ? 'Payment submissions' : 'Payments';

  return (
    <Screen tab={page === 'home'}>
      {page === 'home' ? <TabHeader kicker="" title="Payments" /> : <TabHeader kicker="" title={title} />}
      {page !== 'home' ? (
        <BackButton inline onPress={() => setPage('home')} />
      ) : null}
      <PropertySwitchBar />

      {page === 'history' ? (
        <Card>
          {records.length === 0 ? <Text style={styles.muted}>No submissions yet</Text> : null}
          {records.map((record) => (
            <View key={record.id} style={styles.detailRow}>
              <Text style={styles.title}>
                {record.kind} · {money(Number(record.amount))}
              </Text>
              <Text style={styles.muted}>
                {record.day} · {record.method}
                {record.reference ? ` · ${record.reference}` : ''}
              </Text>
            </View>
          ))}
          <Text style={styles.muted}>Submitted proofs do not confirm receipt of funds.</Text>
        </Card>
      ) : null}

      {page === 'proof' ? (
        <Card>
          <Text style={styles.fieldLabel}>Payment for</Text>
          <View style={styles.pills}>
            {['Rent', 'Other'].map((item) => (
              <Pressable key={item} accessibilityRole="button" onPress={() => setKind(item)} style={[styles.pill, kind === item && styles.pillOn]}>
                <Text style={[styles.pillText, kind === item && styles.pillTextOn]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.fieldLabel}>Amount paid (AUD)</Text>
          <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.muted} style={styles.input} />
          <Text style={styles.fieldLabel}>Payment date</Text>
          <TextInput value={day} onChangeText={setDay} placeholder="DD/MM/YYYY" placeholderTextColor={colors.muted} style={styles.input} />
          <Text style={styles.fieldLabel}>Payment method</Text>
          <View style={styles.pills}>
            {['Bank transfer', 'BPAY'].map((item) => (
              <Pressable key={item} accessibilityRole="button" onPress={() => setMethod(item)} style={[styles.pill, method === item && styles.pillOn]}>
                <Text style={[styles.pillText, method === item && styles.pillTextOn]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.fieldLabel}>Payment reference</Text>
          <TextInput value={proofReference} onChangeText={setProofReference} style={styles.input} />
          <Button
            label={proof ? proof.fileName : 'Proof of payment'}
            tone="outline"
            onPress={() => {
              setError(null);
              void pickPaymentProof()
                .then((file) => {
                  if (!file) return;
                  if (proofBytes(file) > PROOF_MAX_BYTES) {
                    setError('That file is over 4 MB. Choose a smaller one.');
                    return;
                  }
                  setProof(file);
                })
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not open the file'));
            }}
          />
          <Text style={styles.fieldLabel}>Notes (optional)</Text>
          <TextInput value={notes} onChangeText={setNotes} multiline style={[styles.input, styles.notes]} />
          <Text style={styles.muted}>Submission does not confirm receipt of funds.</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label={busy ? 'Sending proof' : 'Submit'}
            onPress={() => {
              if (busy) return;
              const paid = Number(amount);
              if (!amount.trim() || !Number.isFinite(paid) || paid <= 0) {
                setError('Enter the amount paid.');
                return;
              }
              if (!day.trim()) {
                setError('Enter the payment date.');
                return;
              }
              if (!proof) {
                setError('Choose a photo of the payment.');
                return;
              }
              if (!propertyUuid) {
                setError('This tenancy has no property to attach the proof to.');
                return;
              }
              setBusy(true);
              setError(null);
              const noteLine = notes.trim() ? `Notes: ${notes.trim()}.` : '';
              const referenceLine = proofReference.trim() ? `Reference: ${proofReference.trim()}.` : '';
              return tenantApi
                .createMessage({
                  subject: 'Payment proof',
                  department: 'ACCOUNTING',
                  propertyId: propertyUuid,
                  body: [`Payment for ${kind}.`, `Amount paid: ${money(paid)}.`, `Date: ${day.trim()}.`, `Method: ${method}.`, referenceLine, noteLine, 'Proof is attached.']
                    .filter(Boolean)
                    .join(' '),
                  attachments: [messageAttachment(proof)],
                })
                .then(async () => {
                  setRecords((current) => [
                    {
                      id: `${Date.now()}`,
                      kind,
                      amount: paid.toFixed(2),
                      day: day.trim(),
                      method,
                      reference: proofReference.trim(),
                      notes: notes.trim(),
                      fileName: proof.fileName,
                      submittedAt: formatDisplayDate(new Date()),
                    },
                    ...current,
                  ]);
                  setProof(null);
                  setAmount('');
                  setNotes('');
                  notify('Proof submitted');
                  setPage('history');
                  await refreshAccount();
                })
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not send the payment proof'))
                .finally(() => setBusy(false));
            }}
          />
        </Card>
      ) : null}

      {page === 'home' ? (
        <>
          <Card>
            <Text style={styles.rentLabel}>Current rent</Text>
            {weeklyRent != null ? (
              <Text style={styles.amount}>
                {money(weeklyRent)} <Text style={styles.perWeek}>/ week</Text>
              </Text>
            ) : (
              <Text style={styles.muted}>Rent is unavailable.</Text>
            )}
            {cycleKnown ? (
              <View style={styles.detailRow}>
                <Text style={styles.muted}>Payment frequency</Text>
                <Text style={styles.title}>{frequency}</Text>
              </View>
            ) : null}
            {cycleKnown && weeklyRent != null && cycle !== 'weekly' && cycleRent != null ? (
              <View style={styles.detailRow}>
                <Text style={styles.muted}>{cycle === 'fortnightly' ? 'Rent per fortnight' : 'Rent per month'}</Text>
                <Text style={styles.title}>{money(cycleRent)}</Text>
              </View>
            ) : null}
          </Card>

          <Section title="Payment methods" />
          {bankRows.length === 0 ? (
            <Pressable accessibilityRole="button" onPress={() => router.push(messagePath('Rent payment'))}>
              <Text style={styles.muted}>No payment method is on file for this tenancy.</Text>
              <Text style={styles.centerLinkText}>Contact property manager</Text>
            </Pressable>
          ) : (
            <Card>
              <Pressable accessibilityRole="button" onPress={() => setBankOpen((open) => !open)} style={styles.methodHeader}>
                <Ionicons name="business-outline" size={20} color={colors.green} />
                <Text style={styles.title}>Bank transfer</Text>
                <Ionicons name={bankOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
              </Pressable>
              {bankOpen
                ? bankRows.map((row) => (
                    <Pressable key={row.label} accessibilityRole="button" accessibilityLabel={`Copy ${row.label}`} onPress={() => void copyField(row.value, notify)} style={styles.detailRow}>
                      <Text style={styles.muted}>{row.label}</Text>
                      <Text style={styles.title}>
                        {row.value} <Ionicons name="copy-outline" size={14} color={colors.green} />
                      </Text>
                    </Pressable>
                  ))
                : null}
            </Card>
          )}

          <Button label="Submit payment proof" onPress={() => setPage('proof')} />
          <Card>
            <RowItem icon="document-text-outline" title="Invoices" onPress={() => router.push('/flow/invoices')} />
            <RowItem icon="time-outline" title="Payment submissions" onPress={() => setPage('history')} />
          </Card>
          <Pressable accessibilityRole="button" onPress={() => router.push(messagePath('Rent payment'))} style={styles.centerLink}>
            <Text style={styles.centerLinkText}>Contact property manager</Text>
          </Pressable>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  rentLabel: { color: '#607673', fontSize: 14, fontWeight: '400' },
  rentCard: { backgroundColor: '#f3fbf8' },
  amount: { color: colors.ink, fontSize: 34, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, borderRadius: 30, paddingHorizontal: 12, paddingVertical: 8 },
  pillOn: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { color: '#78857b', fontSize: 12, fontWeight: '600' },
  pillTextOn: { color: '#fff' },
  error: { color: colors.danger, fontSize: 13 },
  perWeek: { color: colors.muted, fontSize: 17, fontWeight: '400' },
  propertyLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  propertyText: { color: colors.ink, fontSize: 13, flex: 1 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 8 },
  methodHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  fieldLabel: { color: colors.ink, fontSize: 14, fontWeight: '700', marginTop: 8 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 15 },
  notes: { minHeight: 80, textAlignVertical: 'top' },
  centerLink: { alignItems: 'center', paddingVertical: 8 },
  centerLinkText: { color: colors.green, fontSize: 14, fontWeight: '700' },
  centerNote: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  flex: { flex: 1, minWidth: 0 },
  badge: { overflow: 'hidden', borderRadius: 18, backgroundColor: '#d6f5e7', color: '#087351', fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4 },
  badgeWarn: { backgroundColor: '#fff0d5', color: '#925000' },
  badgeLate: { backgroundColor: '#ffe5e1', color: '#ae352b' },
});

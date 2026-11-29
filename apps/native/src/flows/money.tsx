import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Linking, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { useState } from 'react';

import { downloadAuthedPdf, isApiFile, ledgerPdfBytes, sharePdf } from '@/src/api/files';
import { useRentArrears } from '@/src/flows/arrears-banner';
import { messagePath } from '@/src/flows/messages';
import { money } from '@/src/demo/model';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { FlowTitle, PropertyChip, SoftNote } from '@/src/ui/flow-frame';
import { BackButton, Button, Card, Notice, Screen } from '@/src/ui/ui';

export function LedgerScreen() {
  const { scenario, ledger, rentPaidTo, property } = useDemo();
  const arrears = useRentArrears();
  const [error, setError] = useState<string | null>(null);
  if (!scenario.ledger) return <Hidden title="Rent ledger" body="No ledger on this account." />;
  const rows = ledger.map((item) => [item.when || 'Undated', item.amount == null ? '—' : money(item.amount), item.detail] as const);
  const paidUp = !arrears || arrears.outstanding <= 0;
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Rent Ledger" badge={paidUp ? 'Paid up' : 'Amount due'} tone={paidUp ? 'green' : 'amber'} />
      <PropertyChip />
      <View style={styles.tiles}>
        <Tile icon={require('../../assets/slice/date.png')} label="Rent paid to" value={rentPaidTo || '—'} hint="" />
        <Tile icon={require('../../assets/slice/money.png')} label="Weekly rent" value={money(property.rent)} hint={property.frequency || ''} />
      </View>
      <SoftNote icon={require('../../assets/slice/info.png')}>
        Rent periods roll forward from your last paid-through date, not the receipt date.
      </SoftNote>
      <Card>
        {rows.length === 0 ? (
          <View style={styles.empty}>
            <Image source={require('../../assets/slice/history.png')} style={styles.emptyIcon} />
            <Text style={styles.title}>No payment history yet</Text>
            <Text style={styles.muted}>Your rent receipts and transaction logs will appear here once recorded.</Text>
          </View>
        ) : null}
        {ledger.map((item) => (
          <View key={item.id} style={styles.between}>
            <View style={styles.flex}>
              <Text style={styles.title}>{item.when || 'Undated'}</Text>
              <Text style={styles.muted}>{item.detail}</Text>
            </View>
            <Text style={styles.title}>{item.amount == null ? '—' : money(item.amount)}</Text>
          </View>
        ))}
      </Card>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label="Download"
        tone="outline"
        disabled={ledger.length === 0}
        onPress={() => {
          if (ledger.length === 0) return;
          setError(null);
          const lines = [
            'Rent ledger',
            property.title,
            `Rent paid to ${rentPaidTo || '—'}`,
            `Weekly rent ${money(property.rent)}`,
            ...rows.map(([date, amount, detail]) => `${date}  ${amount}  ${detail}`),
          ];
          void sharePdf('rent-ledger.pdf', ledgerPdfBytes(lines)).catch((err) =>
            setError(err instanceof Error ? err.message : 'Could not share the ledger'),
          );
        }}
      />
      {ledger.length === 0 ? <Text style={styles.center}>Available after your first payment</Text> : null}
    </Screen>
  );
}

export function RentDetailsScreen() {
  const { property, rentPaidTo, paymentCycle, vacating, scenario } = useDemo();
  const arrears = useRentArrears();
  const paidUp = !arrears || arrears.outstanding <= 0;
  const bond = vacating?.bond;
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Tenancy rent" badge={paidUp ? 'Paid up' : 'Amount due'} tone={paidUp ? 'green' : 'amber'} />
      <PropertyChip />
      <Card>
        <View style={styles.between}>
          <Text style={styles.muted}>Contractual Rent</Text>
          {paidUp ? <Text style={styles.paid}>Paid up</Text> : null}
        </View>
        <Text style={styles.amount}>
          {money(property.rent)}
          <Text style={styles.per}> /{property.frequency?.toLowerCase() === 'weekly' ? 'week' : property.frequency || 'week'}</Text>
        </Text>
        <View style={styles.rule} />
        <Fact label="Rent paid to" value={rentPaidTo || '—'} />
        <Fact label="Payment cycle" value={paymentCycle || '—'} />
        <Fact label="Bond held" value={bond != null && bond > 0 ? money(bond) : '—'} />
      </Card>
      {scenario.ledger ? (
        <SoftNote icon={require('../../assets/slice/accounting.png')}>
          {scenario.trustName} records this rent.
        </SoftNote>
      ) : null}
    </Screen>
  );
}

const DOCUMENT_CATEGORY = { INVOICE: 'maintenance_invoice' } as const;
const LEDGER_TYPE = { RENT: 'RENT' } as const;

export function InvoicesScreen() {
  const router = useRouter();
  const { documents } = useDemo();
  const [error, setError] = useState<string | null>(null);
  const invoices = documents.filter((item) => item.category === DOCUMENT_CATEGORY.INVOICE);
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Tenant invoices" badge={invoices.length ? `${invoices.length} on file` : undefined} tone="amber" />
      <PropertyChip />
      {invoices.length === 0 ? <Notice>No invoices are on this tenancy.</Notice> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {invoices.length > 0 ? (
        <Card>
          <Text style={styles.kicker}>INVOICE ITEMS ({invoices.length})</Text>
          {invoices.map((doc) => (
            <Pressable key={doc.id} accessibilityRole="button" onPress={() => openDocument(doc.url, doc.name, setError)} style={styles.invoice}>
              <Image source={require('../../assets/slice/receipt.png')} style={styles.rowIcon} />
              <View style={styles.flex}>
                <Text style={styles.title}>{doc.name}</Text>
                <Text style={styles.muted}>{doc.uploaded || 'Date not recorded'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          ))}
        </Card>
      ) : null}
      <SoftNote>Invoice files on this tenancy. A balance is shown only when the ledger records one.</SoftNote>
      <Button label="Contact Property Manager" onPress={() => router.push(messagePath('Tenant invoice'))} />
    </Screen>
  );
}

export function ReceiptsScreen() {
  const { scenario, ledger } = useDemo();
  if (!scenario.ledger) return <Hidden title="Rent receipts" body="No receipts on this account." />;
  const receipts = ledger.filter((item) => item.type === LEDGER_TYPE.RENT);
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Rent receipts" />
      <PropertyChip />
      {receipts.length === 0 ? <Notice>No rent lines are on this tenancy yet.</Notice> : null}
      {receipts.map((item) => (
        <Card key={item.id}>
          <View style={styles.between}>
            <View style={styles.rowHead}>
              <Image source={require('../../assets/slice/receipt.png')} style={styles.rowIcon} />
              <View>
                <Text style={styles.title}>{item.detail || 'Rent'}</Text>
                <Text style={styles.muted}>{item.when || 'Undated'} · Rent</Text>
              </View>
            </View>
            <Text style={styles.title}>{item.amount == null ? '—' : money(item.amount)}</Text>
          </View>
        </Card>
      ))}
      <SoftNote icon={require('../../assets/slice/trust.png')}>
        Official trust receipts are issued once funds clear.
      </SoftNote>
    </Screen>
  );
}

function openDocument(url: string, name: string, setError: (message: string | null) => void) {
  setError(null);
  if (!url) {
    setError('This document has no file.');
    return;
  }
  const fileName = `${name.replace(/[^\w.-]+/g, '-') || 'document'}.pdf`;
  if (isApiFile(url)) {
    void downloadAuthedPdf(url, fileName).catch((err) => setError(err instanceof Error ? err.message : 'Could not open this file'));
    return;
  }
  void Linking.openURL(url).catch(() => setError('Could not open this file'));
}

function Hidden({ title, body }: { title: string; body: string }) {
  return (
    <Screen>
      <BackButton />
      <Text style={styles.h2}>{title}</Text>
      <Notice>{body}</Notice>
    </Screen>
  );
}

function Tile({ icon, label, value, hint }: { icon: ImageSourcePropType; label: string; value: string; hint: string }) {
  return (
    <View style={styles.tile}>
      <Image source={icon} style={styles.rowIcon} />
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.title}>{value}</Text>
      {hint ? <Text style={styles.muted}>{hint}</Text> : null}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.between}>
      <Text style={styles.title}>{label}</Text>
      <Text style={styles.body}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h2: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  kicker: { color: colors.green, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  body: { color: colors.ink, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  amount: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  per: { color: colors.muted, fontSize: 16, fontWeight: '600' },
  paid: { color: colors.greenDark, backgroundColor: '#e5f6ee', overflow: 'hidden', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12, fontWeight: '700' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 8 },
  flex: { flex: 1 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, gap: 6 },
  rowIcon: { width: 22, height: 22 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 18 },
  emptyIcon: { width: 36, height: 36 },
  center: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  rule: { height: 1, backgroundColor: colors.line },
  invoice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  error: { color: colors.danger, fontSize: 13 },
});

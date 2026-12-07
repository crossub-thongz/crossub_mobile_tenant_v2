import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { LEASE_DOCUMENTS } from '@/src/demo/tenancy-notices';
import { useDemo } from '@/src/demo/store';
import { Kicker, MetaRow, PageTitle, Panel, PropertyCard, SoftNote } from '@/src/ui/slice-layout';
import { BackButton, Button, Screen } from '@/src/ui/ui';

export default function LeaseDocumentScreen() {
  const router = useRouter();
  const { property } = useDemo();
  const { id } = useLocalSearchParams<{ id: string }>();
  const docId = Array.isArray(id) ? id[0] : id;
  const doc = LEASE_DOCUMENTS.find((item) => item.id === docId);

  if (!doc) {
    return (
      <Screen>
        <BackButton fallback="/lease" />
        <Text style={styles.body}>Document not found.</Text>
      </Screen>
    );
  }

  if (doc.id === 'condition') {
    return (
      <Screen>
        <BackButton fallback="/lease" />
        <PageTitle title="Incoming condition report" />
        <Kicker>Lease document</Kicker>
        <PropertyCard address={property.title} />
        <Text style={styles.uploaded}>Uploaded {doc.uploaded}</Text>
        <Panel>
          <Text style={styles.body}>Rooms recorded at the start of the tenancy. Your acknowledgement confirms you received this version. It is not agreement with every line.</Text>
          <Button label="Acknowledge receipt" onPress={() => router.push('/flow/entry')} />
        </Panel>
        <SoftNote>The signed file opens from a short-lived link once the tenant account is connected. This screen shows the record, not the PDF.</SoftNote>
      </Screen>
    );
  }

  if (doc.id === 'notice') {
    return (
      <Screen>
        <BackButton fallback="/lease" />
        <PageTitle title="Notice of rent review" />
        <Kicker>Lease document</Kicker>
        <Text style={styles.uploaded}>Uploaded {doc.uploaded}</Text>
        <Panel>
          <MetaRow label="Proposed rent" value="$1,260 / weekly" />
          <MetaRow label="Effective date" value="15 Dec 2026" />
          <Text style={styles.body}>Respond from the rent review screen. Accepting here does not sign a new lease.</Text>
          <Button label="Go to rent review" glyph="arrow" onPress={() => router.push('/rent-review')} />
        </Panel>
        <SoftNote>The signed file opens from a short-lived link once the tenant account is connected. This screen shows the record, not the PDF.</SoftNote>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackButton fallback="/lease" />
      <Kicker>Lease document</Kicker>
      <PageTitle title={doc.name} />
      <Text style={styles.uploaded}>Uploaded {doc.uploaded}</Text>
      <Panel>
        <Text style={styles.body}>{doc.body}</Text>
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  uploaded: { color: '#607068', fontSize: 14 },
  body: { color: '#17324a', fontSize: 15, lineHeight: 22 },
});

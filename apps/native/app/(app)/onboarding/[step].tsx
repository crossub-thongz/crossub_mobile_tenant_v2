import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { downloadAuthedPdf } from '@/src/api/files';
import { pickEvidence } from '@/src/api/pick-evidence';
import { useAuth } from '@/src/auth/auth-context';
import { ONBOARDING_STEPS } from '@/src/demo/applications';
import { KeyCollectionForm } from '@/src/flows/key-collection';
import { money } from '@/src/demo/model';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { SliceIcon } from '@/src/ui/slice';
import { Kicker, PageTitle, Panel, PropertyCard, SoftNote } from '@/src/ui/slice-layout';
import { BackButton, Button, Notice, Screen } from '@/src/ui/ui';

export default function OnboardingStepScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { step } = useLocalSearchParams<{ step: string }>();
  const stepId = Array.isArray(step) ? step[0] : step;
  const item = ONBOARDING_STEPS.find((entry) => entry.id === stepId);
  const { onboarding, onboardingProofs, onboardingAmounts, uploadOnboardingProof, confirmOnboarding, property } = useDemo();
  const proofName = item ? onboardingProofs[item.id] ?? '' : '';
  const [error, setError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [signed, setSigned] = useState(false);
  const amount = item ? onboardingAmounts[item.id] : undefined;

  if (!item) {
    return (
      <Screen>
        <BackButton fallback="/onboarding" />
        <Text style={styles.body}>This step is not on the checklist.</Text>
      </Screen>
    );
  }

  const status = onboarding[item.id];
  const waiting = status !== 'completed';

  return (
    <Screen>
      <BackButton fallback="/onboarding" />
      <PageTitle title={item.title} subtitle={item.description} trailing={item.id === 'deposit' && waiting ? <Kicker>Step 1 · Awaiting proof</Kicker> : undefined} />
      {item.id !== 'bond' ? <PropertyCard address={property.title} status={status === 'completed' ? 'Completed' : 'Not started'} /> : null}

      {item.id === 'deposit' || item.id === 'bond' ? (
        <Panel>
          <Text style={styles.kicker}>{item.id === 'deposit' ? 'Holding deposit amount' : 'Amount'}</Text>
          <Text style={styles.amount}>{amount ? money(amount) : 'Amount on the tenancy'}</Text>
          <SoftNote>
            {item.id === 'deposit'
              ? 'Pay this to the account your agent gives you, then upload the receipt. CROSSUB confirms it on the tenancy.'
              : 'Pay this to the account your agent gives you, then upload the receipt. CROSSUB confirms it on the tenancy.'}
          </SoftNote>
        </Panel>
      ) : null}

      {item.id === 'bond' ? (
        <SoftNote>The deposit holds the property. The bond is the security amount, usually lodged with the rental bond authority.</SoftNote>
      ) : null}

      {item.id === 'lease_signing' ? (
        <>
          <Panel>
            <View style={styles.docHead}>
              <SliceIcon name="agreementDoc" size={28} />
              <Text style={styles.docTitle}>Residential tenancy agreement</Text>
            </View>
            <Text style={styles.body}>Read the residential tenancy agreement and confirm you accept it.</Text>
            {downloadError ? <Text style={styles.error}>{downloadError}</Text> : null}
            <Button
              label="Download tenancy agreement"
              tone="outline"
              glyph="download"
              onPress={() => {
                setDownloadError(null);
                void downloadAuthedPdf('/api/v1/tenant/leasing/onboarding/agreement.pdf', 'tenancy-agreement.pdf').catch((err) =>
                  setDownloadError(err instanceof Error ? err.message : 'Could not download the agreement'),
                );
              }}
            />
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: signed || status === 'completed' }} onPress={() => setSigned((value) => !value)} style={styles.check}>
              <SliceIcon name="tick" size={18} />
              <Text style={styles.checkText}>I have signed the agreement</Text>
            </Pressable>
            <Text style={styles.caption}>Confirms you have reviewed and signed the agreement.</Text>
            <Button
              label={status === 'completed' ? 'Signing recorded' : 'I have signed the agreement'}
              glyph="tick"
              glyphColor="#ffffff"
              onPress={() => confirmOnboarding('lease_signing')}
            />
          </Panel>
          <SoftNote>Download the agreement to review all terms before confirming you have signed. Your property manager will be notified.</SoftNote>
        </>
      ) : null}

      {item.id === 'key_pickup' ? (
        <>
          <Text style={styles.body}>Confirm when and where you will collect the keys, and add a photo of the handover.</Text>
          <KeyCollectionForm />
          <SoftNote>Saved to your tenancy timeline once submitted.</SoftNote>
        </>
      ) : null}

      {item.id === 'account_setup' ? (
        <>
          <Panel>
            <View style={styles.docHead}>
              <SliceIcon name="email" size={22} />
              <Text style={styles.docTitle}>Sign-in email</Text>
            </View>
            <Text style={styles.email}>{user?.email || 'Not on this account'}</Text>
            <Text style={styles.body}>Confirm the email on this tenancy is the one you will use to sign in.</Text>
            <Button label="Confirm email" onPress={() => confirmOnboarding('account_setup')} />
          </Panel>
          <SoftNote>Your sign-in email links your account to this tenancy so you won't miss notices.</SoftNote>
        </>
      ) : null}

      {item.id === 'ingoing_report' ? (
        <>
          <Panel>
            <View style={styles.docHead}>
              <SliceIcon name="report" size={28} />
              <Text style={styles.docTitle}>Waiting for your agent to send</Text>
            </View>
            <Text style={styles.body}>Confirm the ingoing condition report section by section once your agent sends it.</Text>
          </Panel>
          <Panel>
            <Text style={styles.docTitle}>How it works</Text>
            <Text style={styles.body}>1. Receive the report from your agent</Text>
            <Text style={styles.body}>2. Check each room and photo note</Text>
            <Text style={styles.body}>3. Confirm sections in the app</Text>
          </Panel>
          <Button label="Message your property manager" glyph="messageSmall" onPress={() => router.push('/flow/new-message?subject=Ingoing%20report')} />
          <Button label="Open entry condition report" tone="outline" onPress={() => router.push('/flow/entry')} />
          <SoftNote>You'll get a notification as soon as the report is ready for your confirmation.</SoftNote>
        </>
      ) : null}

      {item.kind === 'upload' ? (
        <View style={styles.upload}>
          {proofName ? <Text style={styles.body}>Uploaded {proofName}</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label={status === 'pending' ? 'Upload proof' : 'Replace proof'}
            glyph="upload"
            onPress={() => {
              void pickEvidence()
                .then((file) => {
                  if (!file) return;
                  setError(uploadOnboardingProof(item.id, file));
                })
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not open the photo library'));
            }}
          />
          <Text style={styles.caption}>Photo or PDF receipt · Verified by leasing</Text>
          {status === 'uploaded' ? <Notice>Proof uploaded.</Notice> : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: { color: '#8aa097', fontSize: 12, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  amount: { color: '#17324a', fontSize: 34, fontWeight: '800', letterSpacing: -0.6 },
  body: { color: '#607068', fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 13 },
  docHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  docTitle: { flex: 1, color: '#17324a', fontSize: 16, fontWeight: '700' },
  caption: { color: '#7b8b84', fontSize: 13, textAlign: 'center' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkText: { color: '#17324a', fontSize: 15, fontWeight: '700' },
  email: { color: '#17324a', fontSize: 18, fontWeight: '700' },
  upload: { gap: 8 },
});

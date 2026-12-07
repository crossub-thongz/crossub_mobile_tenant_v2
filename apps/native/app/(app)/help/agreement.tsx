import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  acceptSystemAccessAgreement,
  systemAccessAgreement,
  systemAccessAgreementStatus,
  type SystemAccessAgreementView,
} from '@/src/api/auth';
import { refreshStoredSession } from '@/src/api/client';
import { useAuth } from '@/src/auth/auth-context';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { Kicker, PageTitle, PropertyCard } from '@/src/ui/slice-layout';
import { BackButton, Button, Card, Field, Input, Notice, Screen } from '@/src/ui/ui';

export default function AgreementScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { refreshAccount, notify, property } = useDemo();
  const [agreement, setAgreement] = useState<SystemAccessAgreementView | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
    if (fullName) setSignerName(fullName);
  }, [user?.firstName, user?.lastName]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [status, view] = await Promise.all([systemAccessAgreementStatus(), systemAccessAgreement()]);
        if (cancelled) return;
        setAccepted(Boolean(status.accepted));
        setAgreement(view);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load the system access agreement.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onAccept = async () => {
    if (!signerName.trim()) {
      setError('Enter your full legal name.');
      return;
    }
    if (!agreed) {
      setError('You must confirm that you have read and agree to the agreement.');
      return;
    }
    setError(null);
    try {
      await acceptSystemAccessAgreement(signerName);
      const refreshed = await refreshStoredSession();
      if (!refreshed) {
        setError('Agreement accepted. Sign in again to continue.');
        return;
      }
      await refreshAccount();
      notify('Agreement accepted.');
      router.replace('/(app)/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record your agreement.');
    }
  };

  return (
    <Screen>
      <BackButton fallback="/(app)/(tabs)" />
      <PageTitle title="System access agreement" />
      <Kicker>Required before you rely on the portal</Kicker>
      <PropertyCard address={property.title} />
      {loading ? <ActivityIndicator color={colors.green} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {accepted ? <Notice>You have already accepted the system access agreement.</Notice> : null}
      {!loading && !accepted ? (
        <>
          <Text style={styles.body}>
            Before using the CROSSUB tenant portal, you must read and accept the system access agreement. Your signed acceptance will be stored for compliance.
          </Text>
          {agreement ? (
            <Card>
              <View style={styles.docRow}>
                <Ionicons name="document-text-outline" size={22} color={colors.green} />
                <View style={styles.flex}>
                  <Text style={styles.item}>{agreement.title}</Text>
                  <Text style={styles.body}>Version {agreement.version}</Text>
                  <Text style={styles.fileName}>{agreement.fileName.replaceAll('_', '_\u200b')}</Text>
                </View>
              </View>
              <Button
                label="Open agreement document"
                tone="outline"
                icon="eye-outline"
                onPress={() => router.push('/help/agreement-document')}
              />
            </Card>
          ) : null}
          <Field label="Full legal name">
            <Input
              value={signerName}
              onChangeText={setSignerName}
              placeholder="As it appears on your ID"
              autoComplete="name"
              autoCapitalize="words"
            />
          </Field>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreed }}
            onPress={() => setAgreed((value) => !value)}
            style={styles.check}
          >
            <Ionicons name={agreed ? 'checkbox' : 'square-outline'} size={22} color={agreed ? colors.green : colors.muted} />
            <Text style={styles.checkText}>I have read the system access agreement and agree to be bound by its terms.</Text>
          </Pressable>
          <Button label="Accept and continue" onPress={onAccept} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: { color: colors.green, fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  title: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  item: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  fileName: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  error: { color: colors.danger, fontSize: 13 },
  docRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  flex: { flex: 1, gap: 4 },
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: '#fff', borderRadius: 16, padding: 14 },
  checkText: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 20 },
});

import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { tenantApi } from '@/src/api/tenant';
import { useAuth } from '@/src/auth/auth-context';
import { colors } from '@/src/theme';
import { Card, RowItem, Screen, Section, TabHeader } from '@/src/ui/ui';

function displayName(first: string | null | undefined, last: string | null | undefined): string {
  const name = [first, last].map((part) => part?.trim()).filter(Boolean).join(' ');
  return name || 'Name not recorded';
}

export default function ProfileScreen() {
  const router = useRouter();
  const { email, user, logout } = useAuth();
  const [name, setName] = useState(displayName(user?.firstName, user?.lastName));
  const [accountEmail, setAccountEmail] = useState(email || '');

  useEffect(() => {
    let cancelled = false;
    void tenantApi
      .profile()
      .then((profile) => {
        if (cancelled) return;
        setName(displayName(profile.firstName, profile.lastName));
        if (profile.email?.trim()) setAccountEmail(profile.email.trim());
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Screen tab>
      <TabHeader kicker="" title="My tenancy" />
      <Card onPress={() => router.push('/flow/personal')}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.muted}>{accountEmail || 'No email on this account'}</Text>
      </Card>

      <Section title="My tenancy" />
      <Card>
        <RowItem icon="home-outline" title="My properties" subtitle="Current and previous tenancies" onPress={() => router.push('/flow/properties')} />
        <RowItem icon="document-text-outline" title="Tenancy details" subtitle="Lease dates and rent" onPress={() => router.push('/flow/tenancy')} />
        <RowItem icon="folder-outline" title="Documents" subtitle="Lease, reports and notices" onPress={() => router.push('/flow/documents')} />
        <RowItem icon="people-outline" title="Household members" subtitle="Names and roles" onPress={() => router.push('/flow/household')} />
      </Card>

      <Section title="Account & preferences" />
      <Card>
        <RowItem icon="person-outline" title="Personal information" subtitle="Request a correction" onPress={() => router.push('/flow/personal')} />
        <RowItem icon="notifications-outline" title="Notifications" subtitle="Choose your update preferences" onPress={() => router.push('/flow/notification-settings')} />
        <RowItem icon="shield-outline" title="Privacy & security" subtitle="Password and biometric login" onPress={() => router.push('/flow/security')} />
        <RowItem icon="information-circle-outline" title="Help & support" subtitle="Get in touch" onPress={() => router.push('/help')} />
      </Card>

      <Pressable
        accessibilityRole="button"
        onPress={() => logout()}
        style={({ pressed }) => [styles.signOut, pressed && styles.signOutPressed]}
      >
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  signOut: {
    marginTop: 8,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  signOutPressed: { backgroundColor: '#fde8ea' },
  signOutText: { color: colors.danger, fontSize: 15, fontWeight: '700' },
});

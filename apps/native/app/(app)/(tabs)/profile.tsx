import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tenantApi } from '@/src/api/tenant';
import { useAuth } from '@/src/auth/auth-context';
import { useDemo } from '@/src/demo/store';
import { messagePath } from '@/src/flows/messages';
import { colors } from '@/src/theme';
import { PropertySwitchBar } from '@/src/ui/property-switch-bar';
import { Card, RowItem, Screen, Section, TabHeader } from '@/src/ui/ui';

function displayName(first: string | null | undefined, last: string | null | undefined): string {
  const name = [first, last].map((part) => part?.trim()).filter(Boolean).join(' ');
  return name || 'Name not recorded';
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter((part) => part && !/^not$/i.test(part) && !/^recorded$/i.test(part) && !/^name$/i.test(part));
  const letters = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '');
  return letters.join('') || '?';
}

export default function ProfileScreen() {
  const router = useRouter();
  const { email, user, logout } = useAuth();
  const { tenancies, selectedTenancyId, selectTenancy } = useDemo();
  const [name, setName] = useState(displayName(user?.firstName, user?.lastName));
  const [accountEmail, setAccountEmail] = useState(email || '');
  const current = tenancies.filter((item) => item.current);
  const shown = current.find((item) => item.id === selectedTenancyId) ?? current[0] ?? null;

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

  useEffect(() => {
    if (shown && shown.id !== selectedTenancyId) selectTenancy(shown.id);
  }, [shown, selectedTenancyId, selectTenancy]);

  return (
    <Screen tab>
      <TabHeader kicker="" title="Profile" />
      {current.length > 0 ? <PropertySwitchBar /> : <Text style={styles.none}>No current property on this account.</Text>}

      <Card onPress={() => router.push('/flow/personal')}>
        <View style={styles.identity}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(name)}</Text>
          </View>
          <View style={styles.where}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.muted}>{accountEmail || 'No email on this account'}</Text>
          </View>
        </View>
      </Card>

      <Card>
        <RowItem
          icon="home-outline"
          title="My properties"
          subtitle={current.length > 0 ? `${current.length} current` : tenancies.length > 0 ? 'Previous tenancies' : 'None on this account'}
          onPress={() => router.push('/flow/properties')}
        />
      </Card>

      {shown ? (
        <>
          <Section title="My tenancy" />
          <Card>
            <RowItem icon="document-text-outline" title="Tenancy details" subtitle="Lease dates and rent" onPress={() => router.push('/flow/tenancy')} />
            <RowItem icon="people-outline" title="Household members" subtitle="Names and roles" onPress={() => router.push('/flow/household')} />
            <RowItem icon="folder-outline" title="Documents" subtitle="Lease, reports and notices" onPress={() => router.push('/flow/documents')} />
          </Card>
        </>
      ) : null}

      <Section title="Account settings" />
      <Card>
        <RowItem icon="notifications-outline" title="Notification preferences" subtitle="Updates for this device" onPress={() => router.push('/flow/notification-settings')} />
        <RowItem icon="shield-outline" title="Privacy & security" subtitle="Password and signed-in devices" onPress={() => router.push('/flow/security')} />
      </Card>

      <Section title="Support" />
      <Card>
        {shown ? (
          <RowItem icon="chatbubble-outline" title="Contact property manager" subtitle="For this property" onPress={() => router.push(messagePath('Message your property manager'))} />
        ) : null}
        <RowItem icon="help-circle-outline" title="Help centre" subtitle="FAQ, tutorial and policies" onPress={() => router.push('/help')} />
        <RowItem icon="information-circle-outline" title="About Crossub" onPress={() => router.push('/help/about')} />
      </Card>

      <Pressable accessibilityRole="button" onPress={() => logout()} style={({ pressed }) => [styles.signOut, pressed && styles.signOutPressed]}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>

    </Screen>
  );
}

const styles = StyleSheet.create({
  context: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d6eae3',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  homeIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#edf7f3', alignItems: 'center', justifyContent: 'center' },
  where: { flex: 1, minWidth: 0 },
  street: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  locality: { color: colors.muted, fontSize: 12, marginTop: 2 },
  tag: { color: '#09654f', backgroundColor: '#dcf5ec', overflow: 'hidden', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, fontWeight: '700' },
  none: { color: colors.muted, fontSize: 13 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#0d9974', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  name: { color: colors.ink, fontSize: 17, fontWeight: '700' },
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
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#092f4166' },
  sheet: { backgroundColor: '#f4fbf8', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 3, backgroundColor: '#d6e3df', marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  group: { color: '#61817c', fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: 'transparent', marginBottom: 3 },
  placeOn: { backgroundColor: '#edf9f4', borderColor: '#91d8bf' },
  placeOnText: { color: '#066f56' },
  placeIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#edf7f3', alignItems: 'center', justifyContent: 'center' },
  check: { color: '#066f56', fontSize: 16, fontWeight: '700' },
  sheetLink: { alignItems: 'center', paddingVertical: 8, marginTop: 6 },
  sheetLinkText: { color: '#08795e', fontSize: 14, fontWeight: '700' },
});

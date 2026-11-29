import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Image, Linking, Pressable, Share, StyleSheet, Switch, Text, View, type ImageSourcePropType } from 'react-native';

import { downloadAuthedPdf, isApiFile } from '@/src/api/files';
import { sameProperty, type LiveDocument, type LiveInspection } from '@/src/api/load-account';
import { changePassword } from '@/src/api/auth';
import { tenantApi } from '@/src/api/tenant';
import { BIOMETRIC_NOT_ENROLLED, deviceLockEnabled, disableDeviceLock, enableDeviceLock, openBiometricSettings } from '@/src/auth/device-lock';
import { NOTICE_TYPE_LABEL, loadNoticePrefs, saveNoticePref, type NoticeTypeId } from '@/src/notifications/preferences';
import { formatDisplayDateTime } from '@/src/api/dates';
import { money } from '@/src/demo/model';
import { useAuth } from '@/src/auth/auth-context';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { messagePath } from '@/src/flows/messages';
import { FlowTitle, PropertyChip, SoftNote } from '@/src/ui/flow-frame';
import { BackButton, Button, Card, Field, Input, Notice, Screen } from '@/src/ui/ui';

export function PropertiesScreen() {
  const router = useRouter();
  const { tenancies, current, selectedTenancyId, selectTenancy } = useDemo();
  const active = tenancies.filter((item) => item.current);
  const previous = tenancies.filter((item) => !item.current);
  const showing =
    tenancies.find((item) => item.id === selectedTenancyId)?.id ??
    tenancies.find((item) => item.status === 'ACTIVE')?.id ??
    tenancies.find((item) => item.current)?.id ??
    tenancies[0]?.id;
  function choose(id: string) {
    selectTenancy(id);
    if (router.canGoBack()) router.back();
  }
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="My properties" />
      {tenancies.length === 0 ? <Notice>No properties are on this account.</Notice> : null}
      {active.length > 0 ? <Text style={styles.kicker}>CURRENT</Text> : null}
      {active.map((item) => (
        <PropertyCard key={item.id} item={item} selected={showing === item.id} onPress={() => choose(item.id)} />
      ))}
      {previous.length > 0 ? <Text style={styles.kicker}>PREVIOUS</Text> : null}
      {previous.map((item) => (
        <PropertyCard key={item.id} item={item} selected={showing === item.id} previous onPress={() => choose(item.id)} />
      ))}
      {!current && tenancies.length > 0 ? <Notice>This tenancy has ended.</Notice> : null}
      <Text style={styles.center}>Missing a tenancy?</Text>
      <Button label="Contact property manager" tone="outline" onPress={() => router.push(messagePath('Missing a tenancy'))} />
    </Screen>
  );
}

export function TenancyScreen() {
  const router = useRouter();
  const { property, scenario, current, paymentReference, vacating, terminationMoveOut, rentReview } = useDemo();
  const vacate = vacating?.vacateDate || terminationMoveOut;
  const period = [property.start, property.end].filter(Boolean).join(' – ');
  const reviewLabel = rentReview ? 'Open the notice for this property' : 'No notice is on this tenancy yet';
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Tenancy details" badge={current ? 'Active' : 'Ended'} tone={current ? 'green' : 'amber'} />
      <PropertyChip />
      <Card>
        <View style={styles.between}>
          <Text style={styles.kicker}>RENT & PAYMENT</Text>
          {paymentReference ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Share payment reference"
              onPress={() => void Share.share({ message: paymentReference })}
              style={styles.ref}
            >
              <Text style={styles.refLabel}>Payment reference</Text>
              <Text style={styles.refValue}>{paymentReference}</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.amount}>
          {property.rent > 0 ? money(property.rent) : '—'}
          <Text style={styles.per}> /{property.frequency?.toLowerCase() === 'weekly' ? 'weekly' : property.frequency?.toLowerCase() || 'week'}</Text>
        </Text>
        <View style={styles.rule} />
        <Fact label="Type" value={property.type || scenario.team} />
        <Fact label="Lease period" value={period || '—'} />
        {vacate ? <Fact label="Vacate" value={vacate} /> : null}
        <Fact label="Parking & storage" value={property.extras || 'Not included'} />
        <Fact label="Managed by" value={scenario.team} />
      </Card>
      <SoftNote icon={require('../../assets/slice2/info.png')}>
        Lease dates, rent and property records are changed by the agency. A correction request goes through inbox and does not rewrite signed documents.
      </SoftNote>
      <Card onPress={() => router.push('/rent-review')}>
        <View style={styles.docRow}>
          <Ionicons name="trending-up-outline" size={22} color={colors.greenDark} />
          <View style={styles.flex}>
            <Text style={styles.title}>Rent review</Text>
            <Text style={styles.muted}>{reviewLabel}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </View>
      </Card>
      <Card onPress={() => router.push('/flow/agreement')}>
        <View style={styles.docRow}>
          <Ionicons name="document-text-outline" size={22} color={colors.greenDark} />
          <View style={styles.flex}>
            <Text style={styles.title}>Residential tenancy agreement</Text>
            <Text style={styles.muted}>Lease dates, rent and the signed file</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </View>
      </Card>
      <Button label="Lease documents" onPress={() => router.push('/flow/lease')} />
      <Button label="Request a correction" tone="outline" onPress={() => router.push(messagePath(`Request a correction — ${property.title}`))} />
    </Screen>
  );
}

export function AgreementScreen() {
  const demo = useDemo();
  const { property, scenario, current } = demo;
  const period = [property.start, property.end].filter(Boolean).join(' – ');
  const lease = documentsForProperty(demo.documents, demo.inspections, demo.propertyUuid, property.title).find(
    (item) => item.category === 'lease' || item.category === 'management_agreement',
  );
  const [error, setError] = useState<string | null>(null);
  const frequency = property.frequency?.toLowerCase() === 'weekly' ? 'week' : property.frequency?.toLowerCase() || 'week';
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Residential tenancy agreement" badge={current ? 'Active' : 'Ended'} tone={current ? 'green' : 'amber'} />
      <Text style={styles.kicker}>LEASE DOCUMENT</Text>
      <PropertyChip />
      <Card>
        <View style={styles.split}>
          <View style={styles.flex}>
            <Text style={styles.rentLine} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {property.rent > 0 ? money(property.rent) : '—'}
              {property.rent > 0 ? <Text style={styles.per}> /{frequency}</Text> : null}
            </Text>
            <Text style={styles.kicker}>WEEKLY RENT</Text>
          </View>
          <View style={styles.term}>
            <Text style={styles.rentLine} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {property.type || '—'}
            </Text>
            <Text style={styles.kicker}>TERM</Text>
          </View>
        </View>
        <View style={styles.rule} />
        <Fact label="Lease period" value={period || '—'} />
        <Fact label="Inclusions" value={property.extras || 'Not included'} />
        <Fact label="Held by" value={scenario.team} />
        {lease?.url ? (
          <Button label="View signed PDF" tone="outline" icon="eye-outline" onPress={() => openDocument(lease.url, 'Residential tenancy agreement', setError)} />
        ) : (
          <Text style={styles.muted}>No signed agreement file is on this tenancy yet.</Text>
        )}
      </Card>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <SoftNote symbol="lock-closed-outline">
        For your security, the signed PDF opens through a short-lived link.
      </SoftNote>
    </Screen>
  );
}

export function LeaseScreen() {
  const router = useRouter();
  const demo = useDemo();
  const { property, current, rentReview } = demo;
  const period = [property.start, property.end].filter(Boolean).join(' – ');
  const rows = documentsForProperty(demo.documents, demo.inspections, demo.propertyUuid, property.title);
  const leaseDocs = rows.filter((item) => item.category === 'lease' || item.category === 'management_agreement');
  const other = rows.filter((item) => item.category !== 'lease' && item.category !== 'management_agreement');
  const [error, setError] = useState<string | null>(null);
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="My lease" badge={current ? 'Active' : 'Ended'} tone={current ? 'green' : 'amber'} />
      <PropertyChip />
      <Card>
        <Text style={styles.amount}>
          {property.rent > 0 ? money(property.rent) : '—'}
          <Text style={styles.per}> /{property.frequency?.toLowerCase() === 'weekly' ? 'week' : property.frequency?.toLowerCase() || 'week'}</Text>
        </Text>
        {period ? (
          <View style={styles.docRow}>
            <Image source={require('../../assets/slice2/date.png')} style={styles.icon} />
            <Text style={styles.title}>{period}</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/flow/tenancy')}>
              <Text style={styles.link}>Details ›</Text>
            </Pressable>
          </View>
        ) : null}
      </Card>
      <Text style={styles.kicker}>KEY DOCUMENTS</Text>
      <Card>
        {leaseDocs.length === 0 && !rentReview ? <Text style={styles.muted}>No lease file is on this tenancy yet.</Text> : null}
        {leaseDocs.map((doc) => (
          <DocRow key={doc.id} name={doc.title} meta={[doc.uploaded, 'PDF'].filter(Boolean).join(' · ')} icon={docIcon(doc.category, doc.title)} onPress={() => openDocument(doc.url, doc.title, setError)} />
        ))}
        {rentReview ? (
          <DocRow
            name="Notice of rent increase"
            meta="Rent adjustment · PDF"
            icon={require('../../assets/slice2/rent-notice.png')}
            onPress={() => {
              setError(null);
              void downloadAuthedPdf(`/api/v1/tenant/rent-reviews/${rentReview.id}/notice-of-rent-increase.pdf`, 'notice-of-rent-increase.pdf').catch((err) =>
                setError(err instanceof Error ? err.message : 'Could not download the notice'),
              );
            }}
          />
        ) : null}
      </Card>
      {other.length > 0 ? <Text style={styles.kicker}>DOCUMENTS</Text> : null}
      {other.length > 0 ? (
        <Card>
          {other.map((doc) => (
            <DocRow key={doc.id} name={doc.title} meta={[doc.uploaded, 'PDF'].filter(Boolean).join(' · ')} icon={docIcon(doc.category, doc.title)} onPress={() => openDocument(doc.url, doc.title, setError)} />
          ))}
        </Card>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Screen>
  );
}

export function DocumentsScreen() {
  const demo = useDemo();
  const [error, setError] = useState<string | null>(null);
  const documents = documentsForProperty(demo.documents, demo.inspections, demo.propertyUuid, demo.property.title);
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Documents" />
      <PropertyChip />
      {documents.length === 0 ? <Notice>No documents are on this tenancy yet.</Notice> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {documents.map((doc) => (
        <Card key={doc.id} onPress={() => openDocument(doc.url, doc.title, setError)}>
          <DocRow name={doc.title} meta={[doc.uploaded, 'PDF'].filter(Boolean).join(' · ')} icon={docIcon(doc.category, doc.title)} />
        </Card>
      ))}
      <SoftNote symbol="lock-closed-outline">
        Files open through a short-lived authorised link. They are not stored at a public address.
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

const HOUSEHOLD_ROLE = {
  PRIMARY_TENANT: 'Primary tenant',
  CO_TENANT: 'Co-tenant',
  OCCUPANT: 'Occupant',
  GUARANTOR: 'Guarantor',
} as const;

export function HouseholdScreen() {
  const [members, setMembers] = useState<Awaited<ReturnType<typeof tenantApi.household>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void tenantApi
      .household()
      .then((rows) => {
        if (!cancelled) setMembers(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load household members');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const router = useRouter();
  const count = members?.length ?? 0;
  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Household members" />
      <PropertyChip />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {members && count === 0 ? <Notice>No household members are recorded on this tenancy.</Notice> : null}
      {count > 0 ? <Text style={styles.kicker}>{count} {count === 1 ? 'MEMBER' : 'MEMBERS'}</Text> : null}
      {members?.map((member) => {
        const name = member.name || 'Name not recorded';
        return (
          <Card key={member.id}>
            <View style={styles.docRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials(name)}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.title}>{name}{member.isSelf ? ' (you)' : ''}</Text>
                <Text style={styles.muted}>{member.role === 'PRIMARY_TENANT' ? 'Tenant · Primary contact' : HOUSEHOLD_ROLE[member.role]}</Text>
              </View>
              {member.isSelf ? <Text style={styles.chevron}>›</Text> : <Ionicons name="lock-closed-outline" size={20} color={colors.ink} style={styles.lock} />}
            </View>
          </Card>
        );
      })}
      <SoftNote symbol="lock-closed-outline">
        For privacy, other members’ email and phone details are hidden.
      </SoftNote>
      <Text style={styles.center}>Need to add or remove a housemate?</Text>
      <Button label="Request a household update" tone="outline" onPress={() => router.push('/flow/new-message?subject=Household%20update')} />
    </Screen>
  );
}

export function PersonalScreen() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof tenantApi.profile>> | null>(null);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const saveScale = useRef(new Animated.Value(1)).current;
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimer.current) clearTimeout(savedTimer.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void tenantApi
      .profile()
      .then((next) => {
        if (cancelled) return;
        setProfile(next);
        setPhone(next.phone ?? '');
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this profile');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const name = [profile?.firstName ?? user?.firstName, profile?.lastName ?? user?.lastName].filter(Boolean).join(' ');
  const email = profile?.email || user?.email || '';

  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Personal information" />
      <Text style={styles.muted}>Manage your contact details for tenancy updates.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Card>
        <View style={styles.nameBox}>
          <View style={styles.between}>
            <Text style={styles.kicker}>LEGAL NAME</Text>
            <View style={styles.readonly}>
              <Ionicons name="lock-closed-outline" size={14} color={colors.muted} />
              <Text style={styles.readonlyText}>Read only</Text>
            </View>
          </View>
          <Text style={styles.amountSm}>{name || 'Not on this account'}</Text>
          <Text style={styles.muted}>A legal-name change is a request to the agency.</Text>
        </View>
        <View style={styles.docRow}>
          <Ionicons name="mail-outline" size={22} color={colors.greenDark} />
          <View style={styles.flex}>
            <Text style={styles.muted}>Email</Text>
            <Text style={styles.title}>{email || 'Not on this account'}</Text>
          </View>
        </View>
        <Field label="Phone">
          <Input
            value={phone}
            onChangeText={(next) => {
              setPhone(next);
              if (saveState === 'saved') setSaveState('idle');
            }}
            keyboardType="phone-pad"
            placeholder="Not on this account"
          />
        </Field>
        <Animated.View style={{ transform: [{ scale: saveScale }] }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: saveState === 'saving', busy: saveState === 'saving' }}
            disabled={saveState === 'saving'}
            onPress={() => {
              const next = phone.trim();
              if (!next) {
                setError('Enter a phone number.');
                return;
              }
              if (savedTimer.current) clearTimeout(savedTimer.current);
              setSaveState('saving');
              setError(null);
              saveScale.setValue(1);
              return tenantApi
                .updatePhone(next)
                .then((saved) => {
                  setProfile(saved);
                  setPhone(saved.phone ?? next);
                  setSaveState('saved');
                  Animated.sequence([
                    Animated.spring(saveScale, { toValue: 1.04, useNativeDriver: true, friction: 5 }),
                    Animated.spring(saveScale, { toValue: 1, useNativeDriver: true, friction: 6 }),
                  ]).start();
                  savedTimer.current = setTimeout(() => setSaveState('idle'), 1600);
                })
                .catch((err) => {
                  setSaveState('idle');
                  setError(err instanceof Error ? err.message : 'Could not save the phone number');
                });
            }}
            style={styles.saveBtn}
          >
            {saveState === 'saving' ? <ActivityIndicator color="#fff" /> : null}
            {saveState === 'saved' ? <Ionicons name="checkmark-circle" size={18} color="#fff" /> : null}
            <Text style={styles.saveText}>{saveState === 'saving' ? 'Saving' : saveState === 'saved' ? 'Saved' : 'Save'}</Text>
          </Pressable>
        </Animated.View>
      </Card>
      {profile?.personId ? (
        <SoftNote icon={require('../../assets/slice2/privacy.png')}>
          Person ID {profile.personId}. This stays the same if you update your phone.
        </SoftNote>
      ) : null}
    </Screen>
  );
}

export function NotificationSettingsScreen() {
  const { notify } = useDemo();
  const [prefs, setPrefs] = useState<Record<NoticeTypeId, boolean> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadNoticePrefs().then((loaded) => {
      if (!cancelled) setPrefs(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function toggle(id: NoticeTypeId, next: boolean) {
    if (!prefs) return;
    setError(null);
    void saveNoticePref(id, next)
      .then((saved) => {
        setPrefs(saved);
        notify('Saved on this phone');
      })
      .catch(() => setError('Could not save that choice on this phone'));
  }

  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Notifications preferences" />
      <Text style={styles.muted}>Choose how you receive routine tenancy updates.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.kicker}>ACTIVITY ALERTS</Text>
      <Card>
        {(Object.keys(NOTICE_TYPE_LABEL) as NoticeTypeId[]).map((id) => (
          <View key={id} style={styles.switchRow}>
            <Image source={noticeIcon(id)} style={styles.icon} />
            <View style={styles.flex}>
              <Text style={styles.title}>{noticeTitle(id)}</Text>
              <Text style={styles.muted}>{noticeHint(id)}</Text>
            </View>
            <Switch
              value={prefs?.[id] !== false}
              onValueChange={(next) => toggle(id, next)}
              trackColor={{ true: colors.green, false: '#d9e3de' }}
            />
          </View>
        ))}
      </Card>
      <SoftNote icon={require('../../assets/slice2/privacy.png')}>
        These choices stay on this phone. Turning one off hides that notice here. The task stays in the app.
      </SoftNote>
    </Screen>
  );
}

export function SecurityScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { notify } = useDemo();
  const [sessions, setSessions] = useState<Awaited<ReturnType<typeof tenantApi.sessions>> | null>(null);
  const [deviceLock, setDeviceLock] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void tenantApi
      .sessions()
      .then((rows) => {
        if (!cancelled) setSessions(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load sign-ins');
      });
    void deviceLockEnabled().then((on) => {
      if (!cancelled) setDeviceLock(on);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeCount = sessions?.length ?? 0;

  function setDeviceUnlock(next: boolean) {
    setError(null);
    const request = next ? enableDeviceLock() : disableDeviceLock();
    return request.then((message) => {
      if (message === BIOMETRIC_NOT_ENROLLED) {
        Alert.alert('Face ID or fingerprint', 'Set up Face ID or a fingerprint in Settings, then come back and turn this on.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void openBiometricSettings() },
        ]);
        return;
      }
      if (message) {
        setError(message);
        return;
      }
      setDeviceLock(next);
      notify(next ? 'Device unlock is on.' : 'Device unlock is off.');
    });
  }

  return (
    <Screen>
      <BackButton />
      <FlowTitle title="Privacy and security" />
      {user?.email ? (
        <View style={styles.docRow}>
          <Ionicons name="lock-closed-outline" size={22} color={colors.greenDark} />
          <Text style={styles.muted}>{user.email}</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.kicker}>SIGN-IN & VERIFICATION</Text>
      <Card>
        <Pressable accessibilityRole="button" onPress={() => router.push('/flow/change-password')} style={styles.switchRow}>
          <Image source={require('../../assets/slice2/password.png')} style={styles.icon} />
          <View style={styles.flex}>
            <Text style={styles.title}>Password</Text>
            <Text style={styles.muted}>Change it in the app</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </Card>
      <Text style={styles.kicker}>DEVICE & SESSIONS</Text>
      <Card>
        <View style={styles.switchRow}>
          <Pressable accessibilityRole="button" onPress={() => void setDeviceUnlock(!deviceLock)} style={styles.flexRow}>
            <Image source={require('../../assets/slice2/face.png')} style={styles.icon} />
            <View style={styles.flex}>
              <Text style={styles.title}>Face ID or fingerprint</Text>
              <Text style={styles.muted}>Quickly unlock on this device</Text>
            </View>
          </Pressable>
          <Switch
            value={deviceLock}
            onValueChange={(next) => void setDeviceUnlock(next)}
            trackColor={{ true: colors.green, false: '#d9e3de' }}
          />
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/flow/sessions')} style={styles.switchRow}>
          <Image source={require('../../assets/slice2/devices.png')} style={styles.icon} />
          <View style={styles.flex}>
            <Text style={styles.title}>Signed-in devices</Text>
            <Text style={styles.muted}>Manage active sessions</Text>
          </View>
          <Text style={styles.chipGreen}>{activeCount} Active</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </Card>
      <SoftNote icon={require('../../assets/slice2/info.png')}>
        Biometric unlock applies to this device only and does not replace your account sign-in.
      </SoftNote>
    </Screen>
  );
}

function sessionWhen(iso: string): string {
  return formatDisplayDateTime(iso) || iso;
}

function sessionLabel(userAgent: string | null): string {
  let raw = userAgent || '';
  try {
    raw = decodeURIComponent(raw);
  } catch {
    // Keep the original text when it is not encoded.
  }
  if (/ipad/i.test(raw)) return 'iPad';
  if (/iphone|cfnetwork|darwin/i.test(raw)) return 'iPhone';
  if (/android/i.test(raw)) return 'Android';
  return raw.replace(/\s+/g, ' ').trim() || 'Sign-in';
}

export function SessionsScreen() {
  const [sessions, setSessions] = useState<Awaited<ReturnType<typeof tenantApi.sessions>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void tenantApi
      .sessions()
      .then((rows) => {
        if (!cancelled) setSessions(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load sign-ins');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Screen>
      <BackButton fallback="/flow/security" />
      <FlowTitle title="Signed-in devices" />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {sessions && sessions.length === 0 ? <Notice>No live sign-ins are recorded.</Notice> : null}
      {sessions?.map((session) => (
        <Card key={session.id}>
          <Text style={styles.title}>{sessionLabel(session.userAgent)}</Text>
          <Text style={styles.muted}>{sessionWhen(session.createdAt)}</Text>
          <Button
            label="Revoke this sign-in"
            tone="outline"
            onPress={() => {
              setError(null);
              return tenantApi
                .revokeSession(session.id)
                .then(() => setSessions((currentSessions) => currentSessions?.filter((item) => item.id !== session.id) ?? []))
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not revoke that sign-in'));
            }}
          />
        </Card>
      ))}
    </Screen>
  );
}

export function ChangePasswordScreen() {
  const router = useRouter();
  const { notify } = useDemo();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Screen>
      <BackButton fallback="/flow/security" />
      <FlowTitle title="Change password" />
      <Card>
        <Field label="Current password">
          <Input secureTextEntry value={currentPassword} onChangeText={setCurrentPassword} autoCapitalize="none" autoCorrect={false} />
        </Field>
        <Field label="New password">
          <Input secureTextEntry value={newPassword} onChangeText={setNewPassword} autoCapitalize="none" autoCorrect={false} placeholder="At least 10 characters" />
        </Field>
        <Field label="Confirm new password">
          <Input secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} autoCapitalize="none" autoCorrect={false} />
        </Field>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          label={busy ? 'Saving' : 'Save password'}
          onPress={() => {
            if (busy) return;
            if (!currentPassword || !newPassword) {
              setError('Enter the current password and a new one.');
              return;
            }
            if (newPassword.length < 10) {
              setError('Use at least 10 characters.');
              return;
            }
            if (newPassword !== confirmPassword) {
              setError('The new passwords do not match.');
              return;
            }
            if (newPassword === currentPassword) {
              setError('The new password must be different.');
              return;
            }
            setError(null);
            setBusy(true);
            return changePassword(currentPassword, newPassword)
              .then(() => {
                notify('Password updated.');
                router.back();
              })
              .catch((err) => setError(err instanceof Error ? err.message : 'Could not change the password'))
              .finally(() => setBusy(false));
          }}
        />
      </Card>
    </Screen>
  );
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '');
}

const INSPECTION_DOCUMENT_NAME: Record<string, string> = {
  ROUTINE: 'Routine Inspection Report',
  INGOING: 'Entry Condition Report',
  OUTGOING: 'Outgoing Inspection Report',
  OPEN: 'Open Inspection Report',
};

function documentsForProperty(documents: LiveDocument[], inspections: LiveInspection[], propertyId: string | null, address: string) {
  return documents
    .filter((doc) => !doc.propertyAddress || sameProperty({ propertyAddress: doc.propertyAddress }, propertyId, address))
    .map((doc) => ({ ...doc, title: documentTitle(doc, inspections) }))
    .sort((left, right) => right.uploadedAt.localeCompare(left.uploadedAt) || left.title.localeCompare(right.title));
}

function documentTitle(doc: LiveDocument, inspections: LiveInspection[]): string {
  const inspectionId = doc.id.startsWith('inspection:') ? doc.id.slice('inspection:'.length) : '';
  const type = inspections.find((item) => item.id === inspectionId)?.type.toUpperCase() ?? '';
  return INSPECTION_DOCUMENT_NAME[type] || doc.name;
}

function docIcon(category: string, name: string): ImageSourcePropType {
  const label = `${category} ${name}`;
  if (/entry|ingoing/i.test(label)) return require('../../assets/slice2/entry.png');
  if (/outgoing/i.test(label)) return require('../../assets/slice2/inspection.png');
  if (/renew/i.test(label)) return require('../../assets/slice2/renewal.png');
  if (/routine/i.test(label)) return require('../../assets/slice2/routine.png');
  if (category === 'inspection' || /inspection/i.test(name)) return require('../../assets/slice2/routine.png');
  if (/notice/i.test(label)) return require('../../assets/slice2/notice.png');
  if (category.startsWith('maintenance') || /maintenance|quote|invoice/i.test(label)) return require('../../assets/slice2/report.png');
  if (category === 'lease' || category === 'management_agreement' || /lease|agreement/i.test(name)) return require('../../assets/slice2/agreement.png');
  return require('../../assets/slice2/agreement.png');
}

function noticeIcon(id: NoticeTypeId): ImageSourcePropType {
  if (id === 'MAINTENANCE') return require('../../assets/slice2/maint-progress.png');
  if (id === 'INSPECTION') return require('../../assets/slice2/inspect-remind.png');
  if (id === 'MESSAGE') return require('../../assets/slice2/new-messages.png');
  return require('../../assets/slice2/push.png');
}

function noticeTitle(id: NoticeTypeId): string {
  if (id === 'MAINTENANCE') return 'Maintenance progress';
  if (id === 'INSPECTION') return 'Inspection reminders';
  if (id === 'MESSAGE') return 'New messages';
  return NOTICE_TYPE_LABEL[id];
}

function noticeHint(id: NoticeTypeId): string {
  if (id === 'MAINTENANCE') return 'Bookings and repair status updates';
  if (id === 'INSPECTION') return 'Upcoming routine and entry visits';
  if (id === 'MESSAGE') return 'Replies from your property manager or contractor';
  return 'Showing on this phone';
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.between}>
      <Text style={styles.title}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function DocRow({ name, meta, icon, onPress }: { name: string; meta: string; icon: ImageSourcePropType; onPress?: () => void }) {
  const body = (
    <View style={styles.docRow}>
      <Image source={icon} style={styles.icon} />
      <View style={styles.flex}>
        <Text style={styles.title}>{name}</Text>
        {meta ? <Text style={styles.muted}>{meta}</Text> : null}
      </View>
      {onPress ? <Image source={require('../../assets/slice2/download-green.png')} style={styles.tiny} /> : <Text style={styles.chevron}>›</Text>}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {body}
    </Pressable>
  );
}

function PropertyCard({
  item,
  selected,
  previous,
  onPress,
}: {
  item: { address: string; place: string; start: string; end: string };
  selected: boolean;
  previous?: boolean;
  onPress: () => void;
}) {
  const period = [item.start, item.end].filter(Boolean).join(' – ');
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <View style={[styles.property, selected && styles.propertyOn]}>
        <View style={styles.between}>
          <Text style={styles.propertyAddress}>{item.address}</Text>
          <Text style={[previous ? styles.chip : styles.chipGreen, styles.chipFixed]}>{previous ? 'Ended' : selected ? 'In use' : 'Active'}</Text>
        </View>
        {item.place ? (
          <View style={styles.docRow}>
            <Image source={require('../../assets/slice2/location.png')} style={styles.tiny} />
            <Text style={styles.muted}>{item.place}</Text>
          </View>
        ) : null}
        {period ? (
          <View style={styles.docRow}>
            <Image source={require('../../assets/slice2/date.png')} style={styles.tiny} />
            <Text style={styles.muted}>{period}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  h2: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  kicker: { color: colors.green, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  value: { color: colors.ink, fontSize: 13, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, alignItems: 'center' },
  error: { color: colors.danger, fontSize: 13 },
  amount: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  amountSm: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  rentLine: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  per: { color: colors.muted, fontSize: 16, fontWeight: '600' },
  rule: { height: 1, backgroundColor: colors.line, marginVertical: 8 },
  flex: { flex: 1, minWidth: 0 },
  propertyAddress: { flex: 1, flexShrink: 1, color: colors.ink, fontSize: 15, fontWeight: '700' },
  chipFixed: { flexShrink: 0 },
  lock: { flexShrink: 0, marginLeft: 8 },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  icon: { width: 28, height: 28 },
  tiny: { width: 16, height: 16 },
  chevron: { color: colors.muted, fontSize: 22 },
  link: { color: colors.greenDark, fontSize: 13, fontWeight: '700' },
  center: { color: colors.ink, fontSize: 14, textAlign: 'center', marginTop: 8 },
  ref: { backgroundColor: colors.soft, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'flex-end' },
  refLabel: { color: colors.muted, fontSize: 11 },
  refValue: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  nameBox: { backgroundColor: '#e7f6ef', borderRadius: 14, padding: 12, gap: 4 },
  readonly: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  readonlyText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '700' },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  term: { flex: 1, alignItems: 'flex-end' },
  saveBtn: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
  },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  flexRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  chip: { color: colors.muted, backgroundColor: colors.soft, overflow: 'hidden', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12, fontWeight: '700' },
  chipGreen: { color: colors.greenDark, backgroundColor: '#e5f6ee', overflow: 'hidden', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12, fontWeight: '700' },
  property: { borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, backgroundColor: colors.card, gap: 4 },
  propertyOn: { borderColor: colors.green },
});

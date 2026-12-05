import Ionicons from '@expo/vector-icons/Ionicons';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError, apiJson } from '@/src/api/http';
import { formatDisplayDateTime } from '@/src/api/dates';
import { useAuth } from '@/src/auth/auth-context';
import { colors } from '@/src/theme';

const memory = new Map<string, string>();

async function readChoice(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? memory.get(key) ?? null;
  try {
    const value = await SecureStore.getItemAsync(key);
    if (value != null) return value;
  } catch {
    // SecureStore is unavailable on some hosts. The memory copy is the fallback.
  }
  return memory.get(key) ?? null;
}

async function writeChoice(key: string, value: string): Promise<void> {
  memory.set(key, value);
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(key, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // The memory copy still applies for this session.
  }
}

export function UtilityConnectionCard() {
  const { user } = useAuth();
  const key = `utility-connection:${user?.id ?? user?.email ?? 'tenant'}`;
  const [choice, setChoice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void readChoice(key).then((value) => {
      if (!cancelled) {
        setChoice(value);
        setReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (!ready || choice === 'own') return null;

  async function connect() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const body = await apiJson<{ submittedAt?: string }>('/api/v1/tenant/leasing/onboarding/utilities', {
        method: 'POST',
      });
      const when = body.submittedAt ? formatDisplayDateTime(body.submittedAt) : '';
      const next = when ? `sent:${when}` : 'sent';
      await writeChoice(key, next);
      setChoice(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'SuperMover could not take this request. Try again shortly.');
    } finally {
      setPending(false);
    }
  }

  async function arrangeOwn() {
    await writeChoice(key, 'own');
    setChoice('own');
  }

  const sent = choice?.startsWith('sent');
  const when = sent && choice?.startsWith('sent:') ? choice.slice(5) : '';

  return (
    <View style={styles.wrap}>
      <Text style={styles.kicker}>Optional services</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.icon}>
            <Ionicons name="flash" size={18} color={colors.greenDark} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.title}>Connect your utilities</Text>
            <Text style={styles.body}>Get help arranging electricity, gas and internet for your new home.</Text>
            <Text style={styles.meta}>Powered by SuperMover · Optional</Text>
          </View>
        </View>
        {sent ? (
          <Text style={styles.sent}>
            {when ? `SuperMover has your request. Sent ${when}.` : 'SuperMover has your request.'}
          </Text>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              disabled={pending}
              onPress={() => void connect()}
              style={[styles.connect, pending && styles.connectPending]}
            >
              <Text style={styles.connectText}>{pending ? 'Sending…' : 'Get connected'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={pending} onPress={() => void arrangeOwn()} style={styles.own}>
              <Text style={styles.ownText}>I'll arrange my own utilities</Text>
            </Pressable>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  kicker: { color: colors.muted, fontSize: 13 },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 16,
    gap: 14,
  },
  row: { flexDirection: 'row', gap: 12 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 4 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  meta: { color: colors.muted, fontSize: 12 },
  connect: {
    backgroundColor: '#111111',
    borderRadius: 999,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectPending: { opacity: 0.7 },
  connectText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  own: { alignItems: 'center', paddingVertical: 4 },
  ownText: { color: colors.ink, fontSize: 14 },
  sent: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18 },
});

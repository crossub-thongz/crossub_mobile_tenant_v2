import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { AuthUser } from '@/src/auth/types';

const ACCESS_KEY = 'csb_access_token';
const REFRESH_KEY = 'csb_refresh_token';
const USER_KEY = 'csb_auth_user';
const memory = new Map<string, string>();
/** Android SecureStore rejects values over 2048 bytes. Tokens are split under this. */
const SECURE_CHUNK = 1800;
/**
 * Readable after the first unlock, including when the app is opened again from the background.
 * The default (only while the screen is unlocked) can miss the session on that resume.
 */
const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
const SESSION_FILE = FileSystem.documentDirectory ? `${FileSystem.documentDirectory}csb-session.json` : null;

type FileSession = {
  accessToken?: string;
  refreshToken?: string;
  user?: AuthUser | null;
};

let fileSession: FileSession | null | undefined;

export type SessionTokens = { accessToken: string; refreshToken: string };

function fileValue(key: string, file: FileSession | null): string | null {
  if (!file) return null;
  if (key === ACCESS_KEY) return file.accessToken ?? null;
  if (key === REFRESH_KEY) return file.refreshToken ?? null;
  if (key === USER_KEY && file.user?.email) return JSON.stringify(file.user);
  return null;
}

/** App-private copy. SecureStore can come back empty after an update when its key is invalidated. */
async function readFileSession(): Promise<FileSession | null> {
  if (fileSession !== undefined) return fileSession;
  if (!SESSION_FILE) {
    fileSession = null;
    return null;
  }
  try {
    const info = await FileSystem.getInfoAsync(SESSION_FILE);
    if (!info.exists) {
      fileSession = null;
      return null;
    }
    const parsed = JSON.parse(await FileSystem.readAsStringAsync(SESSION_FILE)) as FileSession;
    fileSession = parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    fileSession = null;
  }
  return fileSession;
}

async function writeFileSession(next: FileSession): Promise<void> {
  fileSession = next;
  if (!SESSION_FILE) return;
  try {
    await FileSystem.writeAsStringAsync(SESSION_FILE, JSON.stringify(next));
  } catch {
    // SecureStore still holds the session when the file cannot be written.
  }
}

async function read(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? memory.get(key) ?? null;
  try {
    const countRaw = await SecureStore.getItemAsync(`${key}.n`, SECURE_OPTIONS);
    const count = Number(countRaw);
    if (countRaw && Number.isFinite(count) && count > 0) {
      const parts: string[] = [];
      for (let index = 0; index < count; index += 1) {
        const part = await SecureStore.getItemAsync(`${key}.${index}`, SECURE_OPTIONS);
        if (part == null) return memory.get(key) ?? fileValue(key, await readFileSession());
        parts.push(part);
      }
      return parts.join('');
    }
    const value = await SecureStore.getItemAsync(key, SECURE_OPTIONS);
    if (value != null) return value;
  } catch {
    // SecureStore is unavailable, or its key was invalidated by an update.
  }
  return memory.get(key) ?? fileValue(key, await readFileSession());
}

async function write(key: string, value: string): Promise<void> {
  memory.set(key, value);
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(key, value);
    return;
  }
  try {
    if (value.length <= SECURE_CHUNK) {
      await SecureStore.setItemAsync(key, value, SECURE_OPTIONS);
      await SecureStore.deleteItemAsync(`${key}.n`, SECURE_OPTIONS).catch(() => undefined);
      return;
    }
    const count = Math.ceil(value.length / SECURE_CHUNK);
    await SecureStore.setItemAsync(`${key}.n`, String(count), SECURE_OPTIONS);
    for (let index = 0; index < count; index += 1) {
      await SecureStore.setItemAsync(
        `${key}.${index}`,
        value.slice(index * SECURE_CHUNK, (index + 1) * SECURE_CHUNK),
        SECURE_OPTIONS,
      );
    }
    await SecureStore.deleteItemAsync(key, SECURE_OPTIONS).catch(() => undefined);
  } catch {
    // Keep the in-memory copy.
  }
}

async function remove(key: string): Promise<void> {
  memory.delete(key);
  if (Platform.OS === 'web') {
    globalThis.localStorage?.removeItem(key);
    return;
  }
  try {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`, SECURE_OPTIONS));
    await SecureStore.deleteItemAsync(key, SECURE_OPTIONS);
    await SecureStore.deleteItemAsync(`${key}.n`, SECURE_OPTIONS);
    if (Number.isFinite(count) && count > 0) {
      for (let index = 0; index < count; index += 1) {
        await SecureStore.deleteItemAsync(`${key}.${index}`, SECURE_OPTIONS).catch(() => undefined);
      }
    }
  } catch {
    // ignore
  }
}

export async function getAccessToken(): Promise<string | null> {
  return read(ACCESS_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return read(REFRESH_KEY);
}

export async function loadStoredUser(): Promise<AuthUser | null> {
  const raw = await read(USER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthUser;
    return parsed?.email ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveSession(tokens: SessionTokens, user: AuthUser | null): Promise<void> {
  await write(ACCESS_KEY, tokens.accessToken);
  await write(REFRESH_KEY, tokens.refreshToken);
  if (user) await write(USER_KEY, JSON.stringify(user));
  const storedUser = user ?? (await loadStoredUser());
  await writeFileSession({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    user: storedUser,
  });
}

/** Copy a session that already lives in secure storage into the file, so the next update can still open it. */
export async function mirrorSessionFile(): Promise<void> {
  const accessToken = await getAccessToken();
  const refreshToken = await getRefreshToken();
  const user = await loadStoredUser();
  if (!accessToken && !refreshToken && !user) return;
  await writeFileSession({
    accessToken: accessToken ?? undefined,
    refreshToken: refreshToken ?? undefined,
    user,
  });
}

export async function clearSession(): Promise<void> {
  fileSession = null;
  await Promise.all([remove(ACCESS_KEY), remove(REFRESH_KEY), remove(USER_KEY)]);
  if (SESSION_FILE) await FileSystem.deleteAsync(SESSION_FILE, { idempotent: true }).catch(() => undefined);
  if (Platform.OS === 'web') globalThis.localStorage?.removeItem('crossub.tenant.session');
}

/** True when the access token has not reached its expiry. Opaque tokens are treated as still usable. */
export function accessTokenCurrent(token: string | null, now = Date.now()): boolean {
  if (!token) return false;
  const payload = token.split('.')[1];
  if (!payload) return true;
  try {
    const json = globalThis.atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = (JSON.parse(json) as { exp?: unknown }).exp;
    if (typeof exp !== 'number') return true;
    return exp * 1000 > now + 30_000;
  } catch {
    return true;
  }
}

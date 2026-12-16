import { createCrossubClient } from '@crossub-thongz/api-contract';

import { getAccessToken, getRefreshToken, saveSession } from '@/src/auth/session';
import { parseAuthUser } from '@/src/auth/types';
import { getApiOrigin, getV1BaseUrl, isApiOriginUrl } from '@/src/config/api-url';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function messageFrom(body: unknown, fallback: string): string {
  if (typeof body === 'string' && body.trim()) return body.trim();
  if (!body || typeof body !== 'object') return fallback;
  const msg = (body as { message?: unknown }).message;
  if (typeof msg === 'string' && msg.trim()) return msg;
  if (Array.isArray(msg) && msg.length > 0) return msg.map(String).join(', ');
  return fallback;
}

function isAuthUrl(url: string): boolean {
  return /\/auth\/(login|login-with-token|refresh|logout|forgot-password|reset-password)(\?|$)/.test(url);
}

export type RefreshResult = 'ok' | 'invalid' | 'offline';

let refreshInFlight: Promise<RefreshResult> | null = null;

/** One refresh at a time. A network failure is not an expired login. */
export async function refreshStoredSessionResult(): Promise<RefreshResult> {
  if (!refreshInFlight) {
    refreshInFlight = (async (): Promise<RefreshResult> => {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) return 'invalid';
      let res: Response;
      try {
        res = await fetch(`${getV1BaseUrl()}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
      } catch {
        return 'offline';
      }
      if (res.status === 401 || res.status === 403) return 'invalid';
      if (!res.ok) return 'offline';
      const body = (await res.json()) as { accessToken?: string; refreshToken?: string; user?: unknown };
      if (!body.accessToken || !body.refreshToken) return 'invalid';
      await saveSession(
        { accessToken: body.accessToken, refreshToken: body.refreshToken },
        parseAuthUser(body.user),
      );
      return 'ok';
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export async function refreshStoredSession(): Promise<boolean> {
  return (await refreshStoredSessionResult()) === 'ok';
}

async function refreshSession(): Promise<boolean> {
  return refreshStoredSession();
}

/**
 * Android drops `Authorization` when it is copied onto a new `Request`.
 * Send a plain header map instead, and keep the body so a 401 can be retried.
 */
async function sendWithAccessToken(request: Request, body: ArrayBuffer | undefined): Promise<Response> {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });
  if (!isAuthUrl(request.url)) {
    const token = await getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  return fetch(request.url, {
    method: request.method,
    headers,
    body: body && body.byteLength > 0 ? body : undefined,
  });
}

/** Attach the access token and refresh once on 401. A failed call does not sign the user out. */
export async function fetchWithBearer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    const original = input instanceof Request ? input : new Request(input, init);
    if (!isApiOriginUrl(original.url)) return await fetch(original);
    const method = original.method.toUpperCase();
    const body = method === 'GET' || method === 'HEAD' ? undefined : await original.arrayBuffer();
    const res = await sendWithAccessToken(original, body);
    if (res.status !== 401 || isAuthUrl(original.url)) return res;
    if (!(await refreshSession())) return res;
    return await sendWithAccessToken(original, body);
  } catch {
    throw new ApiError(0, `Could not reach ${getApiOrigin()}. Check your connection.`);
  }
}

export const crossub = createCrossubClient({
  baseUrl: getV1BaseUrl(),
  fetch: fetchWithBearer,
});

type CallResult<T> = { data?: T; error?: unknown; response: Response };

export async function unwrap<T>(result: CallResult<T> | Promise<CallResult<T>>): Promise<T> {
  const settled = await result;
  if (settled.response.status === 204) return undefined as T;
  if (settled.response.ok && settled.data !== undefined && !settled.error) return settled.data;
  const fallback = `Request failed (${settled.response.status || 'network'})`;
  throw new ApiError(settled.response.status, messageFrom(settled.error, fallback), settled.error);
}

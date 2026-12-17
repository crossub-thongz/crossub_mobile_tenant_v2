import { crossub, unwrap } from '@/src/api/client';
import { apiJson } from '@/src/api/http';
import { clearSession, getRefreshToken, saveSession } from '@/src/auth/session';
import { isTenantUser, parseAuthUser, type AuthUser } from '@/src/auth/types';

export async function loginWithPassword(email: string, password: string): Promise<AuthUser> {
  const body = await unwrap(
    await crossub.POST('/auth/login', {
      body: { email: email.trim().toLowerCase(), password },
    }),
  );
  const user = parseAuthUser(body.user);
  if (!body.accessToken || !body.refreshToken || !user) {
    throw new Error('Sign in failed.');
  }
  if (!isTenantUser(user)) {
    throw new Error('This app is for tenants. Staff accounts use the CROSSUB admin portal.');
  }
  await saveSession({ accessToken: body.accessToken, refreshToken: body.refreshToken }, user);
  return user;
}

export async function logoutRequest(): Promise<void> {
  const refreshToken = await getRefreshToken();
  try {
    if (refreshToken) {
      await unwrap(await crossub.POST('/auth/logout', { body: { refreshToken } }));
    }
  } catch {
    // The local session is cleared either way.
  }
  await clearSession();
}

export type SystemAccessAgreementView = {
  title: string;
  version: string;
  fileName: string;
  documentPath: string;
};

export type SystemAccessAgreementStatus = {
  required: boolean;
  accepted: boolean;
};

export async function systemAccessAgreementStatus(): Promise<SystemAccessAgreementStatus> {
  return apiJson<SystemAccessAgreementStatus>('/api/auth/system-access-agreement/status');
}

export async function systemAccessAgreement(): Promise<SystemAccessAgreementView> {
  return apiJson<SystemAccessAgreementView>('/api/auth/system-access-agreement');
}

export async function acceptSystemAccessAgreement(signerName: string): Promise<void> {
  await apiJson('/api/auth/system-access-agreement/accept', {
    method: 'POST',
    body: JSON.stringify({ signerName: signerName.trim(), agreed: true }),
  });
}

/** Signed-in password change. The current password is required. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiJson(
    '/api/auth/change-password',
    { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) },
    true,
  );
}

/** Same public route the tenant web app posts to (`POST /api/auth/forgot-password`). */
export async function requestPasswordReset(email: string): Promise<void> {
  await apiJson(
    '/api/auth/forgot-password',
    { method: 'POST', body: JSON.stringify({ email: email.trim().toLowerCase() }) },
    false,
  );
}

export async function resetPasswordStatus(
  token: string,
): Promise<'ok' | 'used' | 'expired' | 'invalid'> {
  try {
    const body = await apiJson<{ state?: string }>(
      '/api/auth/reset-password/status',
      { method: 'POST', body: JSON.stringify({ token }) },
      false,
    );
    if (body?.state === 'valid') return 'ok';
    if (body?.state === 'used' || body?.state === 'expired' || body?.state === 'invalid') {
      return body.state;
    }
    return 'invalid';
  } catch (err) {
    const status = err && typeof err === 'object' && 'status' in err ? Number((err as { status: number }).status) : 0;
    if (status === 410) return 'used';
    return 'invalid';
  }
}

export async function submitNewPassword(token: string, newPassword: string): Promise<void> {
  await apiJson(
    '/api/auth/reset-password',
    { method: 'POST', body: JSON.stringify({ token, newPassword }) },
    false,
  );
}

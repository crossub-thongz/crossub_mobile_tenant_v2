import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { noticeHref } from '@/src/api/load-account';
import { useAuth } from '@/src/auth/auth-context';
import { useDemo } from '@/src/demo/store';
import { deviceNotifications, registerTenantPush } from '@/src/push/register-push';

function hrefFromNotificationData(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const href = (data as { href?: unknown }).href;
  return typeof href === 'string' && href.trim() ? href : null;
}

/** Registers this phone and opens the matching screen when a push is tapped. */
export function TenantPushBridge() {
  const { status } = useAuth();
  const { refreshAccount } = useDemo();
  const router = useRouter();

  useEffect(() => {
    if (status !== 'authed' || Platform.OS === 'web') return;
    void registerTenantPush().catch(() => undefined);
  }, [status]);

  useEffect(() => {
    const Notifications = deviceNotifications();
    if (!Notifications || status !== 'authed' || Platform.OS === 'web') return;
    const received = Notifications.addNotificationReceivedListener(() => {
      void refreshAccount();
    });
    const tapped = Notifications.addNotificationResponseReceivedListener((response) => {
      const href = hrefFromNotificationData(response.notification.request.content.data);
      void refreshAccount();
      if (href) router.push(noticeHref(href, '') as Href);
    });
    return () => {
      received.remove();
      tapped.remove();
    };
  }, [status, router, refreshAccount]);

  useEffect(() => {
    if (!deviceNotifications() || Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && status === 'authed') {
        void registerTenantPush().catch(() => undefined);
      }
    });
    return () => sub.remove();
  }, [status]);

  return null;
}

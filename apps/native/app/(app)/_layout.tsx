import { Stack } from 'expo-router';
import { View } from 'react-native';

import { useAuth } from '@/src/auth/auth-context';
import { TenantPushBridge } from '@/src/push/push-bridge';
import { colors } from '@/src/theme';
import { ToastHost } from '@/src/ui/ui';

export default function AppLayout() {
  const { status } = useAuth();
  if (status !== 'authed') return null;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
      <TenantPushBridge />
      <ToastHost />
    </View>
  );
}

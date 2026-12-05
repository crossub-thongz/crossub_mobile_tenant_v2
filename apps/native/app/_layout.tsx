import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AuthProvider } from '@/src/auth/auth-context';
import { AuthGate } from '@/src/auth/auth-gate';
import { DemoProvider } from '@/src/demo/store';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <DemoProvider>
          <AuthGate />
        </DemoProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

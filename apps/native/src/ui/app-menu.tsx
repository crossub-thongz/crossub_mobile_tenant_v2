import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/src/auth/auth-context';


const ink = '#020617';
const muted = '#334155';
const line = '#e2e8f0';
const ITEMS: { label: string; href: Href }[] = [
  { label: 'Onboarding', href: '/onboarding' },
  { label: 'Lease renewal', href: '/flow/renewal' },
  { label: 'App tutorial', href: '/help/tutorial' },
  { label: 'FAQ', href: '/help/faq' },
];

export function AppMenuButton() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);

  function go(href: Href) {
    setOpen(false);
    router.push(href);
  }

  function signOut() {
    setOpen(false);
    void logout();
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Menu"
        onPress={() => setOpen(true)}
        style={styles.button}
      >
        <Ionicons name="menu-outline" size={22} color={ink} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View style={[styles.panel, { paddingTop: insets.top + 8 }]}>
            <View style={styles.panelHead}>
              <Text style={styles.kicker}>Menu</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => setOpen(false)} style={styles.close}>
                <Ionicons name="close" size={20} color={ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
              {ITEMS.map((item) => (
                <Pressable key={item.label} accessibilityRole="button" onPress={() => go(item.href)} style={styles.item}>
                  <Text style={styles.itemText}>{item.label}</Text>
                </Pressable>
              ))}
              <Pressable accessibilityRole="button" onPress={signOut} style={styles.signOut}>
                <Text style={styles.signOutText}>Sign out</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: line,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.35)', justifyContent: 'flex-start' },
  panel: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: line, maxHeight: '70%' },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 8 },
  kicker: { color: muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.1 },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 12, paddingBottom: 12 },
  item: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12 },
  itemText: { color: ink, fontSize: 15, fontWeight: '500' },
  signOut: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, marginTop: 4 },
  signOutText: { color: '#b42318', fontSize: 15, fontWeight: '700' },
});

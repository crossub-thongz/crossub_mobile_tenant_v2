import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { messagePath } from '@/src/flows/messages';
import { colors } from '@/src/theme';
import { SliceIcon, type SliceName } from '@/src/ui/slice';
import { PageTitle, Panel } from '@/src/ui/slice-layout';
import { BackButton, Screen } from '@/src/ui/ui';

const SECTIONS: { icon: SliceName; title: string; items: [string, string][] }[] = [
  {
    icon: 'account',
    title: 'Account and sign-in',
    items: [
      ['How do I sign in for the first time?', 'Your property manager emails tenant login details after the lease is set up. Use that email and password on the sign-in screen.'],
      ['What if I forget my password?', 'Use Forgot password? on the sign-in screen. Enter the email on your tenancy and the reset link is sent to that address.'],
      ['Can I browse without an account?', 'Yes. Browse listings and start an application without signing in. Sign in to track an application or manage a tenancy.'],
    ],
  },
  {
    icon: 'applying',
    title: 'Applying and move-in',
    items: [
      ['How do I apply?', 'Open a listing and complete the application, including the documents your agent asks for.'],
      ['What is the onboarding checklist?', 'After approval you pay the deposit and bond, sign the lease, collect keys, and confirm the ingoing report.'],
    ],
  },
  {
    icon: 'leaseFaq',
    title: 'Lease, rent, and repairs',
    items: [
      ['Where is my lease?', 'Property and tenancy details show the address, rent, and dates. Documents lists the agreement once it is on the tenancy.'],
      ['How do I report a repair?', 'Home has Report issue. Describe the problem and add at least one photo or video.'],
    ],
  },
];

export default function FaqScreen() {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(SECTIONS[0].items[0][0]);

  return (
    <Screen>
      <BackButton fallback="/help" />
      <PageTitle title="FAQ" subtitle="Answers about sign-in, your lease, repairs, and moving in." />
      {SECTIONS.map((section) => (
        <Panel key={section.title}>
          <View style={styles.sectionHead}>
            <SliceIcon name={section.icon} size={28} />
            <Text style={styles.section}>{section.title}</Text>
          </View>
          {section.items.map(([question, answer]) => {
            const expanded = open === question;
            return (
              <Pressable key={question} accessibilityRole="button" onPress={() => setOpen(expanded ? null : question)} style={styles.item}>
                <View style={styles.questionRow}>
                  <Text style={styles.question}>{question}</Text>
                  <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color="#8aa097" />
                </View>
                {expanded ? <Text style={styles.answer}>{answer}</Text> : null}
              </Pressable>
            );
          })}
        </Panel>
      ))}
      <Pressable accessibilityRole="button" onPress={() => router.push('/help/tutorial')} style={styles.linkRow}>
        <SliceIcon name="openTutorial" size={28} />
        <Text style={styles.link}>Open the app tutorial</Text>
        <Ionicons name="chevron-forward" size={18} color="#c5d0ca" />
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push(messagePath(open || 'FAQ'))} style={styles.linkRow}>
        <SliceIcon name="send" size={28} />
        <Text style={styles.link}>Send a message</Text>
        <Ionicons name="chevron-forward" size={18} color="#c5d0ca" />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  section: { color: '#17324a', fontSize: 16, fontWeight: '700' },
  item: { gap: 6, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e6eeea' },
  questionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  question: { flex: 1, color: '#17324a', fontSize: 15, fontWeight: '700' },
  answer: { color: '#607068', fontSize: 14, lineHeight: 20 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  link: { flex: 1, color: colors.ink, fontSize: 16, fontWeight: '700' },
});

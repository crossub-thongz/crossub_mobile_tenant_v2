import { useRouter } from 'expo-router';
import { Linking, StyleSheet, Text } from 'react-native';

import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { BackButton, Card, Screen } from '@/src/ui/ui';

const PRIVACY_URL = 'https://www.crossub.com/AU/privacy';
const TERMS_URL = 'https://www.crossub.com/AU/terms';

const LINKS = [
  { title: 'FAQ', subtitle: 'Sign-in, applications, rent, and repairs', href: '/help/faq' },
  { title: 'App tutorial', subtitle: 'Home, Activity, Inbox, Payments, and My tenancy', href: '/help/tutorial' },
  { title: 'Move-in guide', subtitle: 'What happens after an application is approved', href: '/help/guide' },
  { title: 'Message your property manager', subtitle: 'Anything the guides do not cover', href: '/flow/new-message?subject=Message%20your%20property%20manager' },
] as const;

const WEBSITE = [
  { title: 'Privacy policy', subtitle: 'How CROSSUB handles personal information', url: PRIVACY_URL },
  { title: 'Terms of use', subtitle: 'The terms on the CROSSUB website', url: TERMS_URL },
] as const;

export default function HelpScreen() {
  const router = useRouter();
  const { tutorialDone, guideSeen } = useDemo();

  return (
    <Screen>
      <BackButton fallback="/profile" />
      <Text style={styles.title}>Help</Text>
      <Text style={styles.body}>
        Tutorial {tutorialDone ? 'complete' : 'not finished'} · Guide {guideSeen ? 'read' : 'not read'}
      </Text>
      {LINKS.map((item) => (
        <Card key={item.href} onPress={() => router.push(item.href)}>
          <Text style={styles.item}>{item.title}</Text>
          <Text style={styles.body}>{item.subtitle}</Text>
        </Card>
      ))}
      {WEBSITE.map((item) => (
        <Card key={item.url} onPress={() => void Linking.openURL(item.url)}>
          <Text style={styles.item}>{item.title}</Text>
          <Text style={styles.body}>{item.subtitle}</Text>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  item: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 18 },
});

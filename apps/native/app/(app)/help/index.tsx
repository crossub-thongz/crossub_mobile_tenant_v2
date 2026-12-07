import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { systemAccessAgreementStatus } from '@/src/api/auth';
import { useDemo } from '@/src/demo/store';
import { IconCard, PageTitle, StatusChips } from '@/src/ui/slice-layout';
import { BackButton, Screen } from '@/src/ui/ui';

const PRIVACY_URL = 'https://www.crossub.com/AU/privacy';
const TERMS_URL = 'https://www.crossub.com/AU/terms';

export default function HelpScreen() {
  const router = useRouter();
  const { tutorialDone, guideSeen } = useDemo();
  const [agreementAccepted, setAgreementAccepted] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    void systemAccessAgreementStatus()
      .then((status) => {
        if (!cancelled) setAgreementAccepted(Boolean(status.accepted));
      })
      .catch(() => {
        if (!cancelled) setAgreementAccepted(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const chips = [
    tutorialDone ? 'Tutorial complete' : 'Tutorial not finished',
    guideSeen ? 'Guide read' : 'Guide not read',
    ...(agreementAccepted == null ? [] : [agreementAccepted ? 'Agreement accepted' : 'Agreement not accepted']),
  ];

  return (
    <Screen>
      <BackButton fallback="/profile" />
      <PageTitle title="Help" />
      <StatusChips items={chips} />
      <IconCard icon="faq" title="FAQ" subtitle="Sign-in, applicants, rent, and repairs" onPress={() => router.push('/help/faq')} />
      <IconCard
        icon="tutorial"
        title="App tutorial"
        subtitle="A short walk through Home, Property, and repairs"
        onPress={() => router.push('/help/tutorial')}
      />
      <IconCard
        icon="guide"
        title="Move-in guide"
        subtitle="What happens after an application is approved"
        onPress={() => router.push('/help/guide')}
      />
      <IconCard
        icon="agreement"
        title="System access agreement"
        subtitle="Read and accept before you reply on the portal"
        onPress={() => router.push('/help/agreement')}
      />
      <IconCard
        icon="message"
        title="Message your property manager"
        subtitle="Anything the guides do not cover"
        onPress={() => router.push('/flow/new-message?subject=Message%20your%20property%20manager')}
      />
      <IconCard icon="document" title="Privacy policy" subtitle="How CROSSUB handles personal information" onPress={() => void Linking.openURL(PRIVACY_URL)} />
      <IconCard icon="document" title="Terms of use" subtitle="The terms on the CROSSUB website" onPress={() => void Linking.openURL(TERMS_URL)} />
    </Screen>
  );
}

import { Linking } from 'react-native';

import { BackButton, Button, Card, Screen } from '@/src/ui/ui';
import { FlowTitle } from '@/src/ui/flow-frame';

const PRIVACY_URL = 'https://www.crossub.com/AU/privacy';
const TERMS_URL = 'https://www.crossub.com/AU/terms';

export default function AboutScreen() {
  return (
    <Screen>
      <BackButton fallback="/profile" />
      <FlowTitle title="About Crossub" />
      <Card>
        <FlowTitle title="CROSSUB" compact />
      </Card>
      <Button label="Privacy policy" tone="outline" onPress={() => void Linking.openURL(PRIVACY_URL)} />
      <Button label="Terms of use" tone="outline" onPress={() => void Linking.openURL(TERMS_URL)} />
    </Screen>
  );
}

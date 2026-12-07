import { useRouter } from 'expo-router';
import { Text } from 'react-native';

import { useDemo } from '@/src/demo/store';
import type { SliceName } from '@/src/ui/slice';
import { PageTitle, PropertyCard, StepCard } from '@/src/ui/slice-layout';
import { BackButton, Button, Screen } from '@/src/ui/ui';

const STEPS: { icon: SliceName; title: string; body: string }[] = [
  { icon: 'yourProperty', title: 'Your property', body: 'Address, rent, and key dates appear after approval.' },
  { icon: 'checklist', title: 'Onboarding checklist', body: 'Deposit, bond, lease signing, and key collection stay in order.' },
  { icon: 'uploadProofStep', title: 'Upload proof', body: 'Send deposit and bond receipts when requested.' },
  { icon: 'inspection', title: 'Move-in inspection', body: 'Confirm the ingoing report once scheduled by your agent.' },
  { icon: 'dayToDay', title: 'Day-to-day tenancy', body: 'Repairs, accounting, and messages unlock after you move in.' },
];

export default function GuideScreen() {
  const router = useRouter();
  const { property, finishGuide } = useDemo();

  return (
    <Screen>
      <BackButton fallback="/help" />
      <PageTitle title="Welcome to your tenancy" />
      <PropertyCard address={property.title} status="Approved" tone="green" />
      <Text style={{ color: '#17324a', fontSize: 16, fontWeight: '700' }}>Here is what to expect as you move in:</Text>
      {STEPS.map((step, index) => (
        <StepCard key={step.title} index={index + 1} icon={step.icon} title={step.title} body={step.body} onPress={() => router.push('/onboarding')} />
      ))}
      <Button
        label="Continue to the checklist"
        onPress={() => {
          finishGuide();
          router.push('/onboarding');
        }}
      />
    </Screen>
  );
}

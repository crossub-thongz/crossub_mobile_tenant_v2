import { useRouter } from 'expo-router';

import { useDemo } from '@/src/demo/store';
import type { SliceName } from '@/src/ui/slice';
import { PageTitle, StepCard } from '@/src/ui/slice-layout';
import { BackButton, Button, Screen } from '@/src/ui/ui';

const STEPS: { icon: SliceName; title: string; body: string; href: string }[] = [
  { icon: 'home', title: 'Home', body: 'Summary cards for the property, inspections, repairs, rent, and messages.', href: '/' },
  { icon: 'property', title: 'Property', body: 'Your lease address, rent, and key dates.', href: '/profile' },
  { icon: 'repairs', title: 'Repairs', body: 'Report an issue and follow it until the work is done.', href: '/flow/report' },
  { icon: 'rentReview', title: 'Rent review', body: 'When a notice arrives, read the proposed rent and respond from the app.', href: '/rent-review' },
  { icon: 'newTenants', title: 'New tenants', body: 'Apply from a listing, finish onboarding, collect keys, then confirm the ingoing report.', href: '/listings' },
];

export default function TutorialScreen() {
  const router = useRouter();
  const { finishTutorial } = useDemo();

  return (
    <Screen>
      <BackButton fallback="/help" />
      <PageTitle title="How to use the app" subtitle="A short tour for a new registration" />
      {STEPS.map((step, index) => (
        <StepCard key={step.title} index={index + 1} icon={step.icon} title={step.title} body={step.body} onPress={() => router.push(step.href)} />
      ))}
      <Button
        label="Got it — go to Home"
        onPress={() => {
          finishTutorial();
          router.dismissTo('/');
        }}
      />
    </Screen>
  );
}

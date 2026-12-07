import { useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';

import ApplicationDetail from '@/app/(app)/applications/[id]';
import Applications from '@/app/(app)/applications/index';
import Agreement from '@/app/(app)/help/agreement';
import Faq from '@/app/(app)/help/faq';
import Guide from '@/app/(app)/help/guide';
import Help from '@/app/(app)/help/index';
import Tutorial from '@/app/(app)/help/tutorial';
import LeaseDocument from '@/app/(app)/lease/[id]';
import MoveOutServices from '@/app/(app)/move-out-services';
import OnboardingStep from '@/app/(app)/onboarding/[step]';
import Onboarding from '@/app/(app)/onboarding/index';
import RentReviewDetail from '@/app/(app)/rent-review/[id]';
import Termination from '@/app/(app)/termination';
import Apply from '@/app/(browse)/listings/[id]/apply';
import CheckIn from '@/app/(browse)/listings/[id]/check-in';
import ListingDetail from '@/app/(browse)/listings/[id]/index';
import Listings from '@/app/(browse)/listings/index';
import { EntryScreen } from '@/src/flows/ingoing-report';
import { Screen } from '@/src/ui/ui';

const PAGES: Record<string, () => React.JSX.Element> = {
  help: Help,
  faq: Faq,
  tutorial: Tutorial,
  guide: Guide,
  agreement: Agreement,
  onboarding: Onboarding,
  deposit: OnboardingStep,
  bond: OnboardingStep,
  signing: OnboardingStep,
  keys: OnboardingStep,
  account: OnboardingStep,
  ingoing: OnboardingStep,
  applications: Applications,
  application: ApplicationDetail,
  listings: Listings,
  listing: ListingDetail,
  apply: Apply,
  'check-in': CheckIn,
  entry: EntryScreen,
  condition: LeaseDocument,
  notice: LeaseDocument,
  renewal: RentReviewDetail,
  termination: Termination,
  'move-out': MoveOutServices,
};

export default function GalleryScreen() {
  const { page } = useLocalSearchParams<{ page?: string }>();
  const name = Array.isArray(page) ? page[0] : page;
  const Page = name ? PAGES[name] : undefined;
  if (!Page) {
    return (
      <Screen>
        <Text>{Object.keys(PAGES).join('\n')}</Text>
      </Screen>
    );
  }
  return <Page />;
}

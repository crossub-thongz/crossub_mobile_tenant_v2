import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image, StyleSheet, Text, View } from 'react-native';

import { usePublicListing } from '@/src/api/use-listings';
import { money } from '@/src/demo/model';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { SliceIcon } from '@/src/ui/slice';
import { MetaRow, Panel, SoftNote } from '@/src/ui/slice-layout';
import { BackButton, Button, Notice, Screen } from '@/src/ui/ui';

export default function ListingDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const listingId = Array.isArray(id) ? id[0] : id;
  const { listing: property, error } = usePublicListing(listingId);
  const { checkIns } = useDemo();
  const checkedIn = property?.sessionId ? Boolean(checkIns[`${property.id}:${property.sessionId}`]) : false;

  if (property === undefined) {
    return (
      <Screen>
        <BackButton fallback="/listings" />
        <Text style={styles.body}>{error ?? 'Loading this listing…'}</Text>
      </Screen>
    );
  }

  if (!property) {
    return (
      <Screen>
        <BackButton fallback="/listings" />
        <Text style={styles.body}>{error ?? 'Property not found.'}</Text>
      </Screen>
    );
  }

  const onApply = () => {
    if (property.sessionId && !checkedIn) {
      router.push(`/listings/${property.id}/check-in?sessionId=${property.sessionId}`);
      return;
    }
    router.push(`/listings/${property.id}/apply`);
  };

  return (
    <Screen>
      <BackButton fallback="/listings" />
      {property.imageUrl ? <Image source={{ uri: property.imageUrl }} style={styles.photo} /> : null}
      <View style={styles.placeRow}>
        <SliceIcon name="location" size={16} />
        <Text style={styles.place}>{property.suburb || property.address}</Text>
        <View style={styles.showing}>
          <SliceIcon name="showing" size={10} />
          <Text style={styles.showingText}>{property.status}</Text>
        </View>
      </View>
      <Panel>
        <Text style={styles.rent}>{property.rentWeekly ? `${money(property.rentWeekly)}` : 'Rent on application'}<Text style={styles.per}>/week</Text></Text>
        {property.availableFrom !== 'TBC' ? (
          <View style={styles.factRow}>
            <SliceIcon name="date" size={16} />
            <Text style={styles.muted}>Available {property.availableFrom}</Text>
          </View>
        ) : null}
        <MetaRow label="Lease term" value={property.leaseTerm ?? 'TBC'} />
        <MetaRow label="Property type" value={property.propertyType} />
      </Panel>
      <Panel>
        <Text style={styles.section}>Features</Text>
        <View style={styles.factRow}>
          <SliceIcon name="bed" size={18} />
          <Text style={styles.feature}>{property.bedrooms} bedrooms</Text>
        </View>
        <View style={styles.factRow}>
          <SliceIcon name="bath" size={18} />
          <Text style={styles.feature}>{property.bathrooms} bathroom{property.bathrooms === 1 ? '' : 's'}</Text>
        </View>
        <View style={styles.factRow}>
          <SliceIcon name="parking" size={18} />
          <Text style={styles.feature}>{property.parking ?? 0} parking space{property.parking === 1 ? '' : 's'}</Text>
        </View>
        {property.features.map((feature) => (
          <Text key={feature} style={styles.muted}>{feature}</Text>
        ))}
      </Panel>
      {property.canApply ? (
        <Button label="Apply" onPress={onApply} />
      ) : (
        <Notice>This property is not accepting applications right now.</Notice>
      )}
      <SoftNote>You can review property details before submitting your application.</SoftNote>
      {property.sessionId ? (
        <Button
          label={checkedIn ? 'Check-in recorded' : 'Check in at the open inspection'}
          tone="outline"
          onPress={() => router.push(`/listings/${property.id}/check-in?sessionId=${property.sessionId}`)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: 180, borderRadius: 18 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  place: { flex: 1, color: '#17324a', fontSize: 14, fontWeight: '700' },
  showing: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#e7f6ef', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  showingText: { color: colors.greenDark, fontSize: 12, fontWeight: '700' },
  rent: { color: '#17324a', fontSize: 32, fontWeight: '800' },
  per: { color: '#7b8b84', fontSize: 16, fontWeight: '600' },
  factRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { color: '#607068', fontSize: 14 },
  body: { color: colors.muted, fontSize: 14 },
  section: { color: '#8aa097', fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  feature: { color: '#17324a', fontSize: 15 },
});

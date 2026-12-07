import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { usePublicListings } from '@/src/api/use-listings';
import { useAuth } from '@/src/auth/auth-context';
import { money } from '@/src/demo/model';
import { colors } from '@/src/theme';
import { SliceIcon } from '@/src/ui/slice';
import { FilterChips, Kicker, PageTitle } from '@/src/ui/slice-layout';
import { Screen } from '@/src/ui/ui';

export default function ListingsScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const { items, error } = usePublicListings();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('all');
  const listings = items ?? [];
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = listings.filter((item) => !needle || `${item.address} ${item.suburb}`.toLowerCase().includes(needle));
    if (sort === 'price') return [...rows].sort((a, b) => (a.rentWeekly ?? 0) - (b.rentWeekly ?? 0));
    return rows;
  }, [listings, query, sort]);

  return (
    <Screen>
      <PageTitle title="Browse listings" />
      <Kicker>CROSSUB rentals</Kicker>
      <Text style={styles.intro}>Open inspections and vacant homes. Browse without an account.</Text>
      <View style={styles.search}>
        <TextInput value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor="#8b9b90" style={styles.input} />
      </View>
      <FilterChips
        items={[
          { id: 'all', label: 'All residential' },
          { id: 'price', label: 'Price' },
        ]}
        selected={sort}
        onSelect={setSort}
      />
      <Pressable accessibilityRole="button" onPress={() => router.dismissTo(status === 'authed' ? '/' : '/login')}>
        <Text style={styles.home}>{status === 'authed' ? 'My home' : 'Sign in'}</Text>
      </Pressable>
      {error ? <Text style={styles.muted}>{error}</Text> : null}
      {items === null && !error ? <Text style={styles.muted}>Loading listings…</Text> : null}
      <Text style={styles.count}>{filtered.length} {filtered.length === 1 ? 'property' : 'properties'}</Text>
      {filtered.map((item) => (
        <Pressable key={item.id} accessibilityRole="button" onPress={() => router.push(`/listings/${item.id}`)} style={styles.card}>
          {item.imageUrl ? (
            <Image source={{ uri: item.imageUrl }} style={styles.photo} />
          ) : (
            <View style={styles.photoFallback}>
              <SliceIcon name="property" size={36} />
            </View>
          )}
          <View style={styles.copy}>
            <View style={styles.between}>
              <Text style={styles.address}>{item.address}</Text>
              <View style={styles.type}>
                <Text style={styles.typeText}>{item.propertyType}</Text>
              </View>
            </View>
            <Text style={styles.suburb}>{item.suburb}</Text>
            <View style={styles.facts}>
              <SliceIcon name="bedMuted" size={14} />
              <Text style={styles.fact}>{item.bedrooms}</Text>
              <SliceIcon name="bathMuted" size={14} />
              <Text style={styles.fact}>{item.bathrooms}</Text>
              <SliceIcon name="parkingMuted" size={14} />
              <Text style={styles.fact}>{item.parking ?? 0}</Text>
            </View>
            <Text style={styles.rent}>{item.rentWeekly ? `${money(item.rentWeekly)}/week` : 'Rent on application'}</Text>
            {item.availableFrom !== 'TBC' ? (
              <View style={styles.showing}>
                <SliceIcon name="showing" size={14} />
                <Text style={styles.muted}>Showing available {item.availableFrom}{item.leaseTerm ? ` (${item.leaseTerm})` : ''}</Text>
              </View>
            ) : null}
            <Text style={styles.link}>{item.canApply ? 'View and apply' : 'View details'} ›</Text>
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { color: '#607068', fontSize: 15, lineHeight: 21 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  input: { flex: 1, color: '#17324a', fontSize: 16, paddingVertical: 10 },
  home: { color: colors.greenDark, fontWeight: '700' },
  count: { color: '#607068', fontSize: 14 },
  muted: { color: '#7b8b84', fontSize: 13 },
  card: { backgroundColor: '#fff', borderRadius: 22, overflow: 'hidden' },
  photo: { width: '100%', height: 160 },
  photoFallback: { height: 120, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e7f6ef' },
  copy: { padding: 14, gap: 4 },
  between: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  address: { flex: 1, color: '#17324a', fontSize: 18, fontWeight: '700' },
  type: { backgroundColor: '#eef1ef', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  typeText: { color: '#5d6b64', fontSize: 12, fontWeight: '700' },
  suburb: { color: '#7b8b84', fontSize: 13 },
  facts: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  showing: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fact: { color: '#17324a', fontSize: 13, marginRight: 6 },
  rent: { color: colors.greenDark, fontSize: 18, fontWeight: '800' },
  link: { color: '#607068', fontWeight: '700', marginTop: 4 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { pickEvidence } from '@/src/api/pick-evidence';
import type { EvidenceFile } from '@/src/api/tenant';
import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { SliceIcon } from '@/src/ui/slice';
import { Button, Input, Notice } from '@/src/ui/ui';

export function KeyCollectionForm() {
  const demo = useDemo();
  const saved = demo.keyCollection;
  const [when, setWhen] = useState(saved?.time ? saved.time.slice(0, 16) : '');
  const [location, setLocation] = useState(saved?.location ?? '');
  const [file, setFile] = useState<EvidenceFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const done = demo.onboarding.key_pickup === 'completed';

  return (
    <View style={styles.wrap}>
      {done ? <Notice>Key collection is recorded on this lease.</Notice> : null}
      {!done ? (
        <>
          <Text style={styles.label}>Collection time</Text>
          <View style={styles.field}>
            <SliceIcon name="date" size={18} />
            <Input value={when} onChangeText={setWhen} placeholder="Wed, 2 Dec 2026 · 10:00 AM" autoCapitalize="none" style={styles.input} />
          </View>
          <Text style={styles.label}>Location</Text>
          <View style={styles.field}>
            <SliceIcon name="location" size={18} />
            <Input value={location} onChangeText={setLocation} placeholder="Agency office or property" style={styles.input} />
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void pickEvidence()
                .then((picked) => {
                  if (picked) setFile(picked);
                })
                .catch((err) => setError(err instanceof Error ? err.message : 'Could not open the photo library'));
            }}
            style={styles.photo}
          >
            <SliceIcon name="camera" size={36} />
            <Text style={styles.photoTitle}>{file ? file.fileName : 'Add handover photo'}</Text>
            <Text style={styles.photoSub}>Photo of keys or handover location</Text>
          </Pressable>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label="Submit"
            onPress={() => {
              if (!file) {
                setError('Add a photo of the keys first');
                return;
              }
              const parsed = new Date(when);
              if (Number.isNaN(parsed.getTime()) || !location.trim()) {
                setError('Enter a collection time and location');
                return;
              }
              setError(null);
              demo.submitKeyCollection(parsed.toISOString(), location.trim(), file);
            }}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { color: '#17324a', fontSize: 14, fontWeight: '700' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 12,
  },
  input: { flex: 1, backgroundColor: 'transparent' },
  photo: {
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#e7f6ef',
    borderRadius: 18,
    paddingVertical: 22,
  },
  photoTitle: { color: '#17324a', fontSize: 16, fontWeight: '700' },
  photoSub: { color: '#7b8b84', fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
});

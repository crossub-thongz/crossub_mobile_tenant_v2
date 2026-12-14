import { CameraView, useCameraPermissions } from 'expo-camera';
import Constants from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Lens = 0.5 | 1 | 2;

const IOS_ULTRA = 'AVCaptureDeviceTypeBuiltInUltraWideCamera';
const IOS_TELE = 'AVCaptureDeviceTypeBuiltInTelephotoCamera';
const IOS_TRIPLE = 'AVCaptureDeviceTypeBuiltInTripleCamera';
const IOS_DUAL_WIDE = 'AVCaptureDeviceTypeBuiltInDualWideCamera';

/**
 * Same stops as CROS Inspect. On a combined iPhone camera, factor 1 is 0.5×
 * and factor 4 is 2×. 1× stays on the wide lens at zoom 0.
 */
const IOS_VIRTUAL_2X_ZOOM = Math.log(4) / Math.log(123.75);
const WIDE_ONLY_HIGH_MAX = new Set(['iPhone14,6', 'iPhone17,5', 'iPhone18,4']);

function iosMachineId(): string {
  const ios = Constants.platform?.ios as { platform?: string } | undefined;
  return ios?.platform ?? '';
}

function cameraStop(lens: Lens, deviceTypes: readonly string[]): { selectedLens: string; zoom: number } {
  if (Platform.OS !== 'ios') {
    if (lens === 2) return { selectedLens: '', zoom: 0.2 };
    return { selectedLens: '', zoom: 0 };
  }
  const has = (id: string) => deviceTypes.includes(id);
  const virtual = has(IOS_TRIPLE) ? IOS_TRIPLE : has(IOS_DUAL_WIDE) ? IOS_DUAL_WIDE : '';
  if ((lens === 0.5 || lens === 2) && virtual) {
    return { selectedLens: virtual, zoom: lens === 2 ? IOS_VIRTUAL_2X_ZOOM : 0 };
  }
  if (lens === 0.5 && has(IOS_ULTRA)) return { selectedLens: IOS_ULTRA, zoom: 0 };
  if (lens === 2 && has(IOS_TELE)) return { selectedLens: IOS_TELE, zoom: 0 };
  if (lens === 2) {
    const wideMax = WIDE_ONLY_HIGH_MAX.has(iosMachineId()) ? 123.75 : 16;
    return { selectedLens: '', zoom: Math.log(2) / Math.log(wideMax) };
  }
  return { selectedLens: '', zoom: 0 };
}

function cameraIsBusy(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return lower.includes('not ready yet') || lower.includes('cameranotready');
}

export function IssueCamera({
  visible,
  remaining,
  onClose,
  onPhotos,
}: {
  visible: boolean;
  remaining: number;
  onClose: () => void;
  onPhotos: (uris: string[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);
  const zoomNudgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shotsRef = useRef<string[]>([]);
  const readyRef = useRef(false);
  const snappingRef = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lens, setLens] = useState<Lens>(1);
  const [deviceTypes, setDeviceTypes] = useState<string[]>([]);
  const [zoomNudge, setZoomNudge] = useState(0);
  const [shots, setShots] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    shotsRef.current = [];
    setShots([]);
    setError(null);
    setLens(1);
    setDeviceTypes([]);
    setZoomNudge(0);
    readyRef.current = false;
    setReady(false);
    return () => {
      if (zoomNudgeTimer.current) clearTimeout(zoomNudgeTimer.current);
    };
  }, [visible]);

  const stop = cameraStop(lens, deviceTypes);
  const room = Math.max(0, remaining - shots.length);
  const canAskAgain = permission?.canAskAgain !== false;

  const snap = async () => {
    if (snappingRef.current || !cameraRef.current || busy || !ready || room < 1) return;
    snappingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      let picture: { uri?: string } | undefined;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          picture = await cameraRef.current.takePictureAsync({ quality: 0.5, exif: false });
          break;
        } catch (err) {
          if (!cameraIsBusy(err) || attempt === 3) throw err;
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
      }
      if (!picture?.uri) throw new Error('The camera did not return a photo.');
      const next = [...shotsRef.current, picture.uri];
      shotsRef.current = next;
      setShots(next);
    } catch (err) {
      setError(cameraIsBusy(err) ? 'The camera is still finishing the last photo. Tap the shutter again.' : 'Could not take the photo.');
    } finally {
      snappingRef.current = false;
      setBusy(false);
    }
  };

  const finish = () => {
    if (shotsRef.current.length === 0) return;
    onPhotos(shotsRef.current);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        {!permission ? (
          <View style={[styles.center, { paddingTop: insets.top + 24 }]}>
            <ActivityIndicator color="#35ba8a" />
          </View>
        ) : !permission.granted ? (
          <View style={[styles.center, { paddingTop: insets.top + 24 }]}>
            <Text style={styles.title}>Camera access</Text>
            <Text style={styles.body}>CROSSUB uses the camera when you photograph a repair. You can still choose a photo from your library.</Text>
            {canAskAgain ? (
              <Pressable onPress={() => void requestPermission()} style={styles.primary}>
                <Text style={styles.primaryText}>Allow camera</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => void Linking.openSettings()} style={styles.primary}>
                <Text style={styles.primaryText}>Open Settings</Text>
              </Pressable>
            )}
            <Pressable onPress={onClose} style={styles.secondary}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <CameraView
              ref={cameraRef}
              style={styles.preview}
              facing="back"
              selectedLens={Platform.OS === 'ios' ? stop.selectedLens : undefined}
              zoom={Math.min(1, stop.zoom + zoomNudge)}
              onAvailableLensesChanged={(event) => {
                setDeviceTypes(event.lenses.map((item) => item.deviceType));
              }}
              onCameraReady={() => {
                readyRef.current = true;
                setReady(true);
                void cameraRef.current
                  ?.getAvailableLensesAsync()
                  .then((available) => setDeviceTypes(available.map((item) => item.deviceType)))
                  .catch(() => setDeviceTypes([]));
                if (Platform.OS !== 'android') return;
                if (zoomNudgeTimer.current) clearTimeout(zoomNudgeTimer.current);
                setZoomNudge(0.001);
                zoomNudgeTimer.current = setTimeout(() => setZoomNudge(0), 400);
              }}
            />
            {!ready ? (
              <View style={styles.readyMask} pointerEvents="none">
                <ActivityIndicator color="#35ba8a" />
                <Text style={styles.readyText}>Starting camera...</Text>
              </View>
            ) : null}
            <View style={[styles.topBar, { top: insets.top + 12 }]}>
              <Pressable onPress={onClose} style={styles.chip}>
                <Text style={styles.chipText}>Cancel</Text>
              </Pressable>
              <View style={styles.lensRow}>
                {([0.5, 1, 2] as const).map((value) => (
                  <Pressable key={value} onPress={() => setLens(value)} style={[styles.lens, lens === value && styles.lensOn]}>
                    <Text style={[styles.lensText, lens === value && styles.lensTextOn]}>{value}x</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.topSpacer} />
            </View>
            <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Text style={styles.hint}>
                {shots.length}/{remaining} · 0.5x, 1x and 2x
              </Text>
              <View style={styles.bar}>
                <View style={styles.spacer} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Take photo"
                  disabled={busy || !ready || room < 1}
                  onPress={() => void snap()}
                  style={[styles.shutter, (busy || !ready || room < 1) && styles.disabled]}
                >
                  <View style={styles.shutterInner} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Use photos"
                  disabled={shots.length === 0}
                  onPress={finish}
                  style={[styles.use, shots.length === 0 && styles.disabled]}
                >
                  <Text style={styles.useText}>Use photos</Text>
                </Pressable>
              </View>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111' },
  preview: { flex: 1 },
  center: { flex: 1, paddingHorizontal: 24, gap: 12 },
  title: { color: '#fff', fontSize: 22, fontWeight: '700' },
  body: { color: '#d7d7d7', fontSize: 15, lineHeight: 21 },
  primary: { alignSelf: 'flex-start', backgroundColor: '#35ba8a', borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12, marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '700' },
  secondary: { alignSelf: 'flex-start', paddingVertical: 12 },
  secondaryText: { color: '#f4f4f4', fontWeight: '600' },
  readyMask: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 8 },
  readyText: { color: '#fff', fontWeight: '600' },
  topBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: '#f4f4f4', fontSize: 12, fontWeight: '600' },
  topSpacer: { minWidth: 72 },
  lensRow: { flexDirection: 'row', gap: 8, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, padding: 4 },
  lens: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  lensOn: { backgroundColor: '#35ba8a' },
  lensText: { color: '#f4f4f4', fontWeight: '700', fontSize: 13 },
  lensTextOn: { color: '#111' },
  footer: { backgroundColor: '#111' },
  hint: { color: '#b8b8b8', fontSize: 12, textAlign: 'center', paddingTop: 10 },
  error: { color: '#f07171', textAlign: 'center', paddingHorizontal: 24, paddingTop: 8 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 12 },
  shutter: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: '#f4f4f4', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#f4f4f4' },
  spacer: { minWidth: 88 },
  use: { minWidth: 88, alignItems: 'flex-end' },
  useText: { color: '#35ba8a', fontWeight: '700' },
  disabled: { opacity: 0.45 },
});

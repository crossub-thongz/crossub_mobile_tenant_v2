import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { systemAccessAgreement } from '@/src/api/auth';
import { docxToHtml } from '@/src/api/docx-text';
import { fetchAuthedBytes } from '@/src/api/files';
import { colors } from '@/src/theme';
import { BackButton } from '@/src/ui/ui';

function apiDocumentPath(path: string): string {
  if (path.startsWith('/api/')) return path;
  if (path.startsWith('/')) return `/api${path}`;
  return '/api/auth/system-access-agreement/document';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export default function AgreementDocumentScreen() {
  const [pdfUri, setPdfUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const view = await systemAccessAgreement();
        const file = await fetchAuthedBytes(apiDocumentPath(view.documentPath));
        const isPdf = file.mimeType.includes('pdf') || view.fileName.toLowerCase().endsWith('.pdf');
        const uri = isPdf
          ? await writePdf(file.bytes)
          : (await Print.printToFileAsync({ html: docxToHtml(file.bytes) })).uri;
        if (!cancelled) setPdfUri(uri);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not open the agreement.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const readRoot = pdfUri ? pdfUri.slice(0, pdfUri.lastIndexOf('/')) : undefined;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.bar}>
        <BackButton fallback="/help/agreement" />
      </View>
      {loading ? <ActivityIndicator color={colors.green} style={styles.spinner} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {pdfUri ? (
        <WebView
          style={styles.pdf}
          source={{ uri: pdfUri }}
          originWhitelist={['*']}
          allowingReadAccessToURL={readRoot}
        />
      ) : null}
    </SafeAreaView>
  );
}

async function writePdf(bytes: Uint8Array): Promise<string> {
  const dir = FileSystem.cacheDirectory;
  if (!dir) throw new Error('This device cannot open the agreement yet.');
  const uri = `${dir}system-access-agreement.pdf`;
  await FileSystem.writeAsStringAsync(uri, bytesToBase64(bytes), { encoding: FileSystem.EncodingType.Base64 });
  return uri;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  bar: { paddingHorizontal: 16, paddingBottom: 8 },
  spinner: { marginTop: 24 },
  error: { color: colors.danger, fontSize: 13, paddingHorizontal: 16 },
  pdf: { flex: 1, backgroundColor: '#fff' },
});

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Phones: write to the app's cache and open the share sheet (Save to Files, AirDrop, Drive…). */
export async function savePdf(bytes: Uint8Array, filename: string): Promise<void> {
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: filename,
  });
}

/** Remove books left in the cache from earlier exports (they are plaintext). */
export function clearSavedPdfs(): void {
  for (const item of Paths.cache.list()) {
    if (item instanceof File && item.name.startsWith('limy-') && item.name.endsWith('.pdf')) {
      try {
        item.delete();
      } catch {
        // already gone
      }
    }
  }
}

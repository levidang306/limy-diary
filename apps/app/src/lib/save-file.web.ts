/** Web: hand the PDF to the browser as a download. Nothing is uploaded anywhere. */
export async function savePdf(bytes: Uint8Array, filename: string): Promise<void> {
  const url = URL.createObjectURL(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser time to start the download before releasing the memory.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function clearSavedPdfs(): void {}

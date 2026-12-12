import { Capacitor, registerPlugin } from '@capacitor/core';

interface NativeFileBridgePlugin {
  saveFile(options: {
    fileName: string;
    mimeType: string;
    base64Data: string;
  }): Promise<{
    saved: boolean;
    fileName: string;
    uri: string;
    location: string;
  }>;
  printWebView(options?: { jobName?: string }): Promise<{ started: boolean }>;
}

const NativeFileBridge =
  registerPlugin<NativeFileBridgePlugin>('NativeFileBridge');

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.substring(commaIdx + 1) : result);
    };
    reader.onerror = () =>
      reject(reader.error || new Error('Failed to read file data.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Downloads a Blob cleanly in both web browsers and Capacitor Android WebView.
 * On Android, delegates to NativeFileBridge to write directly into Downloads.
 */
export async function saveBlobFile(
  blob: Blob,
  fileName: string,
  mimeType?: string
): Promise<void> {
  const effectiveMime = mimeType || blob.type || 'application/octet-stream';

  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToBase64(blob);
    await NativeFileBridge.saveFile({
      fileName,
      mimeType: effectiveMime,
      base64Data,
    });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Triggers native Android PrintManager (with A4 PDF support) inside Capacitor,
 * or standard window.print() in desktop/mobile browsers.
 */
export function printCurrentDocument(jobName = 'Govt_Document'): void {
  if (Capacitor.isNativePlatform()) {
    NativeFileBridge.printWebView({ jobName }).catch(() => {
      window.print();
    });
    return;
  }
  window.print();
}

/**
 * Normalizes and compresses an uploaded handwritten signature image file (PNG, JPG, WebP, etc.)
 * into a crisp, lightweight data URL (max 340x130 px, typically 8-28 KB) so it renders cleanly
 * above the sender's name in A4 Preview, embeds reliably in exported DOCX files, and persists
 * safely across IndexedDB and Firestore document payloads.
 */
export async function normalizeSignatureImageFile(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ফাইলটি পড়া যায়নি।'));
      }
    };
    reader.onerror = () => reject(new Error('স্বাক্ষরের ছবি পড়তে সমস্যা হয়েছে।'));
    reader.readAsDataURL(file);
  });

  return normalizeSignatureDataUrl(rawDataUrl);
}

export async function normalizeSignatureDataUrl(rawDataUrl: string): Promise<string> {
  if (!rawDataUrl || !rawDataUrl.startsWith('data:image/')) {
    return rawDataUrl;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = rawDataUrl;
    });

    const naturalW = img.naturalWidth || img.width || 320;
    const naturalH = img.naturalHeight || img.height || 120;
    const maxW = 340;
    const maxH = 130;
    const ratio = Math.min(maxW / naturalW, maxH / naturalH, 1);
    const targetW = Math.max(24, Math.round(naturalW * ratio));
    const targetH = Math.max(16, Math.round(naturalH * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;

    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer PNG to preserve transparent backgrounds for signatures
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= 55000) {
      return pngUrl;
    }

    // If PNG is very dense (e.g. textured paper photo), flatten to crisp JPEG on white
    const jpegCanvas = document.createElement('canvas');
    jpegCanvas.width = targetW;
    jpegCanvas.height = targetH;
    const jCtx = jpegCanvas.getContext('2d');
    if (!jCtx) return pngUrl;
    jCtx.fillStyle = '#ffffff';
    jCtx.fillRect(0, 0, targetW, targetH);
    jCtx.drawImage(img, 0, 0, targetW, targetH);
    const jpegUrl = jpegCanvas.toDataURL('image/jpeg', 0.85);
    return jpegUrl.length < pngUrl.length ? jpegUrl : pngUrl;
  } catch {
    return rawDataUrl;
  }
}

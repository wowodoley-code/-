/**
 * Fast client-side image compressor for food scanner, label scanner and glucometer OCR.
 * Resizes camera photos down to max 1280px dimension and converts to an optimized JPEG.
 * Reduces upload payload from ~10MB to ~150-250KB in milliseconds for near-instant AI analysis.
 */
export async function compressImageForAI(
  fileOrBase64: File | string,
  maxWidth = 1024,
  maxHeight = 1024,
  quality = 0.82
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    let objectUrlToRevoke: string | null = null;

    const processImage = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (!width || !height) {
          if (typeof fileOrBase64 === 'string') {
            resolve({ base64: fileOrBase64, mimeType: 'image/jpeg' });
          } else {
            const reader = new FileReader();
            reader.onload = () => resolve({ base64: reader.result as string, mimeType: fileOrBase64.type || 'image/jpeg' });
            reader.onerror = reject;
            reader.readAsDataURL(fileOrBase64);
          }
          return;
        }

        // Calculate scaled dimensions keeping aspect ratio
        if (width > maxWidth || height > maxHeight) {
          if (width / height > maxWidth / maxHeight) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          if (typeof fileOrBase64 === 'string') {
            resolve({ base64: fileOrBase64, mimeType: 'image/jpeg' });
          } else {
            const reader = new FileReader();
            reader.onload = () => resolve({ base64: reader.result as string, mimeType: fileOrBase64.type || 'image/jpeg' });
            reader.onerror = reject;
            reader.readAsDataURL(fileOrBase64);
          }
          return;
        }

        // Draw white background in case of transparent PNG/WebP
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        if (objectUrlToRevoke) {
          URL.revokeObjectURL(objectUrlToRevoke);
        }
        resolve({ base64: compressedDataUrl, mimeType: 'image/jpeg' });
      } catch (e) {
        console.warn('Canvas compression error:', e);
        if (typeof fileOrBase64 === 'string') {
          resolve({ base64: fileOrBase64, mimeType: 'image/jpeg' });
        } else {
          const reader = new FileReader();
          reader.onload = () => resolve({ base64: reader.result as string, mimeType: fileOrBase64.type || 'image/jpeg' });
          reader.onerror = reject;
          reader.readAsDataURL(fileOrBase64);
        }
      }
    };

    img.onload = processImage;
    img.onerror = (err) => {
      console.warn('Image load error during compression, using fallback', err);
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
      if (typeof fileOrBase64 === 'string') {
        resolve({ base64: fileOrBase64, mimeType: 'image/jpeg' });
      } else {
        const reader = new FileReader();
        reader.onload = () => resolve({ base64: reader.result as string, mimeType: fileOrBase64.type || 'image/jpeg' });
        reader.onerror = reject;
        reader.readAsDataURL(fileOrBase64);
      }
    };

    if (typeof fileOrBase64 === 'string') {
      img.src = fileOrBase64;
    } else {
      objectUrlToRevoke = URL.createObjectURL(fileOrBase64);
      img.src = objectUrlToRevoke;
    }
  });
}

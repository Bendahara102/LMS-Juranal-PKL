export interface ImageCompressionOptions {
  maxDimension?: number;
  quality?: number;
  minQuality?: number;
  maxSizeBytes?: number;
}

export interface CompressedFileResult {
  file: File;
  compressed: boolean;
  originalBytes: number;
  finalBytes: number;
  width?: number;
  height?: number;
}

/**
 * Pure aspect-ratio preserving dimension scaler for client-side image compression.
 * Never upscales images that are already within maxDimension.
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension: number = 1280
): { width: number; height: number; scaled: boolean } {
  if (width <= 0 || height <= 0 || maxDimension <= 0) {
    return { width: Math.max(0, width), height: Math.max(0, height), scaled: false };
  }
  if (width <= maxDimension && height <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height), scaled: false };
  }
  if (width >= height) {
    const ratio = maxDimension / width;
    return {
      width: maxDimension,
      height: Math.max(1, Math.round(height * ratio)),
      scaled: true,
    };
  }
  const ratio = maxDimension / height;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: maxDimension,
    scaled: true,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal memuat gambar untuk kompresi.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Automatically compresses image files on the client before uploading to Supabase Storage
 * (bucket: pkl-uploads) so storage quota is conserved and mobile uploads finish fast.
 * Non-image files (e.g., PDF/DOCX) are returned untouched.
 */
export async function compressImageFile(
  file: File,
  options: ImageCompressionOptions = {}
): Promise<CompressedFileResult> {
  const originalBytes = file.size;

  // Only compress raster image files (skip PDF, DOCX, SVG, GIF)
  if (
    !file.type.startsWith('image/') ||
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif' ||
    typeof document === 'undefined'
  ) {
    return {
      file,
      compressed: false,
      originalBytes,
      finalBytes: originalBytes,
    };
  }

  const maxDimension = options.maxDimension ?? 1280;
  const initialQuality = options.quality ?? 0.78;
  const minQuality = options.minQuality ?? 0.45;
  const maxSizeBytes = options.maxSizeBytes ?? 420 * 1024; // ~420 KB target

  try {
    const img = await loadImageElement(file);
    const target = computeScaledDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      maxDimension
    );

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes };
    }

    // Fill white backdrop for transparent PNGs converted to JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.drawImage(img, 0, 0, target.width, target.height);

    const outputMime = 'image/jpeg';
    let quality = initialQuality;
    let bestBlob = await canvasToBlob(canvas, outputMime, quality);

    // Step down quality gently until within maxSizeBytes or minQuality
    while (bestBlob && bestBlob.size > maxSizeBytes && quality > minQuality) {
      quality = Math.max(minQuality, Number((quality - 0.1).toFixed(2)));
      const nextBlob = await canvasToBlob(canvas, outputMime, quality);
      if (nextBlob) bestBlob = nextBlob;
    }

    if (!bestBlob) {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes };
    }

    // Keep original if compression did not reduce size and dimensions were not scaled
    if (bestBlob.size >= originalBytes && !target.scaled) {
      return {
        file,
        compressed: false,
        originalBytes,
        finalBytes: originalBytes,
        width: target.width,
        height: target.height,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'dokumentasi';
    const compressedFile = new File([bestBlob], `${baseName}.jpg`, {
      type: outputMime,
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      compressed: true,
      originalBytes,
      finalBytes: compressedFile.size,
      width: target.width,
      height: target.height,
    };
  } catch {
    return {
      file,
      compressed: false,
      originalBytes,
      finalBytes: originalBytes,
    };
  }
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { compressImageFile, formatFileSize } from '../utils/imageCompression';

export const SUPABASE_STORAGE_BUCKET = 'pkl-uploads';

export type UploadFolder = 'journals' | 'materials' | 'submissions' | 'branding';

const supabaseUrl = (import.meta.env?.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey =
  (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('YOUR_SUPABASE')
);

/**
 * Pure in-memory storage adapter for Supabase Auth so zero data is ever read from
 * or written to browser localStorage.
 */
export function createInMemoryAuthStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

const memoryAuthStorage = createInMemoryAuthStorage();

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: memoryAuthStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export interface ConnectionCheckResult {
  connected: boolean;
  mode: 'supabase' | 'demo';
  message: string;
  checkedAt: string;
}

export interface UploadedAssetResult {
  url: string;
  fileName: string;
  storageSource: 'supabase' | 'demo';
  bucket: string;
  path: string | null;
  compressed: boolean;
  originalBytes: number;
  finalBytes: number;
  warning?: string;
}

export function buildStorageObjectPath(folder: UploadFolder, fileName: string): string {
  const safeExt =
    fileName
      .split('.')
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'bin';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${folder}/${Date.now()}-${rand}.${safeExt}`;
}

export async function testSupabaseConnection(): Promise<ConnectionCheckResult> {
  const checkedAt = new Date().toISOString();
  if (!supabase || !isSupabaseConfigured) {
    return {
      connected: false,
      mode: 'demo',
      message:
        'VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum diisi. Aplikasi berjalan sementara di memori sesi tanpa localStorage.',
      checkedAt,
    };
  }

  try {
    const { error } = await supabase.from('school_settings').select('id').limit(1);
    if (error) {
      return {
        connected: false,
        mode: 'supabase',
        message: `Terkoneksi ke proyek Supabase, namun tabel belum siap atau RLS membatasi akses: ${error.message}`,
        checkedAt,
      };
    }
    return {
      connected: true,
      mode: 'supabase',
      message: `Koneksi Supabase PostgreSQL, Auth & Storage (${SUPABASE_STORAGE_BUCKET}) aktif (GET/POST langsung tanpa localStorage).`,
      checkedAt,
    };
  } catch (err) {
    return {
      connected: false,
      mode: 'supabase',
      message:
        err instanceof Error
          ? `Gagal menghubungi server Supabase: ${err.message}`
          : 'Gagal menghubungi server Supabase.',
      checkedAt,
    };
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => reject(new Error('Gagal membaca file yang diunggah.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Automatically compresses image files on the client and uploads them to Supabase Storage
 * bucket `pkl-uploads` when configured. Falls back cleanly to an in-memory Data URL
 * if Supabase Storage is not configured or bucket policies fail.
 */
export async function uploadAssetFile(
  file: File,
  folder: UploadFolder = 'journals'
): Promise<UploadedAssetResult> {
  const processed = await compressImageFile(file);
  const uploadFile = processed.file;

  let storageWarning: string | undefined;

  if (supabase && isSupabaseConfigured) {
    const objectPath = buildStorageObjectPath(folder, uploadFile.name);
    try {
      const { error } = await supabase.storage
        .from(SUPABASE_STORAGE_BUCKET)
        .upload(objectPath, uploadFile, {
          contentType: uploadFile.type || undefined,
          upsert: true,
        });
      if (!error) {
        const { data } = supabase.storage
          .from(SUPABASE_STORAGE_BUCKET)
          .getPublicUrl(objectPath);
        return {
          url: data.publicUrl,
          fileName: uploadFile.name,
          storageSource: 'supabase',
          bucket: SUPABASE_STORAGE_BUCKET,
          path: objectPath,
          compressed: processed.compressed,
          originalBytes: processed.originalBytes,
          finalBytes: processed.finalBytes,
        };
      }
      storageWarning = error.message;
    } catch (err) {
      storageWarning =
        err instanceof Error ? err.message : 'Gagal mengunggah ke Supabase Storage.';
    }
  }

  const dataUrl = await fileToDataUrl(uploadFile);
  return {
    url: dataUrl,
    fileName: uploadFile.name,
    storageSource: 'demo',
    bucket: SUPABASE_STORAGE_BUCKET,
    path: null,
    compressed: processed.compressed,
    originalBytes: processed.originalBytes,
    finalBytes: processed.finalBytes,
    warning: storageWarning,
  };
}

export function formatUploadFeedback(
  uploaded: UploadedAssetResult,
  label: string
): { message: string; type: 'success' | 'error' | 'info' } {
  const sizeSummary = uploaded.compressed
    ? `${formatFileSize(uploaded.originalBytes)} → ${formatFileSize(uploaded.finalBytes)}`
    : formatFileSize(uploaded.finalBytes);

  if (uploaded.storageSource === 'supabase') {
    return {
      type: 'success',
      message: uploaded.compressed
        ? `${label} dikompresi (${sizeSummary}) & diunggah ke bucket ${uploaded.bucket}.`
        : `${label} (${sizeSummary}) berhasil diunggah ke bucket ${uploaded.bucket}.`,
    };
  }

  if (uploaded.warning) {
    return {
      type: 'error',
      message: `Upload ke bucket ${uploaded.bucket} gagal (${uploaded.warning}). Pratinjau sementara digunakan (${sizeSummary}).`,
    };
  }

  return {
    type: 'success',
    message: uploaded.compressed
      ? `${label} dikompresi otomatis (${sizeSummary}) & siap disimpan.`
      : `${label} (${sizeSummary}) siap disimpan.`,
  };
}

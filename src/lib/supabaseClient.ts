import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { compressImageFile, formatFileSize } from '../utils/imageCompression';

declare const __SUPABASE_URL__: string | undefined;
declare const __SUPABASE_ANON_KEY__: string | undefined;

export const SUPABASE_STORAGE_BUCKET = 'pkl-uploads';

export type UploadFolder = 'journals' | 'materials' | 'submissions' | 'branding';

export interface ResolvedSupabaseCredentials {
  url: string;
  anonKey: string;
  hasUrl: boolean;
  hasKey: boolean;
  isConfigured: boolean;
}

function cleanEnvValue(raw: string | undefined | null): string {
  if (!raw) return '';
  return String(raw).trim().replace(/^["']+|["']+$/g, '').trim();
}

function normalizeSupabaseUrl(raw: string): string {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return '';
  if (/YOUR_SUPABASE|YOUR_PROJECT_REF/i.test(cleaned)) return '';
  if (/^https?:\/\//i.test(cleaned)) return cleaned.replace(/\/+$/, '');
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(cleaned)) {
    return `https://${cleaned.replace(/\/+$/, '')}`;
  }
  return '';
}

function normalizeSupabaseKey(raw: string): string {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return '';
  if (/YOUR_SUPABASE|YOUR_ANON_KEY/i.test(cleaned)) return '';
  return cleaned;
}

/**
 * Resolves public Supabase URL and anon/publishable key across standard Vite,
 * Supabase Dashboard Publishable Key, and Vercel/Netlify Marketplace Integration names.
 */
export function resolveSupabaseCredentials(
  envRecord: Record<string, string | undefined>,
  fallbackDefined?: { url?: string; anonKey?: string }
): ResolvedSupabaseCredentials {
  const urlCandidates = [
    envRecord.VITE_SUPABASE_URL,
    envRecord.NEXT_PUBLIC_SUPABASE_URL,
    envRecord.SUPABASE_URL,
    fallbackDefined?.url,
  ];
  const keyCandidates = [
    envRecord.VITE_SUPABASE_ANON_KEY,
    envRecord.VITE_SUPABASE_PUBLISHABLE_KEY,
    envRecord.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY,
    envRecord.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    envRecord.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    envRecord.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY,
    envRecord.SUPABASE_ANON_KEY,
    envRecord.SUPABASE_PUBLISHABLE_KEY,
    fallbackDefined?.anonKey,
  ];

  const url = urlCandidates.map((v) => normalizeSupabaseUrl(v ?? '')).find(Boolean) ?? '';
  const anonKey = keyCandidates.map((v) => normalizeSupabaseKey(v ?? '')).find(Boolean) ?? '';

  return {
    url,
    anonKey,
    hasUrl: Boolean(url),
    hasKey: Boolean(anonKey),
    isConfigured: Boolean(url && anonKey),
  };
}

const resolvedCredentials = resolveSupabaseCredentials(
  (import.meta.env ?? {}) as Record<string, string | undefined>,
  {
    url: typeof __SUPABASE_URL__ !== 'undefined' ? __SUPABASE_URL__ : '',
    anonKey: typeof __SUPABASE_ANON_KEY__ !== 'undefined' ? __SUPABASE_ANON_KEY__ : '',
  }
);

const supabaseUrl = resolvedCredentials.url;
const supabaseAnonKey = resolvedCredentials.anonKey;

export const supabaseConfigStatus = {
  hasUrl: resolvedCredentials.hasUrl,
  hasKey: resolvedCredentials.hasKey,
};

export const isSupabaseConfigured = resolvedCredentials.isConfigured;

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

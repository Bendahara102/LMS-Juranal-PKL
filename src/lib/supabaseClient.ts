import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('YOUR_SUPABASE')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export interface ConnectionCheckResult {
  connected: boolean;
  mode: 'supabase' | 'demo';
  message: string;
  checkedAt: string;
}

export async function testSupabaseConnection(): Promise<ConnectionCheckResult> {
  const checkedAt = new Date().toISOString();
  if (!supabase || !isSupabaseConfigured) {
    return {
      connected: false,
      mode: 'demo',
      message:
        'VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum diisi. Aplikasi berjalan otomatis pada Mode Demo/Preview (penyimpanan lokal browser).',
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
      message: 'Koneksi Supabase PostgreSQL & API aktif dan siap digunakan.',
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

/**
 * Uploads a file to Supabase Storage when configured, or converts it to a compact Data URL
 * in Demo Mode so previews and PDF exports work immediately.
 */
export async function uploadAssetFile(
  file: File,
  bucket: 'pkl-photos' | 'lms-materials'
): Promise<{ url: string; fileName: string }> {
  if (supabase && isSupabaseConfigured) {
    const ext = file.name.split('.').pop() || 'bin';
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      upsert: true,
    });
    if (!error) {
      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      return { url: data.publicUrl, fileName: file.name };
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        url: typeof reader.result === 'string' ? reader.result : '',
        fileName: file.name,
      });
    };
    reader.onerror = () => reject(new Error('Gagal membaca file yang diunggah.'));
    reader.readAsDataURL(file);
  });
}

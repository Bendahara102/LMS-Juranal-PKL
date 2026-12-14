import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeScaledDimensions,
  formatFileSize,
} from './imageCompression';
import {
  createUuid,
  fetchAllLmsDataFromSupabase,
  isUuid,
  normalizeJournalRow,
  normalizePgTime,
  normalizeScheduleRow,
} from '../lib/supabaseRepository';
import {
  buildStorageObjectPath,
  createInMemoryAuthStorage,
  formatUploadFeedback,
  resolveSupabaseCredentials,
  SUPABASE_STORAGE_BUCKET,
} from '../lib/supabaseClient';
import {
  isInitialDemoAllowed,
  resolveDemoEnabled,
} from './appMode';
import type { SchoolSettings } from '../types/lms';

const FALLBACK_SETTINGS: SchoolSettings = {
  id: '00000000-0000-4000-8000-000000000001',
  school_name: "SMKS Ma'arif 1 Sendang Agung",
  foundation_name: "YAYASAN / LEMBAGA PENDIDIKAN MA'ARIF NU",
  address: 'Jl. Pendidikan No. 12, Sendang Agung',
  headmaster_name: 'Drs. H. Ahmad Fauzi, M.Pd.',
  headmaster_nip: '19680514 199403 1 006',
  pkl_start_date: '2026-10-26',
  pkl_end_date: '2027-01-23',
  logo_url: '',
  late_tolerance_minutes: 15,
};

test('computeScaledDimensions scales large photos while preserving aspect ratio and never upscales small ones', () => {
  assert.deepEqual(computeScaledDimensions(4000, 3000, 1280), {
    width: 1280,
    height: 960,
    scaled: true,
  });
  assert.deepEqual(computeScaledDimensions(2400, 3200, 1280), {
    width: 960,
    height: 1280,
    scaled: true,
  });
  assert.deepEqual(computeScaledDimensions(800, 600, 1280), {
    width: 800,
    height: 600,
    scaled: false,
  });
});

test('formatFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(184 * 1024), '184 KB');
  assert.equal(formatFileSize(2.5 * 1024 * 1024), '2.50 MB');
});

test('createUuid produces valid PostgreSQL UUIDs and isUuid validates properly', () => {
  const id = createUuid();
  assert.equal(isUuid(id), true);
  assert.equal(isUuid('usr-siswa-1'), false);
  assert.equal(isUuid(null), false);
});

test('PostgreSQL time and row normalizers trim HH:MM:SS cleanly to HH:MM', () => {
  assert.equal(normalizePgTime('08:00:00'), '08:00');
  assert.equal(normalizePgTime('16:30'), '16:30');

  const sch = normalizeScheduleRow({
    id: '11111111-1111-4111-8111-111111111111',
    subject_id: '22222222-2222-4222-8222-222222222222',
    kelas: 'XI TKJ 1',
    day_of_week: 1,
    start_time: '08:00:00',
    end_time: '09:30:00',
  });
  assert.equal(sch.start_time, '08:00');
  assert.equal(sch.end_time, '09:30');

  const jrn = normalizeJournalRow({
    id: '33333333-3333-4333-8333-333333333333',
    student_id: '44444444-4444-4444-8444-444444444444',
    journal_date: '2026-12-12',
    dudi_name: 'PT Telkom Akses',
    work_start: '08:00:00',
    work_end: '16:00:00',
    activity: 'Konfigurasi ONT',
    photo_url: 'https://example.supabase.co/storage/v1/object/public/pkl-uploads/journals/1.jpg',
    status: 'approved',
    mentor_note: 'Bagus',
  });
  assert.equal(jrn.work_start, '08:00');
  assert.equal(jrn.work_end, '16:00');
});

test('Supabase storage helpers target bucket pkl-uploads and format compression toasts cleanly', () => {
  assert.equal(SUPABASE_STORAGE_BUCKET, 'pkl-uploads');
  const path = buildStorageObjectPath('journals', 'Foto Kegiatan.JPG');
  assert.ok(path.startsWith('journals/'));
  assert.ok(path.endsWith('.jpg'));

  const okFeedback = formatUploadFeedback(
    {
      url: 'https://example.supabase.co/storage/v1/object/public/pkl-uploads/journals/test.jpg',
      fileName: 'foto.jpg',
      storageSource: 'supabase',
      bucket: SUPABASE_STORAGE_BUCKET,
      path: 'journals/test.jpg',
      compressed: true,
      originalBytes: 2 * 1024 * 1024,
      finalBytes: 200 * 1024,
    },
    'Foto dokumentasi PKL'
  );
  assert.equal(okFeedback.type, 'success');
  assert.ok(okFeedback.message.includes('pkl-uploads'));
  assert.ok(okFeedback.message.includes('2.00 MB → 200 KB'));

  const errFeedback = formatUploadFeedback(
    {
      url: 'data:image/jpeg;base64,abc',
      fileName: 'foto.jpg',
      storageSource: 'demo',
      bucket: SUPABASE_STORAGE_BUCKET,
      path: null,
      compressed: true,
      originalBytes: 1024 * 1024,
      finalBytes: 150 * 1024,
      warning: 'Bucket not found',
    },
    'Foto dokumentasi PKL'
  );
  assert.equal(errFeedback.type, 'error');
  assert.ok(errFeedback.message.includes('Bucket not found'));
});

test('fetchAllLmsDataFromSupabase hydrates all tables in parallel and reports errors cleanly', async () => {
  const mockTables: Record<string, unknown[]> = {
    profiles: [
      {
        id: '10000000-0000-4000-8000-000000000001',
        full_name: 'Admin Kurikulum',
        email: 'admin@smk.sch.id',
        role: 'admin',
        nip_nisn: '19700101',
      },
    ],
    dudi_partners: [
      {
        id: '20000000-0000-4000-8000-000000000001',
        name: 'PT Telkom Akses',
        address: 'Lampung Tengah',
        mentor_field_name: 'Pak Hendra',
        phone: '081234',
        jurusan: 'TKJ',
      },
    ],
    subjects: [],
    schedules: [
      {
        id: '30000000-0000-4000-8000-000000000001',
        subject_id: '30000000-0000-4000-8000-000000000002',
        kelas: 'XI TKJ 1',
        day_of_week: 2,
        start_time: '09:00:00',
        end_time: '10:30:00',
      },
    ],
    learning_sessions: [],
    student_attendances: [],
    task_submissions: [],
    pkl_journals: [],
    school_settings: [FALLBACK_SETTINGS],
  };

  const mockClient = {
    from(table: string) {
      return {
        select() {
          return {
            order: async () => ({ data: mockTables[table] ?? [], error: null }),
            limit: async () => ({ data: mockTables[table] ?? [], error: null }),
          };
        },
      };
    },
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = await fetchAllLmsDataFromSupabase(mockClient as any, FALLBACK_SETTINGS);
  assert.equal(res.ok, true);
  assert.equal(res.data?.profiles.length, 1);
  assert.equal(res.data?.dudiPartners.length, 1);
  assert.equal(res.data?.schedules[0].start_time, '09:00');
  assert.equal(res.totalRecords, 2);

  // Error case when a core table returns PostgreSQL error
  const failingClient = {
    from(table: string) {
      return {
        select() {
          const fail =
            table === 'pkl_journals'
              ? { data: null, error: { message: 'relation "public.pkl_journals" does not exist' } }
              : { data: [], error: null };
          return {
            order: async () => fail,
            limit: async () => fail,
          };
        },
      };
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const failRes = await fetchAllLmsDataFromSupabase(failingClient as any, FALLBACK_SETTINGS);
  assert.equal(failRes.ok, false);
  assert.ok(failRes.error?.includes('pkl_journals'));
});

test('createInMemoryAuthStorage stores, retrieves, and removes session keys purely in memory without localStorage', () => {
  const storage = createInMemoryAuthStorage();
  assert.equal(storage.getItem('sb-session'), null);

  storage.setItem('sb-session', JSON.stringify({ access_token: 'tok-123' }));
  assert.equal(storage.getItem('sb-session'), JSON.stringify({ access_token: 'tok-123' }));

  storage.removeItem('sb-session');
  assert.equal(storage.getItem('sb-session'), null);
});

test('Demo mode automatically disappears in production/GitHub builds and when Supabase is connected', () => {
  // GitHub / production build (npm run build -> isProd = true): Demo MUST be hidden
  assert.equal(isInitialDemoAllowed({ isProd: true }), false);
  assert.equal(resolveDemoEnabled({ isProd: true, supabaseConnected: false }), false);
  assert.equal(resolveDemoEnabled({ isProd: true, supabaseConnected: true }), false);

  // Explicit VITE_ENABLE_DEMO="false" disables Demo even during local dev
  assert.equal(isInitialDemoAllowed({ isProd: false, enableDemoEnv: 'false' }), false);
  assert.equal(
    resolveDemoEnabled({ isProd: false, enableDemoEnv: 'false', supabaseConnected: false }),
    false
  );

  // Connected live Supabase database hides Demo controls automatically even in dev
  assert.equal(resolveDemoEnabled({ isProd: false, supabaseConnected: true }), false);

  // Query ?demo=0 hides Demo controls for testing production behavior
  assert.equal(isInitialDemoAllowed({ isProd: false, queryDemoParam: '0' }), false);
  assert.equal(
    resolveDemoEnabled({ isProd: false, queryDemoParam: '0', supabaseConnected: false }),
    false
  );

  // Local preview before GitHub deployment & before Supabase tables exist: Demo allowed
  assert.equal(isInitialDemoAllowed({ isProd: false }), true);
  assert.equal(resolveDemoEnabled({ isProd: false, supabaseConnected: false }), true);
});

test('resolveSupabaseCredentials supports Vite, Publishable Key, Vercel/Netlify aliases, and strips quotes', () => {
  // Quoted values pasted from .env.example into hosting UI
  const quoted = resolveSupabaseCredentials({
    VITE_SUPABASE_URL: '"https://demo-proj.supabase.co/"',
    VITE_SUPABASE_ANON_KEY: '"eyJhbGciOiJIUzI1NiJ9.token"',
  });
  assert.equal(quoted.isConfigured, true);
  assert.equal(quoted.url, 'https://demo-proj.supabase.co');
  assert.equal(quoted.anonKey, 'eyJhbGciOiJIUzI1NiJ9.token');

  // New Supabase Dashboard publishable key + bare domain without https://
  const publishable = resolveSupabaseCredentials({
    VITE_SUPABASE_URL: 'demo-proj.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_abc123',
  });
  assert.equal(publishable.isConfigured, true);
  assert.equal(publishable.url, 'https://demo-proj.supabase.co');
  assert.equal(publishable.anonKey, 'sb_publishable_abc123');

  // Vercel Supabase Integration aliases via Vite define fallback
  const vercelFallback = resolveSupabaseCredentials(
    {},
    {
      url: 'https://vercel-proj.supabase.co',
      anonKey: 'eyJ.vercel.key',
    }
  );
  assert.equal(vercelFallback.isConfigured, true);
  assert.equal(vercelFallback.url, 'https://vercel-proj.supabase.co');

  // Placeholders must be rejected cleanly
  const placeholder = resolveSupabaseCredentials({
    VITE_SUPABASE_URL: 'https://YOUR_PROJECT_REF.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_KEY',
  });
  assert.equal(placeholder.isConfigured, false);
  assert.equal(placeholder.hasUrl, false);
  assert.equal(placeholder.hasKey, false);
});




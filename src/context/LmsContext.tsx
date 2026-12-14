import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AttendanceStatus,
  DudiPartner,
  JournalStatus,
  LearningSession,
  LmsStoreData,
  PklJournal,
  Profile,
  Schedule,
  SchoolSettings,
  Subject,
  TaskSubmission,
  UserRole,
} from '../types/lms';
import { buildEmptyLmsData, buildInitialDemoData } from '../data/demoSeed';
import {
  getRuntimeDemoEnv,
  isInitialDemoAllowed,
  resolveDemoEnabled,
} from '../utils/appMode';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigStatus,
  testSupabaseConnection,
  type ConnectionCheckResult,
} from '../lib/supabaseClient';
import {
  createUuid,
  fetchAllLmsDataFromSupabase,
  isUuid,
} from '../lib/supabaseRepository';
import {
  computeAttendanceStatusFromSessionOpen,
  getMinutesSinceSessionOpen,
  getWibNow,
  parseWibDateTime,
  recordUniqueStudentAttendance,
  type WibNow,
} from '../utils/wibTime';

export interface SimulatedWibConfig {
  dateStr: string; // YYYY-MM-DD in WIB
  hhmm: string; // HH:MM in WIB
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface LmsContextValue {
  data: LmsStoreData;
  currentUser: Profile | null;
  mode: 'supabase' | 'demo';
  showDemoControls: boolean;
  wibNow: WibNow;
  simulatedWib: SimulatedWibConfig | null;
  canSimulateTime: boolean;
  setSimulatedWib: (dateStr: string, hhmm: string) => void;
  resetSimulatedWib: () => void;
  connectionStatus: ConnectionCheckResult;
  syncingSupabase: boolean;
  toasts: ToastNotice[];
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  refreshConnectionStatus: () => Promise<ConnectionCheckResult>;
  refreshDataFromSupabase: (showToast?: boolean) => Promise<boolean>;
  loginDemoAsRole: (role: UserRole, profileId?: string) => void;
  loginWithEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  resetDemoData: () => void;

  // Admin CRUD
  addProfile: (profile: Omit<Profile, 'id'>) => void;
  updateProfile: (profile: Profile) => void;
  deleteProfile: (id: string) => void;
  addDudiPartner: (partner: Omit<DudiPartner, 'id'>) => void;
  deleteDudiPartner: (id: string) => void;
  addSubject: (subject: Omit<Subject, 'id'>) => void;
  deleteSubject: (id: string) => void;
  addSchedule: (schedule: Omit<Schedule, 'id'>) => void;
  deleteSchedule: (id: string) => void;
  updateSchoolSettings: (settings: SchoolSettings) => void;

  // Teacher KBM & Grading & Journal Validation
  openLearningSession: (payload: {
    schedule_id: string;
    teacher_id: string;
    topic: string;
    material_text: string;
    material_url?: string | null;
    material_file_name?: string | null;
    task_instruction: string;
    task_deadline?: string | null;
  }) => LearningSession;
  closeLearningSession: (sessionId: string) => void;
  setStudentAttendanceStatus: (
    sessionId: string,
    studentId: string,
    status: AttendanceStatus
  ) => void;
  gradeTaskSubmission: (
    submissionId: string,
    score: number,
    feedback: string
  ) => void;
  validatePklJournal: (
    journalId: string,
    status: JournalStatus,
    mentorNote: string
  ) => void;

  // Student Classroom Check-in, Task Submit & PKL Journal
  studentCheckInSession: (
    sessionId: string,
    studentId: string
  ) => {
    status: AttendanceStatus;
    alreadyCheckedIn: boolean;
    minutesSinceOpen: number;
  };
  submitTaskAnswer: (payload: {
    session_id: string;
    student_id: string;
    answer_text: string;
    attachment_url?: string | null;
    attachment_name?: string | null;
  }) => void;
  createPklJournal: (
    payload: Omit<PklJournal, 'id' | 'status' | 'mentor_note'>
  ) => void;
  updatePklJournalEntry: (
    journalId: string,
    updates: Pick<
      PklJournal,
      'journal_date' | 'dudi_name' | 'work_start' | 'work_end' | 'activity' | 'photo_url'
    >
  ) => void;
}

const LmsContext = createContext<LmsContextValue | null>(null);

export function LmsProvider({ children }: { children: React.ReactNode }) {
  const runtimeDemoEnv = useMemo(() => getRuntimeDemoEnv(), []);
  const initialDemoAllowed = useMemo(
    () => isInitialDemoAllowed(runtimeDemoEnv),
    [runtimeDemoEnv]
  );

  // Pure in-memory state — zero localStorage usage. Live Supabase GET runs immediately on mount.
  // In production / GitHub deployment builds, never inject dummy demo seed data or allow URL role bypass.
  const [data, setData] = useState<LmsStoreData>(() =>
    initialDemoAllowed ? buildInitialDemoData() : buildEmptyLmsData()
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    if (!initialDemoAllowed) return null;
    const params = new URLSearchParams(window.location.search);
    const roleParam = params.get('role') as UserRole | null;
    const autostart = params.get('autostart');
    if (roleParam && ['admin', 'guru', 'siswa'].includes(roleParam)) {
      const initial = buildInitialDemoData();
      const match = initial.profiles.find((p) => p.role === roleParam);
      if (match) return match.id;
    }
    if (autostart === '1') {
      const initial = buildInitialDemoData();
      return initial.profiles.find((p) => p.role === 'admin')?.id ?? null;
    }
    return null;
  });

  const [simulatedWib, setSimulatedWibState] = useState<SimulatedWibConfig | null>(null);

  const computeCurrentWib = (sim: SimulatedWibConfig | null): WibNow => {
    if (sim) {
      const liveSec = new Date().getUTCSeconds();
      return getWibNow(parseWibDateTime(sim.dateStr, sim.hhmm, liveSec));
    }
    return getWibNow(new Date());
  };

  const [wibNow, setWibNow] = useState<WibNow>(() => computeCurrentWib(simulatedWib));

  useEffect(() => {
    setWibNow(computeCurrentWib(simulatedWib));
    const timer = window.setInterval(() => {
      setWibNow(computeCurrentWib(simulatedWib));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [simulatedWib]);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionCheckResult>({
    connected: false,
    mode: isSupabaseConfigured || !initialDemoAllowed ? 'supabase' : 'demo',
    message: isSupabaseConfigured
      ? 'Mengambil data (GET) dari Supabase...'
      : initialDemoAllowed
      ? 'Mode Demo/Preview aktif (kredensial Supabase belum dikonfigurasi).'
      : 'Konfigurasi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum diatur pada environment server.',
    checkedAt: new Date().toISOString(),
  });

  const [syncingSupabase, setSyncingSupabase] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const notify = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = createUuid();
    setToasts([{ id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const refreshDataFromSupabase = async (showToast = true): Promise<boolean> => {
    if (!supabase || !isSupabaseConfigured) {
      if (showToast) {
        notify(
          'Mode Demo aktif — kredensial VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY belum dikonfigurasi.',
          'info'
        );
      }
      return false;
    }

    setSyncingSupabase(true);
    try {
      const result = await fetchAllLmsDataFromSupabase(supabase, data.schoolSettings);
      if (!result.ok || !result.data) {
        setConnectionStatus({
          connected: false,
          mode: 'supabase',
          message: `Gagal menarik data (GET) dari Supabase: ${result.error ?? 'Periksa skema tabel & RLS.'}`,
          checkedAt: new Date().toISOString(),
        });
        if (showToast) {
          notify(
            `Gagal menarik data Supabase: ${result.error ?? 'Pastikan supabase_schema.sql sudah dijalankan.'}`,
            'error'
          );
        }
        return false;
      }

      setConnectionStatus({
        connected: true,
        mode: 'supabase',
        message: 'Koneksi Supabase PostgreSQL, Auth & Storage (pkl-uploads) aktif (GET/POST langsung).',
        checkedAt: new Date().toISOString(),
      });

      setData(result.data);

      // Re-align active user with fetched Supabase profiles if needed
      if (result.data.profiles.length > 0) {
        const params = new URLSearchParams(window.location.search);
        const roleParam = initialDemoAllowed ? (params.get('role') as UserRole | null) : null;
        setCurrentUserId((prevId) => {
          if (prevId && result.data!.profiles.some((p) => p.id === prevId)) {
            return prevId;
          }
          if (roleParam && ['admin', 'guru', 'siswa'].includes(roleParam)) {
            return (
              result.data!.profiles.find((p) => p.role === roleParam)?.id ??
              result.data!.profiles[0]?.id ??
              null
            );
          }
          return prevId ? (result.data!.profiles[0]?.id ?? null) : null;
        });
      }

      if (showToast) {
        notify(
          `Berhasil mengambil data (GET) dari Supabase (${result.totalRecords} data dimuat).`,
          'success'
        );
      }
      return true;
    } finally {
      setSyncingSupabase(false);
    }
  };

  const refreshConnectionStatus = async () => {
    const res = await testSupabaseConnection();
    setConnectionStatus(res);
    if (res.connected) {
      await refreshDataFromSupabase(false);
    }
    return res;
  };

  // Every time the app opens, immediately perform GET from Supabase when configured
  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) return;

    void (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData.session?.user;

      const ok = await refreshDataFromSupabase(false);
      if (ok && authUser && supabase) {
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('id')
          .or(`auth_user_id.eq.${authUser.id},email.ilike.${authUser.email ?? ''}`)
          .limit(1)
          .maybeSingle();
        if (profileRow?.id) {
          setCurrentUserId(String(profileRow.id));
        }
      } else if (!ok && supabase) {
        // Even if authenticated-only tables reject anonymous GET before sign-in,
        // try reading public school_settings so letterhead & PKL period load cleanly.
        const { data: settingsRow, error: settingsErr } = await supabase
          .from('school_settings')
          .select('*')
          .limit(1)
          .maybeSingle();
        if (!settingsErr && settingsRow) {
          setData((prev) => ({
            ...prev,
            schoolSettings: {
              ...prev.schoolSettings,
              id: String(settingsRow.id ?? prev.schoolSettings.id),
              school_name: String(settingsRow.school_name ?? prev.schoolSettings.school_name),
              foundation_name: String(
                settingsRow.foundation_name ?? prev.schoolSettings.foundation_name
              ),
              address: String(settingsRow.address ?? prev.schoolSettings.address),
              headmaster_name: String(
                settingsRow.headmaster_name ?? prev.schoolSettings.headmaster_name
              ),
              headmaster_nip: String(
                settingsRow.headmaster_nip ?? prev.schoolSettings.headmaster_nip
              ),
              pkl_start_date: String(
                settingsRow.pkl_start_date ?? prev.schoolSettings.pkl_start_date
              ).slice(0, 10),
              pkl_end_date: String(
                settingsRow.pkl_end_date ?? prev.schoolSettings.pkl_end_date
              ).slice(0, 10),
              logo_url: String(settingsRow.logo_url ?? prev.schoolSettings.logo_url),
              late_tolerance_minutes: Number(
                settingsRow.late_tolerance_minutes ?? prev.schoolSettings.late_tolerance_minutes
              ),
            },
          }));
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentUser = useMemo(
    () => data.profiles.find((p) => p.id === currentUserId) ?? null,
    [data.profiles, currentUserId]
  );

  const showDemoControls = resolveDemoEnabled({
    ...runtimeDemoEnv,
    supabaseConnected: connectionStatus.connected,
  });
  const mode: 'supabase' | 'demo' = showDemoControls ? 'demo' : 'supabase';
  const canSimulateTime = showDemoControls || currentUser?.role === 'admin';
  const hasSupabaseBackend = Boolean(supabase && isSupabaseConfigured);

  /**
   * Sends every save/mutation directly (POST / PATCH / DELETE) to the configured Supabase URL
   * and shows an informative success or error toast.
   */
  const sendToSupabase = async (
    label: string,
    operation: (
      client: SupabaseClient
    ) => Promise<{ error: { message: string; code?: string } | null }>,
    options?: { ignoreCodes?: string[]; successMessage?: string }
  ) => {
    if (!hasSupabaseBackend || !supabase) return;
    try {
      const { error } = await operation(supabase);
      if (error) {
        if (options?.ignoreCodes?.includes(error.code ?? '')) {
          return;
        }
        notify(`Gagal mengirim ${label} ke Supabase: ${error.message}`, 'error');
        return;
      }
      if (!connectionStatus.connected) {
        setConnectionStatus({
          connected: true,
          mode: 'supabase',
          message: 'Koneksi Supabase PostgreSQL, Auth & Storage (pkl-uploads) aktif (GET/POST langsung).',
          checkedAt: new Date().toISOString(),
        });
      }
      if (options?.successMessage) {
        notify(options.successMessage, 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Koneksi jaringan terputus.';
      notify(`Kesalahan pengiriman ke Supabase (${label}): ${msg}`, 'error');
    }
  };

  const setSimulatedWib = (dateStr: string, hhmm: string) => {
    const cleanDate = dateStr.trim().slice(0, 10);
    const cleanHhmm = hhmm.trim().slice(0, 5);
    const nextSim: SimulatedWibConfig = { dateStr: cleanDate, hhmm: cleanHhmm };
    setSimulatedWibState(nextSim);
    const previewWib = getWibNow(parseWibDateTime(cleanDate, cleanHhmm, 0));
    setWibNow(previewWib);
    notify(
      `Simulasi WIB aktif: ${previewWib.formattedDate} · ${previewWib.hhmm} WIB`,
      'info'
    );
  };

  const resetSimulatedWib = () => {
    setSimulatedWibState(null);
    const live = getWibNow(new Date());
    setWibNow(live);
    notify(`Kembali ke waktu real-time Asia/Jakarta (${live.hhmm} WIB).`, 'info');
  };

  const loginDemoAsRole = (role: UserRole, profileId?: string) => {
    if (!showDemoControls) {
      notify('Mode Demo dinonaktifkan pada lingkungan produksi. Silakan masuk dengan akun sekolah Anda.', 'error');
      return;
    }
    const target =
      (profileId ? data.profiles.find((p) => p.id === profileId) : undefined) ??
      data.profiles.find((p) => p.role === role);
    if (target) {
      setCurrentUserId(target.id);
      notify(`Masuk sebagai ${target.full_name} (${target.role.toUpperCase()})`, 'info');
    }
  };

  const loginWithEmail = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password.trim()) {
      const msg = 'Masukkan email dan kata sandi terlebih dahulu.';
      notify(msg, 'error');
      return { ok: false, error: msg };
    }

    if (supabase && isSupabaseConfigured) {
      const { data: authData, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        let friendly = `Login Supabase gagal: ${error.message}`;
        if (/invalid login credentials/i.test(error.message)) {
          friendly =
            'Email atau kata sandi salah, atau akun belum dibuat di Supabase (Authentication → Users).';
        } else if (/email not confirmed/i.test(error.message)) {
          friendly =
            'Email belum dikonfirmasi di Supabase Auth. Aktifkan "Auto Confirm User" pada menu Authentication → Users.';
        }
        notify(friendly, 'error');
        return { ok: false, error: friendly };
      }

      // Immediately pull fresh live tables (GET) from Supabase after login
      const hydrated = await fetchAllLmsDataFromSupabase(supabase, data.schoolSettings);
      if (!hydrated.ok || !hydrated.data) {
        const errText = hydrated.error ?? 'Gagal membaca tabel database Supabase.';
        const isPermDenied = /permission denied|42501/i.test(errText);
        const msg = isPermDenied
          ? `Login Auth berhasil, tetapi akses tabel ditolak PostgreSQL (${errText}). Jalankan perintah GRANT terbaru di SQL Editor Supabase.`
          : `Login Auth berhasil, tetapi gagal menarik tabel database: ${errText}`;
        notify(msg, 'error');
        return { ok: false, error: msg };
      }

      setConnectionStatus({
        connected: true,
        mode: 'supabase',
        message: 'Terautentikasi melalui Supabase Auth & tersinkronisasi dengan database.',
        checkedAt: new Date().toISOString(),
      });
      setData(hydrated.data);
      const activeProfiles = hydrated.data.profiles;

      const authUserId = authData.user?.id;
      let matched = activeProfiles.find((p) => p.email.toLowerCase() === cleanEmail);

      if (!matched && authUserId) {
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('id')
          .eq('auth_user_id', authUserId)
          .limit(1)
          .maybeSingle();
        if (profileRow?.id) {
          matched = activeProfiles.find((p) => p.id === String(profileRow.id));
        }
      }

      if (!matched) {
        const uidInfo = authUserId ? ` (UID: ${authUserId})` : '';
        const msg = `Akun ${cleanEmail}${uidInfo} berhasil login di Supabase Auth, tetapi belum terdaftar di tabel public.profiles. Tambahkan baris profil pada SQL Editor Supabase.`;
        notify(msg, 'error');
        return { ok: false, error: msg };
      }

      setCurrentUserId(matched.id);
      notify(
        `Berhasil masuk via Supabase Auth sebagai ${matched.full_name} (${matched.role.toUpperCase()}).`,
        'success'
      );
      return { ok: true };
    }

    if (!showDemoControls) {
      const missingParts = [
        !supabaseConfigStatus.hasUrl && 'VITE_SUPABASE_URL',
        !supabaseConfigStatus.hasKey && 'VITE_SUPABASE_ANON_KEY',
      ].filter(Boolean);
      const missingLabel =
        missingParts.length > 0
          ? missingParts.join(' & ')
          : 'VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY';
      const msg = `Koneksi Supabase (${missingLabel}) belum terbaca pada build server. Pastikan variabel tersebut sudah diisi di Environment Variables hosting (Vercel/Netlify/GitHub) lalu lakukan Redeploy/Build ulang.`;
      notify(msg, 'error');
      return { ok: false, error: msg };
    }

    const matched = data.profiles.find((p) => p.email.toLowerCase() === cleanEmail);
    if (!matched) {
      const msg =
        'Email tidak ditemukan pada data Demo. Gunakan tombol Akses Cepat Demo di bawah atau masukkan email akun terdaftar.';
      notify(msg, 'error');
      return { ok: false, error: msg };
    }
    setCurrentUserId(matched.id);
    notify(`Selamat datang, ${matched.full_name}`, 'success');
    return { ok: true };
  };

  const logout = async () => {
    if (supabase && isSupabaseConfigured) {
      const { error } = await supabase.auth.signOut();
      if (error) {
        notify(`Gagal logout Supabase: ${error.message}`, 'error');
      }
    }
    setCurrentUserId(null);
    notify('Anda telah keluar dari sesi.', 'info');
  };

  const resetDemoData = () => {
    setSimulatedWibState(null);
    if (hasSupabaseBackend) {
      void refreshDataFromSupabase(true);
      return;
    }
    setData(buildInitialDemoData());
    notify('Data sementara & jam WIB berhasil direset ke kondisi awal.', 'info');
  };

  // --- ADMIN CRUD (POST / PATCH / DELETE langsung ke Supabase) ---
  const addProfile = (profile: Omit<Profile, 'id'>) => {
    const created: Profile = { ...profile, id: createUuid() };
    setData((prev) => ({ ...prev, profiles: [...prev.profiles, created] }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'profil pengguna',
        async (client) =>
          await client.from('profiles').insert({
            id: created.id,
            full_name: created.full_name,
            email: created.email,
            role: created.role,
            nip_nisn: created.nip_nisn,
            kelas: created.kelas ?? null,
            jurusan: created.jurusan ?? null,
            dudi_name: created.dudi_name ?? null,
            pembimbing_id: isUuid(created.pembimbing_id) ? created.pembimbing_id : null,
          }),
        { successMessage: `Pengguna ${created.full_name} berhasil dikirim (POST) ke Supabase.` }
      );
    } else {
      notify(`Pengguna ${created.full_name} berhasil ditambahkan.`);
    }
  };

  const updateProfile = (profile: Profile) => {
    setData((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === profile.id ? profile : p)),
    }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'pembaruan profil',
        async (client) =>
          await client.from('profiles').upsert({
            id: isUuid(profile.id) ? profile.id : createUuid(),
            full_name: profile.full_name,
            email: profile.email,
            role: profile.role,
            nip_nisn: profile.nip_nisn,
            kelas: profile.kelas ?? null,
            jurusan: profile.jurusan ?? null,
            dudi_name: profile.dudi_name ?? null,
            pembimbing_id: isUuid(profile.pembimbing_id) ? profile.pembimbing_id : null,
          }),
        { successMessage: `Data ${profile.full_name} berhasil disimpan ke Supabase.` }
      );
    } else {
      notify(`Data ${profile.full_name} berhasil diperbarui.`);
    }
  };

  const deleteProfile = (id: string) => {
    setData((prev) => ({
      ...prev,
      profiles: prev.profiles.filter((p) => p.id !== id),
    }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'hapus pengguna',
        async (client) => await client.from('profiles').delete().eq('id', id),
        { successMessage: 'Pengguna berhasil dihapus dari Supabase.' }
      );
    } else {
      notify('Pengguna berhasil dihapus.', 'info');
    }
  };

  const addDudiPartner = (partner: Omit<DudiPartner, 'id'>) => {
    const created: DudiPartner = { ...partner, id: createUuid() };
    setData((prev) => ({ ...prev, dudiPartners: [...prev.dudiPartners, created] }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'tempat PKL (DUDI)',
        async (client) =>
          await client.from('dudi_partners').insert({
            id: created.id,
            name: created.name,
            address: created.address,
            mentor_field_name: created.mentor_field_name,
            phone: created.phone,
            jurusan: created.jurusan,
          }),
        { successMessage: `Tempat PKL ${created.name} berhasil dikirim (POST) ke Supabase.` }
      );
    } else {
      notify(`Tempat PKL ${created.name} berhasil ditambahkan.`);
    }
  };

  const deleteDudiPartner = (id: string) => {
    setData((prev) => ({
      ...prev,
      dudiPartners: prev.dudiPartners.filter((d) => d.id !== id),
    }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'hapus DUDI',
        async (client) => await client.from('dudi_partners').delete().eq('id', id),
        { successMessage: 'Data DUDI berhasil dihapus dari Supabase.' }
      );
    } else {
      notify('Data DUDI dihapus.', 'info');
    }
  };

  const addSubject = (subject: Omit<Subject, 'id'>) => {
    const created: Subject = { ...subject, id: createUuid() };
    setData((prev) => ({ ...prev, subjects: [...prev.subjects, created] }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'mata pelajaran',
        async (client) =>
          await client.from('subjects').insert({
            id: created.id,
            name: created.name,
            kelas: created.kelas,
            teacher_id: created.teacher_id,
          }),
        { successMessage: `Mata pelajaran ${created.name} berhasil dikirim (POST) ke Supabase.` }
      );
    } else {
      notify(`Mata pelajaran ${created.name} ditambahkan.`);
    }
  };

  const deleteSubject = (id: string) => {
    setData((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== id),
      schedules: prev.schedules.filter((sc) => sc.subject_id !== id),
    }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'hapus mata pelajaran',
        async (client) => await client.from('subjects').delete().eq('id', id),
        { successMessage: 'Mata pelajaran berhasil dihapus dari Supabase.' }
      );
    } else {
      notify('Mata pelajaran dihapus.', 'info');
    }
  };

  const addSchedule = (schedule: Omit<Schedule, 'id'>) => {
    const created: Schedule = { ...schedule, id: createUuid() };
    setData((prev) => ({ ...prev, schedules: [...prev.schedules, created] }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'jadwal KBM',
        async (client) =>
          await client.from('schedules').insert({
            id: created.id,
            subject_id: created.subject_id,
            kelas: created.kelas,
            day_of_week: created.day_of_week,
            start_time: created.start_time,
            end_time: created.end_time,
          }),
        { successMessage: 'Jadwal KBM Daring berhasil dikirim (POST) ke Supabase.' }
      );
    } else {
      notify('Jadwal KBM Daring berhasil disimpan.');
    }
  };

  const deleteSchedule = (id: string) => {
    setData((prev) => ({
      ...prev,
      schedules: prev.schedules.filter((sc) => sc.id !== id),
    }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'hapus jadwal KBM',
        async (client) => await client.from('schedules').delete().eq('id', id),
        { successMessage: 'Jadwal KBM berhasil dihapus dari Supabase.' }
      );
    } else {
      notify('Jadwal KBM dihapus.', 'info');
    }
  };

  const updateSchoolSettings = (settings: SchoolSettings) => {
    const normalizedId = isUuid(settings.id) ? settings.id : createUuid();
    const updated: SchoolSettings = { ...settings, id: normalizedId };
    setData((prev) => ({ ...prev, schoolSettings: updated }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'pengaturan sekolah',
        async (client) =>
          await client.from('school_settings').upsert({
            id: updated.id,
            school_name: updated.school_name,
            foundation_name: updated.foundation_name,
            address: updated.address,
            headmaster_name: updated.headmaster_name,
            headmaster_nip: updated.headmaster_nip,
            pkl_start_date: updated.pkl_start_date,
            pkl_end_date: updated.pkl_end_date,
            logo_url: updated.logo_url,
            late_tolerance_minutes: updated.late_tolerance_minutes,
            updated_at: new Date().toISOString(),
          }),
        { successMessage: 'Pengaturan sekolah & periode PKL berhasil dikirim (POST) ke Supabase.' }
      );
    } else {
      notify('Pengaturan sekolah, kop surat, dan periode PKL berhasil disimpan.');
    }
  };

  // --- TEACHER ACTIONS (POST / PATCH langsung ke Supabase) ---
  const openLearningSession: LmsContextValue['openLearningSession'] = (payload) => {
    const effectiveWib = computeCurrentWib(simulatedWib);
    const nowIso = effectiveWib.isoInstant;
    const todayWib = effectiveWib.dateStr;
    const newSession: LearningSession = {
      id: createUuid(),
      schedule_id: payload.schedule_id,
      teacher_id: payload.teacher_id,
      session_date: todayWib,
      topic: payload.topic,
      material_text: payload.material_text,
      material_url: payload.material_url ?? null,
      material_file_name: payload.material_file_name ?? null,
      task_instruction: payload.task_instruction,
      task_deadline: payload.task_deadline ?? `${todayWib} 21:00`,
      teacher_checkin_at: nowIso,
      status: 'open',
    };
    setData((prev) => ({
      ...prev,
      learningSessions: [newSession, ...prev.learningSessions],
    }));

    if (hasSupabaseBackend) {
      void sendToSupabase(
        'pembukaan sesi KBM & absen guru',
        async (client) =>
          await client.from('learning_sessions').insert({
            id: newSession.id,
            schedule_id: newSession.schedule_id,
            teacher_id: newSession.teacher_id,
            session_date: newSession.session_date,
            topic: newSession.topic,
            material_text: newSession.material_text,
            material_url: newSession.material_url,
            material_file_name: newSession.material_file_name,
            task_instruction: newSession.task_instruction,
            task_deadline: newSession.task_deadline,
            teacher_checkin_at: newSession.teacher_checkin_at,
            status: 'open',
          }),
        {
          successMessage: `Sesi KBM dibuka (${effectiveWib.hhmm} WIB) & absen guru berhasil dikirim (POST) ke Supabase.`,
        }
      );
    } else {
      notify(
        `Sesi KBM dibuka pada ${effectiveWib.hhmm} WIB & absensi mengajar guru tercatat otomatis.`
      );
    }
    return newSession;
  };

  const closeLearningSession = (sessionId: string) => {
    setData((prev) => ({
      ...prev,
      learningSessions: prev.learningSessions.map((s) =>
        s.id === sessionId ? { ...s, status: 'closed' } : s
      ),
    }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'penutupan sesi KBM',
        async (client) =>
          await client
            .from('learning_sessions')
            .update({ status: 'closed' })
            .eq('id', sessionId),
        { successMessage: 'Sesi KBM berhasil ditutup di Supabase.' }
      );
    } else {
      notify('Sesi KBM telah ditutup.', 'info');
    }
  };

  const setStudentAttendanceStatus = (
    sessionId: string,
    studentId: string,
    status: AttendanceStatus
  ) => {
    const checkinIso = computeCurrentWib(simulatedWib).isoInstant;
    setData((prev) => {
      const existing = prev.studentAttendances.find(
        (a) => a.session_id === sessionId && a.student_id === studentId
      );
      if (existing) {
        return {
          ...prev,
          studentAttendances: prev.studentAttendances.map((a) =>
            a.id === existing.id ? { ...a, status } : a
          ),
        };
      }
      return {
        ...prev,
        studentAttendances: [
          ...prev.studentAttendances,
          {
            id: createUuid(),
            session_id: sessionId,
            student_id: studentId,
            checkin_at: checkinIso,
            status,
          },
        ],
      };
    });

    if (hasSupabaseBackend) {
      void sendToSupabase(
        'status absensi siswa',
        async (client) =>
          await client.from('student_attendances').upsert(
            {
              session_id: sessionId,
              student_id: studentId,
              checkin_at: checkinIso,
              status,
            },
            { onConflict: 'session_id,student_id' }
          ),
        {
          successMessage: `Status kehadiran siswa (${status.toUpperCase()}) berhasil dikirim (POST) ke Supabase.`,
        }
      );
    } else {
      notify(`Status kehadiran siswa diperbarui menjadi ${status.toUpperCase()}.`);
    }
  };

  const gradeTaskSubmission = (
    submissionId: string,
    score: number,
    feedback: string
  ) => {
    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    setData((prev) => ({
      ...prev,
      taskSubmissions: prev.taskSubmissions.map((t) =>
        t.id === submissionId ? { ...t, score: clamped, feedback } : t
      ),
    }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'penilaian tugas',
        async (client) =>
          await client
            .from('task_submissions')
            .update({ score: clamped, feedback })
            .eq('id', submissionId),
        { successMessage: `Nilai tugas (${clamped}) berhasil disimpan ke Supabase.` }
      );
    } else {
      notify(`Nilai tugas (${clamped}) dan catatan berhasil disimpan.`);
    }
  };

  const validatePklJournal = (
    journalId: string,
    status: JournalStatus,
    mentorNote: string
  ) => {
    setData((prev) => ({
      ...prev,
      pklJournals: prev.pklJournals.map((j) =>
        j.id === journalId ? { ...j, status, mentor_note: mentorNote } : j
      ),
    }));
    const label =
      status === 'approved'
        ? 'Disetujui'
        : status === 'revision'
        ? 'Perlu Revisi'
        : 'Menunggu';
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'validasi jurnal PKL',
        async (client) =>
          await client
            .from('pkl_journals')
            .update({ status, mentor_note: mentorNote })
            .eq('id', journalId),
        { successMessage: `Validasi jurnal PKL (${label}) berhasil disimpan ke Supabase.` }
      );
    } else {
      notify(`Jurnal PKL diperbarui: ${label}.`);
    }
  };

  // --- STUDENT ACTIONS (POST / PATCH langsung ke Supabase) ---
  const studentCheckInSession: LmsContextValue['studentCheckInSession'] = (
    sessionId,
    studentId
  ) => {
    const session = data.learningSessions.find((s) => s.id === sessionId);
    const existing = data.studentAttendances.find(
      (a) => a.session_id === sessionId && a.student_id === studentId
    );
    if (existing) {
      const minutes = session
        ? getMinutesSinceSessionOpen(existing.checkin_at, session.teacher_checkin_at)
        : 0;
      notify(
        `Absensi sesi ini sudah tercatat sebelumnya (${existing.status.toUpperCase()} · maks. 1x per sesi).`,
        'info'
      );
      return {
        status: existing.status,
        alreadyCheckedIn: true,
        minutesSinceOpen: minutes,
      };
    }

    const effectiveWib = computeCurrentWib(simulatedWib);
    const nowIso = effectiveWib.isoInstant;
    const tolerance = data.schoolSettings.late_tolerance_minutes ?? 15;
    const minutesSinceOpen = session
      ? getMinutesSinceSessionOpen(nowIso, session.teacher_checkin_at)
      : 0;
    const computedStatus = session
      ? computeAttendanceStatusFromSessionOpen(
          nowIso,
          session.teacher_checkin_at,
          tolerance
        )
      : 'hadir';

    const candidate = {
      id: createUuid(),
      session_id: sessionId,
      student_id: studentId,
      checkin_at: nowIso,
      status: computedStatus,
    };

    // Enforce unique (session_id, student_id) atomically inside functional state updater
    setData((prev) => {
      const result = recordUniqueStudentAttendance(prev.studentAttendances, candidate);
      if (result.duplicate) {
        return prev;
      }
      return {
        ...prev,
        studentAttendances: result.attendances,
      };
    });

    if (hasSupabaseBackend) {
      void sendToSupabase(
        'absensi siswa',
        async (client) =>
          await client.from('student_attendances').insert({
            id: candidate.id,
            session_id: sessionId,
            student_id: studentId,
            checkin_at: nowIso,
            status: computedStatus,
          }),
        {
          ignoreCodes: ['23505'],
          successMessage:
            computedStatus === 'hadir'
              ? `Absensi HADIR (${effectiveWib.hhmm} WIB) berhasil dikirim (POST) ke Supabase.`
              : `Absensi TERLAMBAT (${effectiveWib.hhmm} WIB · ${minutesSinceOpen} mnt) berhasil dikirim (POST) ke Supabase.`,
        }
      );
    } else {
      notify(
        computedStatus === 'hadir'
          ? `Absensi tercatat: HADIR pada ${effectiveWib.hhmm} WIB (${minutesSinceOpen} menit sejak sesi dibuka guru).`
          : `Absensi tercatat: TERLAMBAT pada ${effectiveWib.hhmm} WIB (${minutesSinceOpen} menit > batas ${tolerance} menit sejak sesi dibuka guru).`,
        computedStatus === 'hadir' ? 'success' : 'info'
      );
    }

    return {
      status: computedStatus,
      alreadyCheckedIn: false,
      minutesSinceOpen,
    };
  };

  const submitTaskAnswer: LmsContextValue['submitTaskAnswer'] = (payload) => {
    const nowIso = computeCurrentWib(simulatedWib).isoInstant;
    const newId = createUuid();
    setData((prev) => {
      const existing = prev.taskSubmissions.find(
        (t) =>
          t.session_id === payload.session_id &&
          t.student_id === payload.student_id
      );
      if (existing) {
        return {
          ...prev,
          taskSubmissions: prev.taskSubmissions.map((t) =>
            t.id === existing.id
              ? {
                  ...t,
                  answer_text: payload.answer_text,
                  attachment_url: payload.attachment_url ?? t.attachment_url,
                  attachment_name: payload.attachment_name ?? t.attachment_name,
                  submitted_at: nowIso,
                }
              : t
          ),
        };
      }
      const created: TaskSubmission = {
        id: newId,
        session_id: payload.session_id,
        student_id: payload.student_id,
        answer_text: payload.answer_text,
        attachment_url: payload.attachment_url ?? null,
        attachment_name: payload.attachment_name ?? null,
        score: null,
        feedback: null,
        submitted_at: nowIso,
      };
      return {
        ...prev,
        taskSubmissions: [created, ...prev.taskSubmissions],
      };
    });

    if (hasSupabaseBackend) {
      void sendToSupabase(
        'pengumpulan tugas',
        async (client) =>
          await client.from('task_submissions').upsert(
            {
              session_id: payload.session_id,
              student_id: payload.student_id,
              answer_text: payload.answer_text,
              attachment_url: payload.attachment_url ?? null,
              attachment_name: payload.attachment_name ?? null,
              submitted_at: nowIso,
            },
            { onConflict: 'session_id,student_id' }
          ),
        { successMessage: 'Jawaban tugas berhasil dikirim (POST) ke Supabase.' }
      );
    } else {
      notify('Tugas berhasil dikirim ke guru mata pelajaran.');
    }
  };

  const createPklJournal: LmsContextValue['createPklJournal'] = (payload) => {
    const created: PklJournal = {
      ...payload,
      id: createUuid(),
      status: 'pending',
      mentor_note: null,
    };
    setData((prev) => ({
      ...prev,
      pklJournals: [created, ...prev.pklJournals],
    }));

    if (hasSupabaseBackend) {
      void sendToSupabase(
        'jurnal harian PKL',
        async (client) =>
          await client.from('pkl_journals').insert({
            id: created.id,
            student_id: created.student_id,
            journal_date: created.journal_date,
            dudi_name: created.dudi_name,
            work_start: created.work_start,
            work_end: created.work_end,
            activity: created.activity,
            photo_url: created.photo_url ?? null,
            status: 'pending',
            mentor_note: null,
          }),
        {
          successMessage:
            'Jurnal harian PKL berhasil dikirim (POST) ke Supabase & menunggu validasi pembimbing.',
        }
      );
    } else {
      notify('Jurnal harian PKL berhasil disimpan dan menunggu validasi pembimbing.');
    }
  };

  const updatePklJournalEntry: LmsContextValue['updatePklJournalEntry'] = (
    journalId,
    updates
  ) => {
    setData((prev) => ({
      ...prev,
      pklJournals: prev.pklJournals.map((j) =>
        j.id === journalId ? { ...j, ...updates, status: 'pending' } : j
      ),
    }));
    if (hasSupabaseBackend) {
      void sendToSupabase(
        'revisi jurnal PKL',
        async (client) =>
          await client
            .from('pkl_journals')
            .update({
              journal_date: updates.journal_date,
              dudi_name: updates.dudi_name,
              work_start: updates.work_start,
              work_end: updates.work_end,
              activity: updates.activity,
              photo_url: updates.photo_url ?? null,
              status: 'pending',
            })
            .eq('id', journalId),
        { successMessage: 'Revisi jurnal PKL berhasil diperbarui di Supabase.' }
      );
    } else {
      notify('Revisi jurnal PKL berhasil dikirim ulang untuk validasi.');
    }
  };

  return (
    <LmsContext.Provider
      value={{
        data,
        currentUser,
        mode,
        showDemoControls,
        wibNow,
        simulatedWib,
        canSimulateTime,
        setSimulatedWib,
        resetSimulatedWib,
        connectionStatus,
        syncingSupabase,
        toasts,
        notify,
        dismissToast,
        refreshConnectionStatus,
        refreshDataFromSupabase,
        loginDemoAsRole,
        loginWithEmail,
        logout,
        resetDemoData,
        addProfile,
        updateProfile,
        deleteProfile,
        addDudiPartner,
        deleteDudiPartner,
        addSubject,
        deleteSubject,
        addSchedule,
        deleteSchedule,
        updateSchoolSettings,
        openLearningSession,
        closeLearningSession,
        setStudentAttendanceStatus,
        gradeTaskSubmission,
        validatePklJournal,
        studentCheckInSession,
        submitTaskAnswer,
        createPklJournal,
        updatePklJournalEntry,
      }}
    >
      {children}
    </LmsContext.Provider>
  );
}

export function useLms(): LmsContextValue {
  const ctx = useContext(LmsContext);
  if (!ctx) {
    throw new Error('useLms must be used inside LmsProvider');
  }
  return ctx;
}

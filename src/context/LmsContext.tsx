import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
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
import { buildInitialDemoData } from '../data/demoSeed';
import {
  isSupabaseConfigured,
  supabase,
  testSupabaseConnection,
  type ConnectionCheckResult,
} from '../lib/supabaseClient';
import { computeAttendanceStatus, getWibNow } from '../utils/wibTime';

const STORAGE_KEY = 'smk_maarif1_lms_pkl_demo_v1';

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface LmsContextValue {
  data: LmsStoreData;
  currentUser: Profile | null;
  mode: 'supabase' | 'demo';
  connectionStatus: ConnectionCheckResult;
  toasts: ToastNotice[];
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  refreshConnectionStatus: () => Promise<ConnectionCheckResult>;
  loginDemoAsRole: (role: UserRole, profileId?: string) => void;
  loginWithEmail: (email: string, password: string) => Promise<boolean>;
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
  ) => { status: 'hadir' | 'terlambat'; alreadyCheckedIn: boolean };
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

function loadInitialStore(): LmsStoreData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LmsStoreData;
      if (parsed && Array.isArray(parsed.profiles) && parsed.schoolSettings) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh demo data
  }
  return buildInitialDemoData();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function LmsProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<LmsStoreData>(() => loadInitialStore());
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    // Support ?autostart=1 or ?role=admin|guru|siswa for seamless previews and quick entry
    const params = new URLSearchParams(window.location.search);
    const roleParam = params.get('role') as UserRole | null;
    const autostart = params.get('autostart');
    const saved = localStorage.getItem(`${STORAGE_KEY}_active_user`);
    if (roleParam && ['admin', 'guru', 'siswa'].includes(roleParam)) {
      const initial = loadInitialStore();
      const match = initial.profiles.find((p) => p.role === roleParam);
      if (match) return match.id;
    }
    if (autostart === '1') {
      const initial = loadInitialStore();
      return initial.profiles.find((p) => p.role === 'admin')?.id ?? null;
    }
    return saved || null;
  });

  const [connectionStatus, setConnectionStatus] = useState<ConnectionCheckResult>({
    connected: false,
    mode: isSupabaseConfigured ? 'supabase' : 'demo',
    message: isSupabaseConfigured
      ? 'Memeriksa koneksi Supabase...'
      : 'Mode Demo/Preview aktif (kredensial Supabase belum dikonfigurasi).',
    checkedAt: new Date().toISOString(),
  });

  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const notify = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = makeId('toast');
    setToasts([{ id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Persist demo store cleanly to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota warnings on large photo uploads
    }
  }, [data]);

  useEffect(() => {
    if (currentUserId) {
      localStorage.setItem(`${STORAGE_KEY}_active_user`, currentUserId);
    } else {
      localStorage.removeItem(`${STORAGE_KEY}_active_user`);
    }
  }, [currentUserId]);

  const refreshConnectionStatus = async () => {
    const res = await testSupabaseConnection();
    setConnectionStatus(res);
    return res;
  };

  useEffect(() => {
    void refreshConnectionStatus();
  }, []);

  const currentUser = useMemo(
    () => data.profiles.find((p) => p.id === currentUserId) ?? null,
    [data.profiles, currentUserId]
  );

  const loginDemoAsRole = (role: UserRole, profileId?: string) => {
    const target = profileId
      ? data.profiles.find((p) => p.id === profileId)
      : data.profiles.find((p) => p.role === role);
    if (target) {
      setCurrentUserId(target.id);
      notify(`Masuk sebagai ${target.full_name} (${target.role.toUpperCase()})`, 'info');
    }
  };

  const loginWithEmail = async (email: string, password: string): Promise<boolean> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password.trim()) {
      notify('Masukkan email dan kata sandi terlebih dahulu.', 'error');
      return false;
    }

    if (supabase && isSupabaseConfigured) {
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        notify(`Login Supabase gagal: ${error.message}`, 'error');
        return false;
      }
      const matched = data.profiles.find(
        (p) => p.email.toLowerCase() === cleanEmail
      );
      if (matched) {
        setCurrentUserId(matched.id);
      } else {
        setCurrentUserId(data.profiles[0]?.id ?? null);
      }
      notify('Berhasil masuk melalui Supabase Auth.', 'success');
      return true;
    }

    // Demo mode email lookup
    const matched = data.profiles.find((p) => p.email.toLowerCase() === cleanEmail);
    if (!matched) {
      notify(
        'Email tidak ditemukan pada data Demo. Gunakan tombol Akses Cepat Demo di bawah atau masukkan email akun terdaftar.',
        'error'
      );
      return false;
    }
    setCurrentUserId(matched.id);
    notify(`Selamat datang, ${matched.full_name}`, 'success');
    return true;
  };

  const logout = async () => {
    if (supabase && isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setCurrentUserId(null);
    notify('Anda telah keluar dari sesi.', 'info');
  };

  const resetDemoData = () => {
    const fresh = buildInitialDemoData();
    setData(fresh);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    notify('Data Demo berhasil direset ke kondisi awal.', 'info');
  };

  // --- ADMIN CRUD ---
  const addProfile = (profile: Omit<Profile, 'id'>) => {
    const created: Profile = { ...profile, id: makeId('usr') };
    setData((prev) => ({ ...prev, profiles: [...prev.profiles, created] }));
    if (supabase && isSupabaseConfigured) {
      void supabase.from('profiles').insert({
        full_name: created.full_name,
        email: created.email,
        role: created.role,
        nip_nisn: created.nip_nisn,
        kelas: created.kelas ?? null,
        jurusan: created.jurusan ?? null,
        dudi_name: created.dudi_name ?? null,
        pembimbing_id: created.pembimbing_id ?? null,
      });
    }
    notify(`Pengguna ${created.full_name} berhasil ditambahkan.`);
  };

  const updateProfile = (profile: Profile) => {
    setData((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === profile.id ? profile : p)),
    }));
    notify(`Data ${profile.full_name} berhasil diperbarui.`);
  };

  const deleteProfile = (id: string) => {
    setData((prev) => ({
      ...prev,
      profiles: prev.profiles.filter((p) => p.id !== id),
    }));
    notify('Pengguna berhasil dihapus.', 'info');
  };

  const addDudiPartner = (partner: Omit<DudiPartner, 'id'>) => {
    const created: DudiPartner = { ...partner, id: makeId('dudi') };
    setData((prev) => ({ ...prev, dudiPartners: [...prev.dudiPartners, created] }));
    notify(`Tempat PKL ${created.name} berhasil ditambahkan.`);
  };

  const deleteDudiPartner = (id: string) => {
    setData((prev) => ({
      ...prev,
      dudiPartners: prev.dudiPartners.filter((d) => d.id !== id),
    }));
    notify('Data DUDI dihapus.', 'info');
  };

  const addSubject = (subject: Omit<Subject, 'id'>) => {
    const created: Subject = { ...subject, id: makeId('sub') };
    setData((prev) => ({ ...prev, subjects: [...prev.subjects, created] }));
    notify(`Mata pelajaran ${created.name} ditambahkan.`);
  };

  const deleteSubject = (id: string) => {
    setData((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== id),
      schedules: prev.schedules.filter((sc) => sc.subject_id !== id),
    }));
    notify('Mata pelajaran dihapus.', 'info');
  };

  const addSchedule = (schedule: Omit<Schedule, 'id'>) => {
    const created: Schedule = { ...schedule, id: makeId('sch') };
    setData((prev) => ({ ...prev, schedules: [...prev.schedules, created] }));
    notify('Jadwal KBM Daring berhasil disimpan.');
  };

  const deleteSchedule = (id: string) => {
    setData((prev) => ({
      ...prev,
      schedules: prev.schedules.filter((sc) => sc.id !== id),
    }));
    notify('Jadwal KBM dihapus.', 'info');
  };

  const updateSchoolSettings = (settings: SchoolSettings) => {
    setData((prev) => ({ ...prev, schoolSettings: settings }));
    notify('Pengaturan sekolah, kop surat, dan periode PKL berhasil disimpan.');
  };

  // --- TEACHER ACTIONS ---
  const openLearningSession: LmsContextValue['openLearningSession'] = (payload) => {
    const nowIso = new Date().toISOString();
    const todayWib = getWibNow().dateStr;
    const newSession: LearningSession = {
      id: makeId('ses'),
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
    notify('Sesi KBM dibuka & absensi mengajar guru tercatat otomatis (WIB).');
    return newSession;
  };

  const closeLearningSession = (sessionId: string) => {
    setData((prev) => ({
      ...prev,
      learningSessions: prev.learningSessions.map((s) =>
        s.id === sessionId ? { ...s, status: 'closed' } : s
      ),
    }));
    notify('Sesi KBM telah ditutup.', 'info');
  };

  const setStudentAttendanceStatus = (
    sessionId: string,
    studentId: string,
    status: AttendanceStatus
  ) => {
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
            id: makeId('att'),
            session_id: sessionId,
            student_id: studentId,
            checkin_at: new Date().toISOString(),
            status,
          },
        ],
      };
    });
    notify(`Status kehadiran siswa diperbarui menjadi ${status.toUpperCase()}.`);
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
    notify(`Nilai tugas (${clamped}) dan catatan berhasil disimpan.`);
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
    notify(`Jurnal PKL diperbarui: ${label}.`);
  };

  // --- STUDENT ACTIONS ---
  const studentCheckInSession: LmsContextValue['studentCheckInSession'] = (
    sessionId,
    studentId
  ) => {
    const existing = data.studentAttendances.find(
      (a) => a.session_id === sessionId && a.student_id === studentId
    );
    if (existing) {
      return {
        status: existing.status === 'terlambat' ? 'terlambat' : 'hadir',
        alreadyCheckedIn: true,
      };
    }

    const session = data.learningSessions.find((s) => s.id === sessionId);
    const schedule = session
      ? data.schedules.find((sc) => sc.id === session.schedule_id)
      : null;
    const nowIso = new Date().toISOString();
    const computedStatus = schedule
      ? computeAttendanceStatus(
          nowIso,
          schedule.start_time,
          data.schoolSettings.late_tolerance_minutes
        )
      : 'hadir';

    setData((prev) => ({
      ...prev,
      studentAttendances: [
        ...prev.studentAttendances,
        {
          id: makeId('att'),
          session_id: sessionId,
          student_id: studentId,
          checkin_at: nowIso,
          status: computedStatus,
        },
      ],
    }));

    notify(
      computedStatus === 'hadir'
        ? 'Absensi masuk kelas tercatat: HADIR tepat waktu (WIB).'
        : 'Absensi masuk kelas tercatat: TERLAMBAT (melewati toleransi menit).'
    );
    return { status: computedStatus, alreadyCheckedIn: false };
  };

  const submitTaskAnswer: LmsContextValue['submitTaskAnswer'] = (payload) => {
    const nowIso = new Date().toISOString();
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
        id: makeId('subm'),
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
    notify('Tugas berhasil dikirim ke guru mata pelajaran.');
  };

  const createPklJournal: LmsContextValue['createPklJournal'] = (payload) => {
    const created: PklJournal = {
      ...payload,
      id: makeId('jrn'),
      status: 'pending',
      mentor_note: null,
    };
    setData((prev) => ({
      ...prev,
      pklJournals: [created, ...prev.pklJournals],
    }));
    notify('Jurnal harian PKL berhasil disimpan dan menunggu validasi pembimbing.');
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
    notify('Revisi jurnal PKL berhasil dikirim ulang untuk validasi.');
  };

  return (
    <LmsContext.Provider
      value={{
        data,
        currentUser,
        mode: isSupabaseConfigured ? 'supabase' : 'demo',
        connectionStatus,
        toasts,
        notify,
        dismissToast,
        refreshConnectionStatus,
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

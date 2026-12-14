import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  DudiPartner,
  LearningSession,
  LmsStoreData,
  PklJournal,
  Profile,
  Schedule,
  SchoolSettings,
  StudentAttendance,
  Subject,
  TaskSubmission,
} from '../types/lms';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return UUID_REGEX.test(value.trim());
}

/**
 * Generates an RFC-4122 v4 UUID compatible with PostgreSQL uuid primary keys.
 */
export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizePgTime(value: string | null | undefined): string {
  if (!value) return '00:00';
  const clean = String(value).trim();
  const match = clean.match(/^(\d{2}:\d{2})/);
  return match ? match[1] : clean.slice(0, 5);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeProfileRow(row: any): Profile {
  return {
    id: String(row.id),
    full_name: String(row.full_name ?? ''),
    email: String(row.email ?? ''),
    role: row.role,
    nip_nisn: String(row.nip_nisn ?? ''),
    kelas: row.kelas ?? null,
    jurusan: row.jurusan ?? null,
    dudi_name: row.dudi_name ?? null,
    pembimbing_id: row.pembimbing_id ?? null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeDudiRow(row: any): DudiPartner {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    address: String(row.address ?? ''),
    mentor_field_name: String(row.mentor_field_name ?? row.supervisor_name ?? ''),
    phone: String(row.phone ?? ''),
    jurusan: row.jurusan === 'MP' ? 'MP' : 'TKJ',
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSubjectRow(row: any): Subject {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    kelas: String(row.kelas ?? ''),
    teacher_id: String(row.teacher_id ?? ''),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeScheduleRow(row: any): Schedule {
  return {
    id: String(row.id),
    subject_id: String(row.subject_id ?? ''),
    kelas: String(row.kelas ?? ''),
    day_of_week: Number(row.day_of_week) as Schedule['day_of_week'],
    start_time: normalizePgTime(row.start_time),
    end_time: normalizePgTime(row.end_time),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSessionRow(row: any): LearningSession {
  return {
    id: String(row.id),
    schedule_id: String(row.schedule_id ?? ''),
    teacher_id: String(row.teacher_id ?? ''),
    session_date: String(row.session_date ?? '').slice(0, 10),
    topic: String(row.topic ?? ''),
    material_text: String(row.material_text ?? ''),
    material_url: row.material_url ?? null,
    material_file_name: row.material_file_name ?? null,
    task_instruction: String(row.task_instruction ?? ''),
    task_deadline: row.task_deadline ?? null,
    teacher_checkin_at: String(row.teacher_checkin_at ?? new Date().toISOString()),
    status: row.status === 'closed' ? 'closed' : 'open',
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeAttendanceRow(row: any): StudentAttendance {
  return {
    id: String(row.id),
    session_id: String(row.session_id ?? ''),
    student_id: String(row.student_id ?? ''),
    checkin_at: String(row.checkin_at ?? new Date().toISOString()),
    status: row.status,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSubmissionRow(row: any): TaskSubmission {
  return {
    id: String(row.id),
    session_id: String(row.session_id ?? ''),
    student_id: String(row.student_id ?? ''),
    answer_text: String(row.answer_text ?? ''),
    attachment_url: row.attachment_url ?? null,
    attachment_name: row.attachment_name ?? null,
    score: row.score !== null && row.score !== undefined ? Number(row.score) : null,
    feedback: row.feedback ?? null,
    submitted_at: String(row.submitted_at ?? new Date().toISOString()),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeJournalRow(row: any): PklJournal {
  return {
    id: String(row.id),
    student_id: String(row.student_id ?? ''),
    journal_date: String(row.journal_date ?? '').slice(0, 10),
    dudi_name: String(row.dudi_name ?? ''),
    work_start: normalizePgTime(row.work_start),
    work_end: normalizePgTime(row.work_end),
    activity: String(row.activity ?? ''),
    photo_url: row.photo_url ?? null,
    status: row.status ?? 'pending',
    mentor_note: row.mentor_note ?? null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSettingsRow(row: any, fallback: SchoolSettings): SchoolSettings {
  if (!row) return fallback;
  return {
    id: String(row.id ?? fallback.id),
    school_name: String(row.school_name ?? fallback.school_name),
    foundation_name: String(row.foundation_name ?? fallback.foundation_name),
    address: String(row.address ?? fallback.address),
    headmaster_name: String(row.headmaster_name ?? fallback.headmaster_name),
    headmaster_nip: String(row.headmaster_nip ?? fallback.headmaster_nip),
    pkl_start_date: String(row.pkl_start_date ?? fallback.pkl_start_date).slice(0, 10),
    pkl_end_date: String(row.pkl_end_date ?? fallback.pkl_end_date).slice(0, 10),
    logo_url: String(row.logo_url ?? fallback.logo_url),
    late_tolerance_minutes: Number(
      row.late_tolerance_minutes ?? fallback.late_tolerance_minutes ?? 15
    ),
  };
}

export interface SupabaseHydrateResult {
  ok: boolean;
  data?: LmsStoreData;
  totalRecords: number;
  error?: string;
}

/**
 * Pulls all LMS & E-Jurnal PKL tables from Supabase in parallel for live hydration and
 * Rekap & Export data synchronization.
 */
export async function fetchAllLmsDataFromSupabase(
  client: Pick<SupabaseClient, 'from'>,
  fallbackSettings: SchoolSettings
): Promise<SupabaseHydrateResult> {
  try {
    const [
      profilesRes,
      dudiRes,
      subjectsRes,
      schedulesRes,
      sessionsRes,
      attendancesRes,
      submissionsRes,
      journalsRes,
      settingsRes,
    ] = await Promise.all([
      client.from('profiles').select('*').order('full_name', { ascending: true }),
      client.from('dudi_partners').select('*').order('name', { ascending: true }),
      client.from('subjects').select('*').order('name', { ascending: true }),
      client.from('schedules').select('*').order('day_of_week', { ascending: true }),
      client.from('learning_sessions').select('*').order('session_date', { ascending: false }),
      client.from('student_attendances').select('*').order('checkin_at', { ascending: false }),
      client.from('task_submissions').select('*').order('submitted_at', { ascending: false }),
      client.from('pkl_journals').select('*').order('journal_date', { ascending: false }),
      client.from('school_settings').select('*').limit(1),
    ]);

    const coreErrors = [
      profilesRes.error && `profiles: ${profilesRes.error.message}`,
      subjectsRes.error && `subjects: ${subjectsRes.error.message}`,
      schedulesRes.error && `schedules: ${schedulesRes.error.message}`,
      sessionsRes.error && `learning_sessions: ${sessionsRes.error.message}`,
      attendancesRes.error && `student_attendances: ${attendancesRes.error.message}`,
      submissionsRes.error && `task_submissions: ${submissionsRes.error.message}`,
      journalsRes.error && `pkl_journals: ${journalsRes.error.message}`,
      settingsRes.error && `school_settings: ${settingsRes.error.message}`,
    ].filter(Boolean) as string[];

    if (coreErrors.length > 0) {
      return {
        ok: false,
        totalRecords: 0,
        error: coreErrors[0],
      };
    }

    const profiles = (profilesRes.data ?? []).map(normalizeProfileRow);
    // dudi_partners is optional on older schemas — tolerate cleanly if absent
    const dudiPartners = dudiRes.error
      ? []
      : (dudiRes.data ?? []).map(normalizeDudiRow);
    const subjects = (subjectsRes.data ?? []).map(normalizeSubjectRow);
    const schedules = (schedulesRes.data ?? []).map(normalizeScheduleRow);
    const learningSessions = (sessionsRes.data ?? []).map(normalizeSessionRow);
    const studentAttendances = (attendancesRes.data ?? []).map(normalizeAttendanceRow);
    const taskSubmissions = (submissionsRes.data ?? []).map(normalizeSubmissionRow);
    const pklJournals = (journalsRes.data ?? []).map(normalizeJournalRow);
    const settingsRow = Array.isArray(settingsRes.data) ? settingsRes.data[0] : null;
    const schoolSettings = normalizeSettingsRow(settingsRow, fallbackSettings);

    const totalRecords =
      profiles.length +
      subjects.length +
      schedules.length +
      learningSessions.length +
      studentAttendances.length +
      taskSubmissions.length +
      pklJournals.length;

    return {
      ok: true,
      totalRecords,
      data: {
        schoolSettings,
        profiles,
        dudiPartners,
        subjects,
        schedules,
        learningSessions,
        studentAttendances,
        taskSubmissions,
        pklJournals,
      },
    };
  } catch (err) {
    return {
      ok: false,
      totalRecords: 0,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal menarik data dari database Supabase.',
    };
  }
}

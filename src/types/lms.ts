export type UserRole = 'admin' | 'guru' | 'siswa';
export type Jurusan = 'TKJ' | 'MP';
export type SessionStatus = 'open' | 'closed';
export type AttendanceStatus = 'hadir' | 'terlambat' | 'izin' | 'sakit' | 'alpha';
export type JournalStatus = 'pending' | 'approved' | 'revision';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  nip_nisn: string;
  kelas?: string | null;
  jurusan?: Jurusan | null;
  dudi_name?: string | null;
  pembimbing_id?: string | null;
}

export interface DudiPartner {
  id: string;
  name: string;
  address: string;
  jurusan: Jurusan;
  mentor_field_name: string;
  phone: string;
}

export interface Subject {
  id: string;
  name: string;
  kelas: string;
  teacher_id: string;
}

export interface Schedule {
  id: string;
  subject_id: string;
  kelas: string;
  day_of_week: 1 | 2 | 3 | 4 | 5 | 6; // 1 = Senin ... 6 = Sabtu
  start_time: string; // "HH:MM"
  end_time: string; // "HH:MM"
}

export interface LearningSession {
  id: string;
  schedule_id: string;
  teacher_id: string;
  session_date: string; // "YYYY-MM-DD"
  topic: string;
  material_text: string;
  material_url?: string | null;
  material_file_name?: string | null;
  task_instruction: string;
  task_deadline?: string | null; // ISO or YYYY-MM-DD HH:MM
  teacher_checkin_at: string; // ISO string
  status: SessionStatus;
}

export interface StudentAttendance {
  id: string;
  session_id: string;
  student_id: string;
  checkin_at: string; // ISO string
  status: AttendanceStatus;
}

export interface TaskSubmission {
  id: string;
  session_id: string;
  student_id: string;
  answer_text: string;
  attachment_url?: string | null;
  attachment_name?: string | null;
  score?: number | null;
  feedback?: string | null;
  submitted_at: string; // ISO string
}

export interface PklJournal {
  id: string;
  student_id: string;
  journal_date: string; // "YYYY-MM-DD"
  dudi_name: string;
  work_start: string; // "HH:MM"
  work_end: string; // "HH:MM"
  activity: string;
  photo_url?: string | null;
  status: JournalStatus;
  mentor_note?: string | null;
}

export interface SchoolSettings {
  id: string;
  school_name: string;
  foundation_name: string;
  address: string;
  headmaster_name: string;
  headmaster_nip: string;
  pkl_start_date: string; // "YYYY-MM-DD"
  pkl_end_date: string; // "YYYY-MM-DD"
  logo_url: string;
  late_tolerance_minutes: number;
}

export type PeriodPreset = 'all' | 'month_1' | 'month_2' | 'month_3' | 'custom';

export interface ReportFilter {
  period: PeriodPreset;
  startDate: string;
  endDate: string;
  kelas: string; // 'ALL' or specific class
  subjectId: string; // 'ALL' or specific subject
  studentId: string; // 'ALL' or specific student
}

export interface LmsStoreData {
  profiles: Profile[];
  dudiPartners: DudiPartner[];
  subjects: Subject[];
  schedules: Schedule[];
  learningSessions: LearningSession[];
  studentAttendances: StudentAttendance[];
  taskSubmissions: TaskSubmission[];
  pklJournals: PklJournal[];
  schoolSettings: SchoolSettings;
}

-- ============================================================================
-- SKEMA DATABASE SUPABASE (PostgreSQL + RLS + Storage bucket: pkl-uploads)
-- Aplikasi: LMS & E-Jurnal PKL SMKS Ma'arif 1 Sendang Agung
-- Jalankan seluruh skrip ini pada SQL Editor di Dashboard Supabase Anda.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES (Admin, Guru, Siswa PKL)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  email text unique,
  full_name text not null,
  role text not null check (role in ('admin', 'guru', 'siswa')),
  nip_nisn text not null,
  kelas text,
  jurusan text check (jurusan is null or jurusan in ('TKJ', 'MP')),
  dudi_name text,
  pembimbing_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 2. DUDI PARTNERS (Daftar Tempat PKL / Dunia Usaha & Industri)
create table if not exists public.dudi_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null default '',
  mentor_field_name text not null default '',
  phone text not null default '',
  jurusan text not null check (jurusan in ('TKJ', 'MP')),
  created_at timestamptz not null default now()
);

-- 3. SUBJECTS (Mata Pelajaran)
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kelas text not null,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 4. SCHEDULES (Jadwal KBM Daring PKL, Hari 1=Senin .. 6=Sabtu)
create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  kelas text not null,
  day_of_week integer not null check (day_of_week between 1 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now()
);

-- 5. LEARNING SESSIONS (Sesi KBM Daring & Absensi Mengajar Guru)
create table if not exists public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.schedules(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  session_date date not null,
  topic text not null,
  material_text text not null default '',
  material_url text,
  material_file_name text,
  task_instruction text not null default '',
  task_deadline text,
  teacher_checkin_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

-- 6. STUDENT ATTENDANCES (Absensi Siswa per Sesi Jam Pelajaran — 1x per sesi)
create table if not exists public.student_attendances (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.learning_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  checkin_at timestamptz not null default now(),
  status text not null check (status in ('hadir', 'terlambat', 'izin', 'sakit', 'alpha')),
  constraint uq_student_attendance_session_student unique (session_id, student_id)
);

-- 7. TASK SUBMISSIONS (Pengumpulan & Penilaian Tugas KBM)
create table if not exists public.task_submissions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.learning_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  answer_text text not null default '',
  attachment_url text,
  attachment_name text,
  score numeric(5, 2) check (score is null or (score >= 0 and score <= 100)),
  feedback text,
  submitted_at timestamptz not null default now(),
  unique (session_id, student_id)
);

-- 8. PKL JOURNALS (Jurnal Harian PKL Periode 3 Bulan)
create table if not exists public.pkl_journals (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  journal_date date not null,
  dudi_name text not null,
  work_start time not null,
  work_end time not null,
  activity text not null,
  photo_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'revision')),
  mentor_note text,
  created_at timestamptz not null default now()
);

-- 9. SCHOOL SETTINGS (Identitas Kop Surat, Kepala Sekolah & Periode PKL)
create table if not exists public.school_settings (
  id uuid primary key default gen_random_uuid(),
  school_name text not null default 'SMKS Ma''arif 1 Sendang Agung',
  foundation_name text not null default 'YAYASAN / LEMBAGA PENDIDIKAN MA''ARIF NU',
  address text not null default 'Jl. Pendidikan No. 12, Sendang Agung, Kab. Lampung Tengah, Lampung 34174',
  headmaster_name text not null default 'Drs. H. Ahmad Fauzi, M.Pd.',
  headmaster_nip text not null default '19680514 199403 1 006',
  pkl_start_date date not null,
  pkl_end_date date not null,
  logo_url text,
  late_tolerance_minutes integer not null default 15,
  updated_at timestamptz not null default now()
);

-- Indeks untuk performa query laporan & dashboard
create index if not exists idx_schedules_kelas_day on public.schedules (kelas, day_of_week);
create index if not exists idx_sessions_date on public.learning_sessions (session_date);
create index if not exists idx_attendances_session on public.student_attendances (session_id);
create index if not exists idx_journals_student_date on public.pkl_journals (student_id, journal_date);

-- Data awal pengaturan sekolah (Periode PKL 3 Bulan)
insert into public.school_settings (id, pkl_start_date, pkl_end_date)
values ('00000000-0000-4000-8000-000000000001', current_date, (current_date + interval '90 days')::date)
on conflict (id) do nothing;

-- ============================================================================
-- HAK AKSES TABEL POSTGRESQL (WAJIB agar tidak muncul error 42501 permission denied)
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant select on public.school_settings to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) DASAR
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.dudi_partners enable row level security;
alter table public.subjects enable row level security;
alter table public.schedules enable row level security;
alter table public.learning_sessions enable row level security;
alter table public.student_attendances enable row level security;
alter table public.task_submissions enable row level security;
alter table public.pkl_journals enable row level security;
alter table public.school_settings enable row level security;

-- Helper fungsi cek role & profil aktif (mencocokkan auth_user_id ATAU email akun Auth)
create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = public as $$
  select role
  from public.profiles
  where auth_user_id = auth.uid()
     or (email is not null and lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  limit 1;
$$;

create or replace function public.current_profile_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id
  from public.profiles
  where auth_user_id = auth.uid()
     or (email is not null and lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  limit 1;
$$;

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.current_profile_id() to authenticated;

-- Kebijakan baca & tulis dasar (idempoten agar aman dijalankan ulang)
drop policy if exists "Anon reads school_settings" on public.school_settings;
create policy "Anon reads school_settings"
  on public.school_settings for select to anon using (true);

drop policy if exists "Authenticated users read school_settings" on public.school_settings;
create policy "Authenticated users read school_settings"
  on public.school_settings for select to authenticated using (true);

drop policy if exists "Admin manages school_settings" on public.school_settings;
create policy "Admin manages school_settings"
  on public.school_settings for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "Authenticated users read profiles" on public.profiles;
create policy "Authenticated users read profiles"
  on public.profiles for select to authenticated using (true);

drop policy if exists "Admin manages profiles" on public.profiles;
create policy "Admin manages profiles"
  on public.profiles for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "Authenticated users read dudi_partners" on public.dudi_partners;
create policy "Authenticated users read dudi_partners"
  on public.dudi_partners for select to authenticated using (true);

drop policy if exists "Admin manages dudi_partners" on public.dudi_partners;
create policy "Admin manages dudi_partners"
  on public.dudi_partners for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "Authenticated users read subjects" on public.subjects;
create policy "Authenticated users read subjects"
  on public.subjects for select to authenticated using (true);

drop policy if exists "Admin manages subjects" on public.subjects;
create policy "Admin manages subjects"
  on public.subjects for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "Authenticated users read schedules" on public.schedules;
create policy "Authenticated users read schedules"
  on public.schedules for select to authenticated using (true);

drop policy if exists "Admin manages schedules" on public.schedules;
create policy "Admin manages schedules"
  on public.schedules for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "Authenticated users read learning_sessions" on public.learning_sessions;
create policy "Authenticated users read learning_sessions"
  on public.learning_sessions for select to authenticated using (true);

drop policy if exists "Guru and Admin manage learning_sessions" on public.learning_sessions;
create policy "Guru and Admin manage learning_sessions"
  on public.learning_sessions for all to authenticated
  using (public.current_user_role() in ('admin', 'guru'))
  with check (public.current_user_role() in ('admin', 'guru'));

drop policy if exists "Authenticated users read student_attendances" on public.student_attendances;
create policy "Authenticated users read student_attendances"
  on public.student_attendances for select to authenticated using (true);

drop policy if exists "Siswa inserts own attendance" on public.student_attendances;
create policy "Siswa inserts own attendance"
  on public.student_attendances for insert to authenticated
  with check (student_id = public.current_profile_id());

drop policy if exists "Guru and Admin manage student_attendances" on public.student_attendances;
create policy "Guru and Admin manage student_attendances"
  on public.student_attendances for all to authenticated
  using (public.current_user_role() in ('admin', 'guru'))
  with check (public.current_user_role() in ('admin', 'guru'));

drop policy if exists "Authenticated users read task_submissions" on public.task_submissions;
create policy "Authenticated users read task_submissions"
  on public.task_submissions for select to authenticated using (true);

drop policy if exists "Siswa submits own task" on public.task_submissions;
create policy "Siswa submits own task"
  on public.task_submissions for insert to authenticated
  with check (student_id = public.current_profile_id());

drop policy if exists "Siswa updates own ungraded task" on public.task_submissions;
create policy "Siswa updates own ungraded task"
  on public.task_submissions for update to authenticated
  using (student_id = public.current_profile_id() and score is null);

drop policy if exists "Guru and Admin grade task_submissions" on public.task_submissions;
create policy "Guru and Admin grade task_submissions"
  on public.task_submissions for all to authenticated
  using (public.current_user_role() in ('admin', 'guru'))
  with check (public.current_user_role() in ('admin', 'guru'));

drop policy if exists "Authenticated users read pkl_journals" on public.pkl_journals;
create policy "Authenticated users read pkl_journals"
  on public.pkl_journals for select to authenticated using (true);

drop policy if exists "Siswa manages own pkl_journals" on public.pkl_journals;
create policy "Siswa manages own pkl_journals"
  on public.pkl_journals for insert to authenticated
  with check (student_id = public.current_profile_id());

drop policy if exists "Siswa edits own pending or revision journal" on public.pkl_journals;
create policy "Siswa edits own pending or revision journal"
  on public.pkl_journals for update to authenticated
  using (student_id = public.current_profile_id() and status in ('pending', 'revision'));

drop policy if exists "Guru and Admin validate pkl_journals" on public.pkl_journals;
create policy "Guru and Admin validate pkl_journals"
  on public.pkl_journals for update to authenticated
  using (public.current_user_role() in ('admin', 'guru'));

-- ============================================================================
-- STORAGE BUCKET TERPUSAT: pkl-uploads
-- (Foto Dokumentasi Jurnal PKL, Lampiran Materi/Tugas, & Logo Sekolah)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'pkl-uploads',
  'pkl-uploads',
  true,
  5242880,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do update set public = true;

drop policy if exists "Public read pkl-uploads" on storage.objects;
create policy "Public read pkl-uploads"
  on storage.objects for select
  using (bucket_id = 'pkl-uploads');

drop policy if exists "Authenticated upload pkl-uploads" on storage.objects;
create policy "Authenticated upload pkl-uploads"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'pkl-uploads');

drop policy if exists "Authenticated update pkl-uploads" on storage.objects;
create policy "Authenticated update pkl-uploads"
  on storage.objects for update to authenticated
  using (bucket_id = 'pkl-uploads');

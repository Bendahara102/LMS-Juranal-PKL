import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  Database,
  FileBarChart2,
  LayoutDashboard,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { LayoutShell, type NavItem } from './LayoutShell';
import { ReportsPanel } from './ReportsPanel';
import { SupabaseSetupModal } from './SupabaseSetupModal';
import { WibSimulationModal } from './WibSimulationModal';
import { SchoolLogo } from './SchoolLogo';
import { AVAILABLE_CLASSES } from '../data/demoSeed';
import type { Jurusan, UserRole } from '../types/lms';
import {
  computeAttendanceSummary,
  DAY_NAMES_ID,
  formatDateId,
  formatTimeWib,
} from '../utils/wibTime';
import { formatUploadFeedback, uploadAssetFile } from '../lib/supabaseClient';

const ADMIN_NAV: NavItem[] = [
  { id: 'overview', label: 'Ringkasan Global', icon: LayoutDashboard },
  { id: 'users', label: 'User & Data DUDI', icon: Users },
  { id: 'schedules', label: 'Mapel & Jadwal KBM', icon: CalendarClock },
  { id: 'reports', label: 'Rekap & Export', icon: FileBarChart2 },
  { id: 'settings', label: 'Pengaturan Sekolah', icon: Settings },
];

export function AdminDashboard() {
  const {
    data,
    wibNow,
    simulatedWib,
    addProfile,
    deleteProfile,
    addDudiPartner,
    deleteDudiPartner,
    addSubject,
    deleteSubject,
    addSchedule,
    deleteSchedule,
    updateSchoolSettings,
    showDemoControls,
    resetDemoData,
    notify,
  } = useLms();

  const [activeTab, setActiveTab] = useState('overview');
  const [setupOpen, setSetupOpen] = useState(false);
  const [simOpen, setSimOpen] = useState(false);

  // User filter & creation state
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | UserRole>('all');
  const [userSearch, setUserSearch] = useState('');
  const [newUser, setNewUser] = useState<{
    full_name: string;
    email: string;
    role: UserRole;
    nip_nisn: string;
    kelas: string;
    jurusan: Jurusan;
    dudi_name: string;
    pembimbing_id: string;
  }>({
    full_name: '',
    email: '',
    role: 'siswa',
    nip_nisn: '',
    kelas: 'XI TKJ 1',
    jurusan: 'TKJ',
    dudi_name: data.dudiPartners[0]?.name ?? '',
    pembimbing_id: data.profiles.find((p) => p.role === 'guru')?.id ?? '',
  });

  // DUDI form state
  const [newDudi, setNewDudi] = useState<{
    name: string;
    address: string;
    jurusan: Jurusan;
    mentor_field_name: string;
    phone: string;
  }>({
    name: '',
    address: '',
    jurusan: 'TKJ',
    mentor_field_name: '',
    phone: '',
  });

  // Subject & Schedule form state
  const [newSubject, setNewSubject] = useState({
    name: '',
    kelas: 'XI TKJ 1',
    teacher_id: data.profiles.find((p) => p.role === 'guru')?.id ?? '',
  });

  const [newSchedule, setNewSchedule] = useState<{
    subject_id: string;
    kelas: string;
    day_of_week: 1 | 2 | 3 | 4 | 5 | 6;
    start_time: string;
    end_time: string;
  }>({
    subject_id: data.subjects[0]?.id ?? '',
    kelas: data.subjects[0]?.kelas ?? 'XI TKJ 1',
    day_of_week: 1,
    start_time: '08:00',
    end_time: '09:30',
  });

  // Settings form state
  const [settingsForm, setSettingsForm] = useState(data.schoolSettings);

  const teachers = useMemo(
    () => data.profiles.filter((p) => p.role === 'guru'),
    [data.profiles]
  );
  const students = useMemo(
    () => data.profiles.filter((p) => p.role === 'siswa'),
    [data.profiles]
  );

  const attendanceSummary = useMemo(
    () => computeAttendanceSummary(data.studentAttendances.map((a) => a.status)),
    [data.studentAttendances]
  );

  const journalStats = useMemo(() => {
    const total = data.pklJournals.length;
    const approved = data.pklJournals.filter((j) => j.status === 'approved').length;
    const pending = data.pklJournals.filter((j) => j.status === 'pending').length;
    const revision = data.pklJournals.filter((j) => j.status === 'revision').length;
    const approvedRate = total === 0 ? 0 : Math.round((approved / total) * 100);
    return { total, approved, pending, revision, approvedRate };
  }, [data.pklJournals]);

  const filteredProfiles = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return data.profiles.filter((p) => {
      if (userRoleFilter !== 'all' && p.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.nip_nisn.toLowerCase().includes(q) ||
        (p.kelas ?? '').toLowerCase().includes(q) ||
        (p.dudi_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.profiles, userRoleFilter, userSearch]);

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.full_name.trim() || !newUser.nip_nisn.trim()) {
      notify('Nama lengkap dan NIP/NISN wajib diisi.', 'error');
      return;
    }
    addProfile({
      full_name: newUser.full_name.trim(),
      email:
        newUser.email.trim() ||
        `${newUser.full_name.trim().toLowerCase().replace(/\s+/g, '.')}@smkmaarif1sa.sch.id`,
      role: newUser.role,
      nip_nisn: newUser.nip_nisn.trim(),
      kelas: newUser.role === 'siswa' ? newUser.kelas : null,
      jurusan: newUser.role === 'admin' ? null : newUser.jurusan,
      dudi_name: newUser.role === 'siswa' ? newUser.dudi_name || null : null,
      pembimbing_id: newUser.role === 'siswa' ? newUser.pembimbing_id || null : null,
    });
    setNewUser((prev) => ({ ...prev, full_name: '', email: '', nip_nisn: '' }));
  };

  const handleAddDudi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDudi.name.trim() || !newDudi.address.trim()) {
      notify('Nama DUDI dan alamat wajib diisi.', 'error');
      return;
    }
    addDudiPartner({
      name: newDudi.name.trim(),
      address: newDudi.address.trim(),
      jurusan: newDudi.jurusan,
      mentor_field_name: newDudi.mentor_field_name.trim() || '-',
      phone: newDudi.phone.trim() || '-',
    });
    setNewDudi({ name: '', address: '', jurusan: 'TKJ', mentor_field_name: '', phone: '' });
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.name.trim() || !newSubject.teacher_id) {
      notify('Nama mata pelajaran dan guru pengampu wajib diisi.', 'error');
      return;
    }
    addSubject({
      name: newSubject.name.trim(),
      kelas: newSubject.kelas,
      teacher_id: newSubject.teacher_id,
    });
    setNewSubject((prev) => ({ ...prev, name: '' }));
  };

  const handleAddSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = data.subjects.find((s) => s.id === newSchedule.subject_id);
    if (!subject) {
      notify('Pilih mata pelajaran terlebih dahulu.', 'error');
      return;
    }
    if (newSchedule.start_time >= newSchedule.end_time) {
      notify('Jam selesai harus lebih akhir dari jam mulai.', 'error');
      return;
    }
    addSchedule({
      subject_id: subject.id,
      kelas: subject.kelas,
      day_of_week: newSchedule.day_of_week,
      start_time: newSchedule.start_time,
      end_time: newSchedule.end_time,
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadAssetFile(file, 'branding');
      setSettingsForm((prev) => ({ ...prev, logo_url: uploaded.url }));
      const feedback = formatUploadFeedback(uploaded, 'Logo sekolah');
      notify(feedback.message, feedback.type);
    } catch {
      notify('Gagal membaca file gambar logo.', 'error');
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm.school_name.trim() || !settingsForm.headmaster_name.trim()) {
      notify('Nama sekolah dan nama kepala sekolah wajib diisi.', 'error');
      return;
    }
    updateSchoolSettings(settingsForm);
  };

  const pageTitleMap: Record<string, string> = {
    overview: 'Dashboard Admin & Pokja PKL',
    users: 'Manajemen Pengguna & Tempat PKL (DUDI)',
    schedules: 'Mata Pelajaran & Jadwal KBM Daring',
    reports: 'Pusat Rekap Global & Export Resmi',
    settings: 'Pengaturan Periode PKL & Kop Surat',
  };

  const profileMap = useMemo(
    () => new Map(data.profiles.map((p) => [p.id, p])),
    [data.profiles]
  );
  const subjectMap = useMemo(
    () => new Map(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );
  const scheduleMap = useMemo(
    () => new Map(data.schedules.map((sc) => [sc.id, sc])),
    [data.schedules]
  );

  return (
    <LayoutShell
      navItems={ADMIN_NAV}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      pageTitle={pageTitleMap[activeTab] ?? 'Dashboard Admin'}
    >
      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Action Header Row */}
          <div className="bg-[#0F172A] text-white rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#F59E0B]">
                Monitoring Pelaksanaan KBM Daring &amp; PKL 3 Bulan · {wibNow.formattedDate} ·{' '}
                {wibNow.hhmm} WIB {simulatedWib ? '(Simulasi)' : ''}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                {data.schoolSettings.school_name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Periode Aktif: {formatDateId(data.schoolSettings.pkl_start_date)} –{' '}
                {formatDateId(data.schoolSettings.pkl_end_date)} · Jurusan TKJ &amp; MP
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className="px-4 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-semibold hover:bg-[#B45309] transition-colors whitespace-nowrap"
              >
                Buka Rekap &amp; Export PDF/Excel
              </button>
              <button
                type="button"
                onClick={() => setSimOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                Simulasi Jam/Hari WIB
              </button>
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                Panduan Setup Supabase
              </button>
            </div>
          </div>

          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-2">
              <div className="text-xs font-medium text-slate-500">Sesi KBM Guru Tercatat</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
                {data.learningSessions.length}
              </div>
              <div className="text-xs text-slate-600">
                {data.learningSessions.filter((s) => s.status === 'open').length} sesi sedang berlangsung
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-2">
              <div className="text-xs font-medium text-slate-500">Kehadiran Siswa KBM</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#1E3A8A]">
                {attendanceSummary.presentRatePercent}%
              </div>
              <div className="text-xs text-slate-600 font-mono tabular-nums">
                {attendanceSummary.hadir} Hadir · {attendanceSummary.terlambat} Terlambat ·{' '}
                {attendanceSummary.izin + attendanceSummary.sakit} Izin/Sakit
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-2">
              <div className="text-xs font-medium text-slate-500">Jurnal PKL Tervalidasi</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {journalStats.approved}/{journalStats.total}
              </div>
              <div className="text-xs text-slate-600">
                {journalStats.pending} menunggu · {journalStats.revision} revisi
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-2">
              <div className="text-xs font-medium text-slate-500">Civitas &amp; Mitra DUDI</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
                {students.length} Siswa
              </div>
              <div className="text-xs text-slate-600">
                {teachers.length} Guru · {data.dudiPartners.length} Instansi DUDI
              </div>
            </div>
          </div>

          {/* 2-Column Activity Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Latest KBM Sessions */}
            <section className="bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
              <div className="px-5 py-4 border-b border-violet-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Aktivitas Mengajar Guru Terbaru
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                >
                  Lihat Rekap
                </button>
              </div>
              <div className="divide-y divide-violet-100/80">
                {data.learningSessions.slice(0, 5).map((ses) => {
                  const sch = scheduleMap.get(ses.schedule_id);
                  const sub = sch ? subjectMap.get(sch.subject_id) : undefined;
                  const teacher = profileMap.get(ses.teacher_id);
                  return (
                    <div key={ses.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-semibold text-[#0F172A] truncate">
                          {sub?.name ?? 'Mata Pelajaran'} — {sch?.kelas ?? '-'}
                        </div>
                        <div className="text-xs text-slate-600 truncate">
                          {teacher?.full_name ?? '-'} · {ses.topic}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          {formatDateId(ses.session_date)} · Check-In {formatTimeWib(ses.teacher_checkin_at)}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          ses.status === 'open' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {ses.status === 'open' ? 'Aktif' : 'Selesai'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Latest PKL Journals */}
            <section className="bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
              <div className="px-5 py-4 border-b border-violet-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Progres Jurnal Harian PKL Terbaru
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                >
                  Unduh Laporan
                </button>
              </div>
              <div className="divide-y divide-violet-100/80">
                {[...data.pklJournals]
                  .sort((a, b) => b.journal_date.localeCompare(a.journal_date))
                  .slice(0, 5)
                  .map((jrn) => {
                    const student = profileMap.get(jrn.student_id);
                    return (
                      <div key={jrn.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm font-semibold text-[#0F172A] truncate">
                            {student?.full_name ?? '-'} · {student?.kelas ?? '-'}
                          </div>
                          <div className="text-xs text-slate-600 truncate">
                            {jrn.dudi_name} ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatDateId(jrn.journal_date)}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 line-clamp-1">{jrn.activity}</div>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            jrn.status === 'approved'
                              ? 'text-emerald-700'
                              : jrn.status === 'revision'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {jrn.status === 'approved'
                            ? 'Disetujui'
                            : jrn.status === 'revision'
                            ? 'Revisi'
                            : 'Menunggu'}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: USERS & DUDI MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* Add User Form */}
          <form
            onSubmit={handleAddUser}
            className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-[#0F172A]">Tambah Pengguna Baru (Guru / Siswa / Admin)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label htmlFor="u-name" className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Lengkap
                </label>
                <input
                  id="u-name"
                  type="text"
                  required
                  value={newUser.full_name}
                  onChange={(e) => setNewUser((p) => ({ ...p, full_name: e.target.value }))}
                  placeholder="Contoh: Rizky Ramadhan"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label htmlFor="u-role" className="block text-xs font-medium text-slate-600 mb-1">
                  Peran
                </label>
                <select
                  id="u-role"
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser((p) => ({ ...p, role: e.target.value as UserRole }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="siswa">Siswa PKL</option>
                  <option value="guru">Guru / Pembimbing</option>
                  <option value="admin">Admin Pokja PKL</option>
                </select>
              </div>
              <div>
                <label htmlFor="u-nip" className="block text-xs font-medium text-slate-600 mb-1">
                  NIP / NISN
                </label>
                <input
                  id="u-nip"
                  type="text"
                  required
                  value={newUser.nip_nisn}
                  onChange={(e) => setNewUser((p) => ({ ...p, nip_nisn: e.target.value }))}
                  placeholder="0084512999"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="u-email" className="block text-xs font-medium text-slate-600 mb-1">
                  Email (Opsional)
                </label>
                <input
                  id="u-email"
                  type="email"
                  value={newUser.email}
                  onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))}
                  placeholder="user@smkmaarif1sa.sch.id"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>

              {newUser.role !== 'admin' && (
                <div>
                  <label htmlFor="u-jurusan" className="block text-xs font-medium text-slate-600 mb-1">
                    Jurusan
                  </label>
                  <select
                    id="u-jurusan"
                    value={newUser.jurusan}
                    onChange={(e) =>
                      setNewUser((p) => ({ ...p, jurusan: e.target.value as Jurusan }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="TKJ">TKJ (Teknik Komputer &amp; Jaringan)</option>
                    <option value="MP">MP (Manajemen Perkantoran)</option>
                  </select>
                </div>
              )}

              {newUser.role === 'siswa' && (
                <>
                  <div>
                    <label htmlFor="u-kelas" className="block text-xs font-medium text-slate-600 mb-1">
                      Kelas
                    </label>
                    <select
                      id="u-kelas"
                      value={newUser.kelas}
                      onChange={(e) => setNewUser((p) => ({ ...p, kelas: e.target.value }))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                    >
                      {AVAILABLE_CLASSES.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="u-dudi" className="block text-xs font-medium text-slate-600 mb-1">
                      Tempat PKL (DUDI)
                    </label>
                    <select
                      id="u-dudi"
                      value={newUser.dudi_name}
                      onChange={(e) => setNewUser((p) => ({ ...p, dudi_name: e.target.value }))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                    >
                      {data.dudiPartners.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="u-mentor" className="block text-xs font-medium text-slate-600 mb-1">
                      Guru Pembimbing
                    </label>
                    <select
                      id="u-mentor"
                      value={newUser.pembimbing_id}
                      onChange={(e) =>
                        setNewUser((p) => ({ ...p, pembimbing_id: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Simpan Pengguna
              </button>
            </div>
          </form>

          {/* Users Directory Table */}
          <div className="bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
            <div className="p-4 border-b border-violet-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F6F4FB] w-fit">
                {(['all', 'siswa', 'guru', 'admin'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setUserRoleFilter(r)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                      userRoleFilter === r
                        ? 'bg-[#0F172A] text-white'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    {r === 'all' ? 'Semua' : r}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Cari nama, NISN/NIP, kelas, DUDI..."
                aria-label="Cari pengguna"
                className="h-9 px-3 rounded-lg border border-slate-200 text-xs w-full sm:w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-violet-100 bg-[#F6F4FB]/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Nama &amp; Email</th>
                    <th className="py-3 px-4">Peran</th>
                    <th className="py-3 px-4">NIP / NISN</th>
                    <th className="py-3 px-4">Kelas / Jurusan</th>
                    <th className="py-3 px-4">DUDI &amp; Pembimbing</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-100/70 text-sm">
                  {filteredProfiles.map((p) => {
                    const mentor = p.pembimbing_id ? profileMap.get(p.pembimbing_id) : null;
                    return (
                      <tr key={p.id} className="hover:bg-[#F6F4FB]/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F172A]">{p.full_name}</div>
                          <div className="text-xs text-slate-500">{p.email}</div>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold uppercase text-[#1E3A8A]">
                          {p.role}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700">
                          {p.nip_nisn}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {p.kelas ? `${p.kelas} · ${p.jurusan ?? ''}` : p.jurusan ?? '-'}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div>{p.dudi_name ?? '-'}</div>
                          {mentor && (
                            <div className="text-slate-400">Pembimbing: {mentor.full_name}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {p.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => deleteProfile(p.id)}
                              aria-label={`Hapus ${p.full_name}`}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* DUDI Management */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddDudi}
              className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#0F172A]">Tambah Mitra DUDI</h3>
              </div>
              <div>
                <label htmlFor="dudi-name" className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Instansi / Perusahaan
                </label>
                <input
                  id="dudi-name"
                  type="text"
                  required
                  value={newDudi.name}
                  onChange={(e) => setNewDudi((p) => ({ ...p, name: e.target.value }))}
                  placeholder="PT / CV / Instansi"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dudi-addr" className="block text-xs font-medium text-slate-600 mb-1">
                  Alamat Lengkap
                </label>
                <input
                  id="dudi-addr"
                  type="text"
                  required
                  value={newDudi.address}
                  onChange={(e) => setNewDudi((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Jl. Raya Sendang Agung..."
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dudi-jur" className="block text-xs font-medium text-slate-600 mb-1">
                    Jurusan
                  </label>
                  <select
                    id="dudi-jur"
                    value={newDudi.jurusan}
                    onChange={(e) =>
                      setNewDudi((p) => ({ ...p, jurusan: e.target.value as Jurusan }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="TKJ">TKJ</option>
                    <option value="MP">MP</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="dudi-phone" className="block text-xs font-medium text-slate-600 mb-1">
                    Kontak
                  </label>
                  <input
                    id="dudi-phone"
                    type="text"
                    value={newDudi.phone}
                    onChange={(e) => setNewDudi((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="0812-xxxx"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="dudi-mentor" className="block text-xs font-medium text-slate-600 mb-1">
                  Pembimbing Lapangan DUDI
                </label>
                <input
                  id="dudi-mentor"
                  type="text"
                  value={newDudi.mentor_field_name}
                  onChange={(e) =>
                    setNewDudi((p) => ({ ...p, mentor_field_name: e.target.value }))
                  }
                  placeholder="Nama Pembimbing DUDI"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1E3A8A]/90 transition-colors"
              >
                Tambah Tempat PKL
              </button>
            </form>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
              <div className="px-5 py-4 border-b border-violet-100">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Daftar Mitra Tempat PKL (DUDI) Terdaftar
                </h3>
              </div>
              <div className="divide-y divide-violet-100/80">
                {data.dudiPartners.map((d) => (
                  <div key={d.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F172A]">
                        {d.name} <span className="text-xs font-medium text-[#D97706]">· {d.jurusan}</span>
                      </div>
                      <div className="text-xs text-slate-600">{d.address}</div>
                      <div className="text-xs text-slate-500">
                        Pembimbing DUDI: {d.mentor_field_name} · {d.phone}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteDudiPartner(d.id)}
                      aria-label={`Hapus DUDI ${d.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SUBJECTS & SCHEDULES */}
      {activeTab === 'schedules' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Add Subject */}
            <form
              onSubmit={handleAddSubject}
              className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-3.5"
            >
              <h2 className="text-sm font-bold text-[#0F172A]">Tambah Mata Pelajaran KBM Daring</h2>
              <div>
                <label htmlFor="sub-name" className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Mata Pelajaran
                </label>
                <input
                  id="sub-name"
                  type="text"
                  required
                  value={newSubject.name}
                  onChange={(e) => setNewSubject((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Contoh: Keamanan Jaringan"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sub-kelas" className="block text-xs font-medium text-slate-600 mb-1">
                    Kelas
                  </label>
                  <select
                    id="sub-kelas"
                    value={newSubject.kelas}
                    onChange={(e) => setNewSubject((p) => ({ ...p, kelas: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    {AVAILABLE_CLASSES.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sub-teacher" className="block text-xs font-medium text-slate-600 mb-1">
                    Guru Pengampu
                  </label>
                  <select
                    id="sub-teacher"
                    value={newSubject.teacher_id}
                    onChange={(e) =>
                      setNewSubject((p) => ({ ...p, teacher_id: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Simpan Mata Pelajaran
              </button>
            </form>

            {/* Add Schedule */}
            <form
              onSubmit={handleAddSchedule}
              className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-3.5"
            >
              <h2 className="text-sm font-bold text-[#0F172A]">Tambah Jadwal KBM Daring (WIB)</h2>
              <div>
                <label htmlFor="sch-sub" className="block text-xs font-medium text-slate-600 mb-1">
                  Mata Pelajaran &amp; Kelas
                </label>
                <select
                  id="sch-sub"
                  value={newSchedule.subject_id}
                  onChange={(e) => {
                    const sub = data.subjects.find((s) => s.id === e.target.value);
                    setNewSchedule((p) => ({
                      ...p,
                      subject_id: e.target.value,
                      kelas: sub?.kelas ?? p.kelas,
                    }));
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  {data.subjects.map((s) => {
                    const t = profileMap.get(s.teacher_id);
                    return (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.kelas}) — {t?.full_name ?? '-'}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="sch-day" className="block text-xs font-medium text-slate-600 mb-1">
                    Hari
                  </label>
                  <select
                    id="sch-day"
                    value={newSchedule.day_of_week}
                    onChange={(e) =>
                      setNewSchedule((p) => ({
                        ...p,
                        day_of_week: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6,
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((d) => (
                      <option key={d} value={d}>
                        {DAY_NAMES_ID[d]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sch-start" className="block text-xs font-medium text-slate-600 mb-1">
                    Jam Mulai
                  </label>
                  <input
                    id="sch-start"
                    type="time"
                    value={newSchedule.start_time}
                    onChange={(e) =>
                      setNewSchedule((p) => ({ ...p, start_time: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="sch-end" className="block text-xs font-medium text-slate-600 mb-1">
                    Jam Selesai
                  </label>
                  <input
                    id="sch-end"
                    type="time"
                    value={newSchedule.end_time}
                    onChange={(e) =>
                      setNewSchedule((p) => ({ ...p, end_time: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-semibold hover:bg-[#B45309]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Simpan Jadwal KBM
              </button>
            </form>
          </div>

          {/* Active Schedules Table */}
          <div className="bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
            <div className="px-5 py-4 border-b border-violet-100">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Daftar Jadwal KBM Daring PKL Aktif
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-violet-100 bg-[#F6F4FB]/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Hari</th>
                    <th className="py-3 px-4">Jam Pelajaran (WIB)</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4">Mata Pelajaran</th>
                    <th className="py-3 px-4">Guru Pengampu</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-100/70 text-sm">
                  {data.schedules.map((sc) => {
                    const sub = subjectMap.get(sc.subject_id);
                    const teacher = sub ? profileMap.get(sub.teacher_id) : undefined;
                    return (
                      <tr key={sc.id} className="hover:bg-[#F6F4FB]/40">
                        <td className="py-3 px-4 font-semibold text-[#0F172A]">
                          {DAY_NAMES_ID[sc.day_of_week]}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#1E3A8A] font-semibold">
                          {sc.start_time} – {sc.end_time} WIB
                        </td>
                        <td className="py-3 px-4 text-slate-700">{sc.kelas}</td>
                        <td className="py-3 px-4 font-medium text-[#0F172A]">{sub?.name ?? '-'}</td>
                        <td className="py-3 px-4 text-slate-600">{teacher?.full_name ?? '-'}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => deleteSchedule(sc.id)}
                            aria-label={`Hapus jadwal ${sub?.name ?? ''}`}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Subjects List */}
          <div className="bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
            <div className="px-5 py-4 border-b border-violet-100">
              <h3 className="text-sm font-bold text-[#0F172A]">Daftar Mata Pelajaran</h3>
            </div>
            <div className="divide-y divide-violet-100/70">
              {data.subjects.map((sub) => {
                const teacher = profileMap.get(sub.teacher_id);
                return (
                  <div key={sub.id} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-[#0F172A]">{sub.name}</div>
                      <div className="text-xs text-slate-500">
                        {sub.kelas} · Pengampu: {teacher?.full_name ?? '-'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteSubject(sub.id)}
                      aria-label={`Hapus mapel ${sub.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: GLOBAL REPORTS */}
      {activeTab === 'reports' && <ReportsPanel scope="admin" />}

      {/* TAB 5: SCHOOL SETTINGS, KOP SURAT & SUPABASE GUIDE */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-2 bg-white rounded-2xl border border-violet-200/80 p-6 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#0F172A]">
                Identitas Kop Surat &amp; Periode PKL 3 Bulan
              </h2>
              <p className="text-xs text-slate-500">
                Data ini digunakan pada header portal dan seluruh dokumen cetakan PDF resmi.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-[#F6F4FB] border border-violet-200/70">
              <SchoolLogo
                src={settingsForm.logo_url}
                schoolName={settingsForm.school_name}
                sizeClass="w-16 h-16"
              />
              <div className="flex-1 space-y-2">
                <label htmlFor="set-logo-url" className="block text-xs font-medium text-slate-700">
                  URL Logo Sekolah atau Unggah Gambar Baru
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="set-logo-url"
                    type="text"
                    value={settingsForm.logo_url}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, logo_url: e.target.value }))
                    }
                    className="flex-1 h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    Unggah Logo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-school" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Sekolah
                </label>
                <input
                  id="set-school"
                  type="text"
                  required
                  value={settingsForm.school_name}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, school_name: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-foundation" className="block text-xs font-medium text-slate-700 mb-1">
                  Baris Yayasan (Kop Surat)
                </label>
                <input
                  id="set-foundation"
                  type="text"
                  value={settingsForm.foundation_name}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, foundation_name: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="set-address" className="block text-xs font-medium text-slate-700 mb-1">
                  Alamat Lengkap (Kop Surat)
                </label>
                <input
                  id="set-address"
                  type="text"
                  value={settingsForm.address}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, address: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-headmaster" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Kepala Sekolah
                </label>
                <input
                  id="set-headmaster"
                  type="text"
                  required
                  value={settingsForm.headmaster_name}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, headmaster_name: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-head-nip" className="block text-xs font-medium text-slate-700 mb-1">
                  NIP Kepala Sekolah
                </label>
                <input
                  id="set-head-nip"
                  type="text"
                  value={settingsForm.headmaster_nip}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, headmaster_nip: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="set-start" className="block text-xs font-medium text-slate-700 mb-1">
                  Tanggal Mulai PKL (Bulan ke-1)
                </label>
                <input
                  id="set-start"
                  type="date"
                  value={settingsForm.pkl_start_date}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, pkl_start_date: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="set-end" className="block text-xs font-medium text-slate-700 mb-1">
                  Tanggal Selesai PKL (Bulan ke-3)
                </label>
                <input
                  id="set-end"
                  type="date"
                  value={settingsForm.pkl_end_date}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, pkl_end_date: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="set-tol" className="block text-xs font-medium text-slate-700 mb-1">
                  Toleransi Keterlambatan Absen Siswa (Menit)
                </label>
                <input
                  id="set-tol"
                  type="number"
                  min={0}
                  max={60}
                  value={settingsForm.late_tolerance_minutes}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      late_tolerance_minutes: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-semibold hover:bg-[#B45309] transition-colors"
              >
                Simpan Pengaturan Sekolah
              </button>
            </div>
          </form>

          {/* Right Panel: Supabase Guide & Demo Reset */}
          <div className="space-y-4">
            <div className="bg-[#0F172A] text-white rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-[#F59E0B] text-xs font-semibold">
                <Database className="w-4 h-4" aria-hidden="true" />
                Database &amp; Storage Supabase
              </div>
              <h3 className="text-base font-bold">Panduan Setup Supabase</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Salin skema lengkap <code className="font-mono text-amber-300">supabase_schema.sql</code> beserta aturan RLS dan uji koneksi proyek PostgreSQL Anda dari sini.
              </p>
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#D97706] text-white text-xs font-semibold hover:bg-[#B45309] transition-colors"
              >
                Buka Panduan Setup Supabase
              </button>
            </div>

            {showDemoControls && (
              <div className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">Reset Data Mode Demo</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Kembalikan seluruh jadwal hari ini, absensi, nilai, dan contoh jurnal PKL ke data awal simulasi.
                </p>
                <button
                  type="button"
                  onClick={resetDemoData}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset Data Demo
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <SupabaseSetupModal open={setupOpen} onClose={() => setSetupOpen(false)} />
      <WibSimulationModal open={simOpen} onClose={() => setSimOpen(false)} />
    </LayoutShell>
  );
}

import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  FileUp,
  Image as ImageIcon,
  Play,
  Square,
  X,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { LayoutShell, type NavItem } from './LayoutShell';
import { ReportsPanel } from './ReportsPanel';
import type { AttendanceStatus, JournalStatus, Schedule } from '../types/lms';
import {
  DAY_NAMES_ID,
  formatDateId,
  formatTimeWib,
  getWibNow,
  isWithinScheduleWindow,
} from '../utils/wibTime';
import { uploadAssetFile } from '../lib/supabaseClient';

const TEACHER_NAV: NavItem[] = [
  { id: 'today', label: 'Jadwal Mengajar Hari Ini', icon: CalendarClock },
  { id: 'monitoring', label: 'Absensi & Nilai Tugas', icon: ClipboardCheck },
  { id: 'journals', label: 'Validasi Jurnal PKL', icon: BookOpenCheck },
  { id: 'reports', label: 'Laporan Guru', icon: FileBarChart2 },
];

export function TeacherDashboard() {
  const {
    data,
    currentUser,
    openLearningSession,
    closeLearningSession,
    setStudentAttendanceStatus,
    gradeTaskSubmission,
    validatePklJournal,
    notify,
  } = useLms();

  const [activeTab, setActiveTab] = useState('today');
  const [openingSchedule, setOpeningSchedule] = useState<Schedule | null>(null);
  const [sessionForm, setSessionForm] = useState({
    topic: '',
    material_text: '',
    material_url: '',
    material_file_name: '',
    task_instruction: '',
    task_deadline: `${getWibNow().dateStr} 21:00`,
  });

  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [gradeDrafts, setGradeDrafts] = useState<
    Record<string, { score: string; feedback: string }>
  >({});
  const [journalNotes, setJournalNotes] = useState<Record<string, string>>({});
  const [journalFilter, setJournalFilter] = useState<'all' | JournalStatus>('all');
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; caption: string } | null>(null);

  if (!currentUser) return null;

  const wib = getWibNow();
  const effectiveDayOfWeek = wib.dayOfWeek === 7 ? 6 : wib.dayOfWeek;

  const mySubjects = useMemo(
    () => data.subjects.filter((s) => s.teacher_id === currentUser.id),
    [data.subjects, currentUser.id]
  );
  const mySubjectIds = useMemo(() => new Set(mySubjects.map((s) => s.id)), [mySubjects]);
  const subjectMap = useMemo(
    () => new Map(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );
  const scheduleMap = useMemo(
    () => new Map(data.schedules.map((sc) => [sc.id, sc])),
    [data.schedules]
  );
  const profileMap = useMemo(
    () => new Map(data.profiles.map((p) => [p.id, p])),
    [data.profiles]
  );

  const todaySchedules = useMemo(
    () =>
      data.schedules
        .filter(
          (sc) =>
            mySubjectIds.has(sc.subject_id) && sc.day_of_week === effectiveDayOfWeek
        )
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [data.schedules, mySubjectIds, effectiveDayOfWeek]
  );

  const mySessions = useMemo(
    () =>
      data.learningSessions
        .filter((s) => s.teacher_id === currentUser.id)
        .sort((a, b) => b.teacher_checkin_at.localeCompare(a.teacher_checkin_at)),
    [data.learningSessions, currentUser.id]
  );

  const activeMonitoringSession = useMemo(() => {
    if (selectedSessionId) {
      const found = mySessions.find((s) => s.id === selectedSessionId);
      if (found) return found;
    }
    return mySessions[0] ?? null;
  }, [mySessions, selectedSessionId]);

  const monitoredSchedule = activeMonitoringSession
    ? scheduleMap.get(activeMonitoringSession.schedule_id)
    : undefined;

  const monitoredStudents = useMemo(() => {
    if (!monitoredSchedule) return [];
    return data.profiles.filter(
      (p) => p.role === 'siswa' && p.kelas === monitoredSchedule.kelas
    );
  }, [data.profiles, monitoredSchedule]);

  // Mentored students' journals
  const myMentees = useMemo(
    () =>
      data.profiles.filter(
        (p) => p.role === 'siswa' && p.pembimbing_id === currentUser.id
      ),
    [data.profiles, currentUser.id]
  );
  const myMenteeIds = useMemo(() => new Set(myMentees.map((m) => m.id)), [myMentees]);

  const menteeJournals = useMemo(() => {
    return data.pklJournals
      .filter((j) => {
        if (!myMenteeIds.has(j.student_id)) return false;
        if (journalFilter !== 'all' && j.status !== journalFilter) return false;
        return true;
      })
      .sort((a, b) => b.journal_date.localeCompare(a.journal_date));
  }, [data.pklJournals, myMenteeIds, journalFilter]);

  const handleMaterialFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadAssetFile(file, 'lms-materials');
      setSessionForm((prev) => ({
        ...prev,
        material_url: prev.material_url || uploaded.url,
        material_file_name: uploaded.fileName,
      }));
      notify(`Lampiran ${uploaded.fileName} siap dibagikan.`);
    } catch {
      notify('Gagal mengunggah file materi.', 'error');
    }
  };

  const handleOpenSessionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!openingSchedule) return;
    if (!sessionForm.topic.trim() || !sessionForm.material_text.trim()) {
      notify('Topik pembelajaran dan ringkasan materi wajib diisi.', 'error');
      return;
    }
    const created = openLearningSession({
      schedule_id: openingSchedule.id,
      teacher_id: currentUser.id,
      topic: sessionForm.topic.trim(),
      material_text: sessionForm.material_text.trim(),
      material_url: sessionForm.material_url.trim() || null,
      material_file_name: sessionForm.material_file_name || null,
      task_instruction: sessionForm.task_instruction.trim(),
      task_deadline: sessionForm.task_deadline.trim() || null,
    });
    setOpeningSchedule(null);
    setSessionForm({
      topic: '',
      material_text: '',
      material_url: '',
      material_file_name: '',
      task_instruction: '',
      task_deadline: `${getWibNow().dateStr} 21:00`,
    });
    setSelectedSessionId(created.id);
    setActiveTab('monitoring');
  };

  const handleSaveGrade = (submissionId: string, defaultScore?: number | null, defaultFeedback?: string | null) => {
    const draft = gradeDrafts[submissionId];
    const rawScore = draft?.score ?? (defaultScore !== null && defaultScore !== undefined ? String(defaultScore) : '');
    const numeric = Number(rawScore);
    if (rawScore === '' || Number.isNaN(numeric) || numeric < 0 || numeric > 100) {
      notify('Masukkan nilai angka antara 0 sampai 100.', 'error');
      return;
    }
    gradeTaskSubmission(
      submissionId,
      numeric,
      draft?.feedback ?? defaultFeedback ?? ''
    );
  };

  const pageTitleMap: Record<string, string> = {
    today: 'Jadwal Mengajar Hari Ini (WIB)',
    monitoring: 'Monitoring Kehadiran & Penilaian Tugas',
    journals: 'Validasi Jurnal Harian PKL Siswa Bimbingan',
    reports: 'Laporan Mengajar & Bimbingan PKL',
  };

  return (
    <LayoutShell
      navItems={TEACHER_NAV}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      pageTitle={pageTitleMap[activeTab] ?? 'Dashboard Guru'}
    >
      {/* TAB 1: JADWAL MENGAJAR HARI INI */}
      {activeTab === 'today' && (
        <div className="space-y-6">
          <div className="bg-[#0F172A] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#F59E0B]">
                {wib.formattedDate} · Waktu Indonesia Barat (Asia/Jakarta)
              </p>
              <h2 className="text-xl font-bold tracking-tight">
                Selamat Bertugas, {currentUser.full_name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Membuka sesi KBM pada jadwal hari ini otomatis mencatat Absensi Mengajar Guru beserta timestamp WIB.
              </p>
            </div>
            <div className="text-left sm:text-right font-mono tabular-nums shrink-0">
              <div className="text-2xl font-bold text-[#F59E0B]">{wib.hhmm} WIB</div>
              <div className="text-xs text-slate-400">
                {todaySchedules.length} jam mengajar hari ini
              </div>
            </div>
          </div>

          {/* Today's Teaching Schedules */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Daftar Jam Pelajaran — {DAY_NAMES_ID[effectiveDayOfWeek]}
            </h3>

            {todaySchedules.length === 0 ? (
              <div className="bg-white rounded-2xl border border-violet-200/80 p-8 text-center text-sm text-slate-600">
                Tidak ada jadwal KBM Daring Anda pada hari {DAY_NAMES_ID[effectiveDayOfWeek]}.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {todaySchedules.map((sch) => {
                  const sub = subjectMap.get(sch.subject_id);
                  const existingTodaySession = data.learningSessions.find(
                    (s) => s.schedule_id === sch.id && s.session_date === wib.dateStr
                  );
                  const isLiveNow = isWithinScheduleWindow(
                    wib.hhmm,
                    sch.start_time,
                    sch.end_time
                  );
                  const checkedInCount = existingTodaySession
                    ? data.studentAttendances.filter(
                        (a) =>
                          a.session_id === existingTodaySession.id &&
                          (a.status === 'hadir' || a.status === 'terlambat')
                      ).length
                    : 0;

                  return (
                    <div
                      key={sch.id}
                      className="bg-white rounded-2xl border border-violet-200/80 p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="font-mono tabular-nums font-semibold text-[#1E3A8A]">
                            {sch.start_time} – {sch.end_time} WIB
                          </span>
                          <span
                            className={`font-semibold ${
                              existingTodaySession?.status === 'open'
                                ? 'text-emerald-700'
                                : existingTodaySession?.status === 'closed'
                                ? 'text-slate-500'
                                : isLiveNow
                                ? 'text-[#D97706]'
                                : 'text-slate-500'
                            }`}
                          >
                            {existingTodaySession?.status === 'open'
                              ? 'Sesi KBM Terbuka'
                              : existingTodaySession?.status === 'closed'
                              ? 'Sesi Selesai'
                              : isLiveNow
                              ? 'Waktunya Mengajar'
                              : 'Terjadwal'}
                          </span>
                        </div>

                        <div>
                          <h4 className="text-base font-bold text-[#0F172A]">
                            {sub?.name ?? 'Mata Pelajaran'}
                          </h4>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Kelas {sch.kelas}
                            {existingTodaySession
                              ? ` · Check-in Guru ${formatTimeWib(
                                  existingTodaySession.teacher_checkin_at
                                )} · ${checkedInCount} siswa hadir`
                              : ' · Belum membuka sesi hari ini'}
                          </p>
                        </div>

                        {existingTodaySession && (
                          <p className="text-xs text-slate-700 bg-[#F6F4FB] rounded-lg px-3 py-2">
                            Topik: <span className="font-medium">{existingTodaySession.topic}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-violet-100">
                        {!existingTodaySession ? (
                          <button
                            type="button"
                            onClick={() => setOpeningSchedule(sch)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-semibold hover:bg-[#B45309] transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            Buka Sesi KBM &amp; Absen Mengajar
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSessionId(existingTodaySession.id);
                                setActiveTab('monitoring');
                              }}
                              className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1E3A8A]/90 transition-colors"
                            >
                              Monitor Absensi &amp; Tugas
                            </button>
                            {existingTodaySession.status === 'open' && (
                              <button
                                type="button"
                                onClick={() => closeLearningSession(existingTodaySession.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <Square className="w-3 h-3" aria-hidden="true" />
                                Tutup Sesi
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Modal / Form Buka Sesi KBM */}
          {openingSchedule && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="open-kbm-title"
            >
              <form
                onSubmit={handleOpenSessionSubmit}
                className="bg-white w-full max-w-2xl max-h-[90vh] rounded-2xl border border-violet-200 shadow-xl flex flex-col overflow-hidden"
              >
                <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between gap-4">
                  <div>
                    <h3 id="open-kbm-title" className="text-base font-bold">
                      Buka Sesi KBM &amp; Catat Absensi Guru
                    </h3>
                    <p className="text-xs text-slate-300">
                      {subjectMap.get(openingSchedule.subject_id)?.name} · Kelas{' '}
                      {openingSchedule.kelas} ({openingSchedule.start_time}–
                      {openingSchedule.end_time} WIB)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpeningSchedule(null)}
                    aria-label="Tutup form buka sesi"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 overflow-y-auto space-y-4">
                  <div>
                    <label htmlFor="kbm-topic" className="block text-xs font-medium text-slate-700 mb-1">
                      Topik / Judul Pertemuan
                    </label>
                    <input
                      id="kbm-topic"
                      type="text"
                      required
                      value={sessionForm.topic}
                      onChange={(e) =>
                        setSessionForm((p) => ({ ...p, topic: e.target.value }))
                      }
                      placeholder="Contoh: Konfigurasi VoIP Server & Dial Plan"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="kbm-material" className="block text-xs font-medium text-slate-700 mb-1">
                      Ringkasan Materi Pembelajaran
                    </label>
                    <textarea
                      id="kbm-material"
                      rows={3}
                      required
                      value={sessionForm.material_text}
                      onChange={(e) =>
                        setSessionForm((p) => ({ ...p, material_text: e.target.value }))
                      }
                      placeholder="Tuliskan pokok materi, langkah kerja, atau poin diskusi untuk siswa PKL..."
                      className="w-full p-3 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="kbm-url" className="block text-xs font-medium text-slate-700 mb-1">
                        Link Video / YouTube / Referensi (Opsional)
                      </label>
                      <input
                        id="kbm-url"
                        type="url"
                        value={sessionForm.material_url}
                        onChange={(e) =>
                          setSessionForm((p) => ({ ...p, material_url: e.target.value }))
                        }
                        placeholder="https://youtube.com/watch?v=..."
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Upload Modul PDF / File (Opsional)
                      </label>
                      <label className="w-full h-10 px-3 rounded-lg border border-dashed border-slate-300 bg-[#F6F4FB]/50 flex items-center gap-2 text-xs text-slate-600 cursor-pointer hover:border-[#1E3A8A]">
                        <FileUp className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                        <span className="truncate">
                          {sessionForm.material_file_name || 'Pilih file PDF / Dokumen'}
                        </span>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.ppt,.pptx"
                          onChange={handleMaterialFileChange}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="kbm-task" className="block text-xs font-medium text-slate-700 mb-1">
                      Instruksi Tugas Siswa
                    </label>
                    <textarea
                      id="kbm-task"
                      rows={2}
                      value={sessionForm.task_instruction}
                      onChange={(e) =>
                        setSessionForm((p) => ({ ...p, task_instruction: e.target.value }))
                      }
                      placeholder="Instruksi penugasan mandiri yang dikumpulkan siswa di ruang kelas..."
                      className="w-full p-3 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="kbm-deadline" className="block text-xs font-medium text-slate-700 mb-1">
                      Batas Waktu Pengumpulan (WIB)
                    </label>
                    <input
                      id="kbm-deadline"
                      type="text"
                      value={sessionForm.task_deadline}
                      onChange={(e) =>
                        setSessionForm((p) => ({ ...p, task_deadline: e.target.value }))
                      }
                      placeholder="YYYY-MM-DD 21:00"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
                    />
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-violet-100 bg-[#F6F4FB]/60 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setOpeningSchedule(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-semibold hover:bg-[#B45309]"
                  >
                    Buka Sesi &amp; Catat Absensi Guru
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MONITORING KEHADIRAN & PENILAIAN */}
      {activeTab === 'monitoring' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-violet-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 flex-1">
              <label htmlFor="select-session" className="block text-xs font-medium text-slate-600">
                Pilih Sesi KBM yang Dipantau
              </label>
              <select
                id="select-session"
                value={activeMonitoringSession?.id ?? ''}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="w-full sm:max-w-xl h-10 px-3 rounded-lg border border-slate-200 bg-[#F6F4FB]/50 text-sm font-medium text-[#0F172A]"
              >
                {mySessions.map((ses) => {
                  const sch = scheduleMap.get(ses.schedule_id);
                  const sub = sch ? subjectMap.get(sch.subject_id) : undefined;
                  return (
                    <option key={ses.id} value={ses.id}>
                      {formatDateId(ses.session_date)} · {sub?.name ?? '-'} ({sch?.kelas ?? '-'}) —{' '}
                      {ses.topic}
                    </option>
                  );
                })}
              </select>
            </div>
            {activeMonitoringSession && (
              <div className="text-xs text-slate-600 font-mono tabular-nums shrink-0">
                Check-In Guru: {formatTimeWib(activeMonitoringSession.teacher_checkin_at)} ·{' '}
                <span className="font-semibold text-[#1E3A8A]">
                  {activeMonitoringSession.status === 'open' ? 'TERBUKA' : 'SELESAI'}
                </span>
              </div>
            )}
          </div>

          {!activeMonitoringSession ? (
            <div className="bg-white rounded-2xl border border-violet-200/80 p-8 text-center text-sm text-slate-500">
              Belum ada sesi KBM yang Anda buka. Silakan buka sesi pada menu Jadwal Mengajar Hari Ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* Attendance Roster */}
              <section className="bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
                <div className="px-5 py-4 border-b border-violet-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      Daftar Kehadiran Siswa ({monitoredSchedule?.kelas ?? '-'})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Ubah status kehadiran siswa secara langsung jika izin, sakit, atau alpha.
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-violet-100/80">
                  {monitoredStudents.map((st) => {
                    const att = data.studentAttendances.find(
                      (a) =>
                        a.session_id === activeMonitoringSession.id &&
                        a.student_id === st.id
                    );
                    const currentStatus: AttendanceStatus | 'belum' = att?.status ?? 'belum';
                    return (
                      <div
                        key={st.id}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#0F172A] truncate">
                            {st.full_name}
                          </div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums">
                            NISN {st.nip_nisn} ·{' '}
                            {att ? `Masuk ${formatTimeWib(att.checkin_at)}` : 'Belum absen'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <label htmlFor={`att-${st.id}`} className="sr-only">
                            Status kehadiran {st.full_name}
                          </label>
                          <select
                            id={`att-${st.id}`}
                            value={currentStatus}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val !== 'belum') {
                                setStudentAttendanceStatus(
                                  activeMonitoringSession.id,
                                  st.id,
                                  val as AttendanceStatus
                                );
                              }
                            }}
                            className="h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F6F4FB]/60 text-xs font-semibold text-[#0F172A]"
                          >
                            <option value="belum" disabled>
                              Belum Absen
                            </option>
                            <option value="hadir">Hadir</option>
                            <option value="terlambat">Terlambat</option>
                            <option value="izin">Izin</option>
                            <option value="sakit">Sakit</option>
                            <option value="alpha">Alpha</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Task Submissions & Grading */}
              <section className="bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
                <div className="px-5 py-4 border-b border-violet-100">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Pengumpulan &amp; Penilaian Tugas Siswa
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                    Instruksi: {activeMonitoringSession.task_instruction || 'Tidak ada tugas khusus.'}
                  </p>
                </div>

                <div className="divide-y divide-violet-100/80">
                  {data.taskSubmissions.filter(
                    (t) => t.session_id === activeMonitoringSession.id
                  ).length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Belum ada siswa yang mengumpulkan tugas pada sesi ini.
                    </div>
                  ) : (
                    data.taskSubmissions
                      .filter((t) => t.session_id === activeMonitoringSession.id)
                      .map((subm) => {
                        const student = profileMap.get(subm.student_id);
                        const draft = gradeDrafts[subm.id] ?? {
                          score:
                            subm.score !== null && subm.score !== undefined
                              ? String(subm.score)
                              : '',
                          feedback: subm.feedback ?? '',
                        };
                        return (
                          <div key={subm.id} className="p-5 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-sm font-semibold text-[#0F172A]">
                                  {student?.full_name ?? '-'}
                                </div>
                                <div className="text-xs text-slate-500 font-mono tabular-nums">
                                  Dikumpulkan {formatTimeWib(subm.submitted_at)}
                                  {subm.attachment_name ? ` · Lampiran: ${subm.attachment_name}` : ''}
                                </div>
                              </div>
                              <div className="text-xs font-mono tabular-nums font-bold text-[#1E3A8A]">
                                {subm.score !== null && subm.score !== undefined
                                  ? `Nilai: ${subm.score}`
                                  : 'Perlu Dinilai'}
                              </div>
                            </div>

                            <p className="text-xs text-slate-700 bg-[#F6F4FB] rounded-xl p-3 leading-relaxed">
                              {subm.answer_text}
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                              <div className="sm:col-span-3">
                                <label
                                  htmlFor={`score-${subm.id}`}
                                  className="block text-[11px] font-medium text-slate-600 mb-1"
                                >
                                  Nilai (0–100)
                                </label>
                                <input
                                  id={`score-${subm.id}`}
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={draft.score}
                                  onChange={(e) =>
                                    setGradeDrafts((prev) => ({
                                      ...prev,
                                      [subm.id]: { ...draft, score: e.target.value },
                                    }))
                                  }
                                  placeholder="88"
                                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                                />
                              </div>
                              <div className="sm:col-span-6">
                                <label
                                  htmlFor={`fb-${subm.id}`}
                                  className="block text-[11px] font-medium text-slate-600 mb-1"
                                >
                                  Catatan Penilaian
                                </label>
                                <input
                                  id={`fb-${subm.id}`}
                                  type="text"
                                  value={draft.feedback}
                                  onChange={(e) =>
                                    setGradeDrafts((prev) => ({
                                      ...prev,
                                      [subm.id]: { ...draft, feedback: e.target.value },
                                    }))
                                  }
                                  placeholder="Umpan balik singkat..."
                                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveGrade(subm.id, subm.score, subm.feedback)
                                  }
                                  className="w-full h-9 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800"
                                >
                                  Simpan Nilai
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: VALIDASI JURNAL PKL SISWA BIMBINGAN */}
      {activeTab === 'journals' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Menampilkan jurnal harian dari{' '}
              <span className="font-semibold text-[#0F172A]">{myMentees.length} siswa bimbingan PKL</span>{' '}
              Anda.
            </div>
            <div className="flex items-center gap-1 p-1 bg-white border border-violet-200/80 rounded-xl w-fit">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'pending', label: 'Menunggu' },
                  { id: 'approved', label: 'Disetujui' },
                  { id: 'revision', label: 'Perlu Revisi' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setJournalFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    journalFilter === f.id
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {menteeJournals.length === 0 ? (
            <div className="bg-white rounded-2xl border border-violet-200/80 p-8 text-center text-sm text-slate-500">
              Tidak ada jurnal PKL pada kategori filter ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {menteeJournals.map((jrn) => {
                const student = profileMap.get(jrn.student_id);
                const noteDraft = journalNotes[jrn.id] ?? jrn.mentor_note ?? '';
                return (
                  <article
                    key={jrn.id}
                    className="bg-white rounded-2xl border border-violet-200/80 p-5 flex flex-col lg:flex-row gap-5"
                  >
                    {/* Photo Thumbnail */}
                    <div className="lg:w-56 shrink-0">
                      {jrn.photo_url ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPhoto({
                              url: jrn.photo_url!,
                              caption: `${student?.full_name ?? ''} · ${formatDateId(
                                jrn.journal_date
                              )} — ${jrn.dudi_name}`,
                            })
                          }
                          aria-label={`Perbesar foto dokumentasi ${student?.full_name ?? ''}`}
                          className="w-full aspect-4/3 rounded-xl overflow-hidden border border-violet-200/80 block group relative"
                        >
                          <img
                            src={jrn.photo_url}
                            alt={`Dokumentasi PKL ${student?.full_name ?? ''} di ${jrn.dudi_name}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-103 transition-transform"
                          />
                        </button>
                      ) : (
                        <div className="w-full aspect-4/3 rounded-xl bg-[#F6F4FB] border border-violet-200/70 flex flex-col items-center justify-center text-slate-400 gap-1.5 text-xs">
                          <ImageIcon className="w-5 h-5" aria-hidden="true" />
                          <span>Tanpa Foto</span>
                        </div>
                      )}
                    </div>

                    {/* Details & Validation Controls */}
                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#0F172A]">
                            {student?.full_name ?? '-'} · {student?.kelas ?? '-'}
                          </h3>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            {formatDateId(jrn.journal_date)} · {jrn.work_start}–{jrn.work_end} WIB ·{' '}
                            {jrn.dudi_name}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold ${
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
                            ? 'Perlu Revisi'
                            : 'Menunggu Validasi'}
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed">{jrn.activity}</p>

                      <div className="pt-3 border-t border-violet-100 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                        <div className="flex-1">
                          <label
                            htmlFor={`note-${jrn.id}`}
                            className="block text-xs font-medium text-slate-600 mb-1"
                          >
                            Catatan Pembimbing PKL
                          </label>
                          <input
                            id={`note-${jrn.id}`}
                            type="text"
                            value={noteDraft}
                            onChange={(e) =>
                              setJournalNotes((prev) => ({ ...prev, [jrn.id]: e.target.value }))
                            }
                            placeholder="Berikan apresiasi atau poin yang perlu diperbaiki siswa..."
                            className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => validatePklJournal(jrn.id, 'approved', noteDraft)}
                            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Setujui
                          </button>
                          <button
                            type="button"
                            onClick={() => validatePklJournal(jrn.id, 'revision', noteDraft)}
                            className="h-10 px-3.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100 transition-colors whitespace-nowrap"
                          >
                            Perlu Revisi
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Photo Lightbox */}
          {previewPhoto && (
            <div
              className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Pratinjau foto dokumentasi PKL"
            >
              <div className="max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl">
                <div className="px-4 py-3 flex items-center justify-between border-b border-slate-200">
                  <span className="text-xs font-semibold text-[#0F172A] truncate">
                    {previewPhoto.caption}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewPhoto(null)}
                    aria-label="Tutup pratinjau foto"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <img
                  src={previewPhoto.url}
                  alt={previewPhoto.caption}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[75vh] object-contain bg-slate-950"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: LAPORAN GURU */}
      {activeTab === 'reports' && (
        <ReportsPanel scope="guru" teacherProfile={currentUser} />
      )}
    </LayoutShell>
  );
}

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
  FileText,
  NotebookPen,
  Send,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { LayoutShell, type NavItem } from './LayoutShell';
import { WibSimulationModal } from './WibSimulationModal';
import type { PeriodPreset, PklJournal } from '../types/lms';
import {
  computePklProgress,
  DAY_NAMES_ID,
  formatDateId,
  formatDayDateId,
  formatTimeWib,
  isDateInRange,
  isScheduleActiveAtWib,
  resolvePeriodRange,
} from '../utils/wibTime';
import {
  buildPklJournalPdfRows,
  formatMentorParafAndNote,
  generateOfficialPdfReport,
  PKL_JOURNAL_PDF_COLUMNS,
} from '../utils/exportPdf';
import { formatUploadFeedback, uploadAssetFile } from '../lib/supabaseClient';

const STUDENT_NAV: NavItem[] = [
  { id: 'classroom', label: 'Ruang Kelas WIB', shortLabel: 'Kelas', icon: BookOpen },
  { id: 'journal', label: 'Jurnal Harian PKL', shortLabel: 'Jurnal PKL', icon: NotebookPen },
  { id: 'export', label: 'Buku Jurnal (PDF)', shortLabel: 'Cetak PDF', icon: FileDown },
];

export function StudentDashboard() {
  const {
    data,
    currentUser,
    wibNow,
    simulatedWib,
    canSimulateTime,
    studentCheckInSession,
    submitTaskAnswer,
    createPklJournal,
    updatePklJournalEntry,
    notify,
  } = useLms();

  const [activeTab, setActiveTab] = useState('classroom');
  const [openedSessionId, setOpenedSessionId] = useState<string | null>(null);
  const [simOpen, setSimOpen] = useState(false);

  // Task submission state
  const [taskAnswer, setTaskAnswer] = useState('');
  const [taskFileName, setTaskFileName] = useState('');
  const [taskFileUrl, setTaskFileUrl] = useState<string | null>(null);

  // PKL Journal form state
  const [editingJournalId, setEditingJournalId] = useState<string | null>(null);
  const [journalForm, setJournalForm] = useState({
    journal_date: wibNow.dateStr,
    dudi_name: currentUser?.dudi_name ?? '',
    work_start: '08:00',
    work_end: '16:00',
    activity: '',
    photo_url: '',
  });

  // Export filter for Student personal PDF book
  const [exportPeriod, setExportPeriod] = useState<PeriodPreset>('all');
  const [exportingPdf, setExportingPdf] = useState(false);

  if (!currentUser) return null;

  const wib = wibNow;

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

  // Class schedules for this student
  const classSchedules = useMemo(
    () => data.schedules.filter((sc) => sc.kelas === currentUser.kelas),
    [data.schedules, currentUser.kelas]
  );

  // Find currently active schedule + open session strictly using Asia/Jakarta (WIB)
  const liveMatch = useMemo(() => {
    for (const sc of classSchedules) {
      if (isScheduleActiveAtWib(sc, wib)) {
        const openSession = data.learningSessions.find(
          (ses) =>
            ses.schedule_id === sc.id &&
            ses.session_date === wib.dateStr &&
            ses.status === 'open'
        );
        return { schedule: sc, session: openSession ?? null };
      }
    }
    return null;
  }, [classSchedules, wib, data.learningSessions]);

  const existingLiveAttendance = useMemo(() => {
    if (!liveMatch?.session) return null;
    return (
      data.studentAttendances.find(
        (a) =>
          a.session_id === liveMatch.session!.id &&
          a.student_id === currentUser.id
      ) ?? null
    );
  }, [data.studentAttendances, liveMatch, currentUser.id]);

  // Upcoming schedules for student's class
  const upcomingSchedules = useMemo(() => {
    return classSchedules
      .filter((sc) => !liveMatch || sc.id !== liveMatch.schedule.id)
      .sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time));
  }, [classSchedules, liveMatch]);

  // Past or open sessions for student's class (so materials remain readable anytime)
  const classSessionHistory = useMemo(() => {
    const classScheduleIds = new Set(classSchedules.map((sc) => sc.id));
    return data.learningSessions
      .filter((ses) => classScheduleIds.has(ses.schedule_id))
      .sort((a, b) => b.session_date.localeCompare(a.session_date));
  }, [classSchedules, data.learningSessions]);

  const openedSession = useMemo(
    () => data.learningSessions.find((s) => s.id === openedSessionId) ?? null,
    [data.learningSessions, openedSessionId]
  );

  const openedSessionAttendance = useMemo(() => {
    if (!openedSession) return null;
    return (
      data.studentAttendances.find(
        (a) => a.session_id === openedSession.id && a.student_id === currentUser.id
      ) ?? null
    );
  }, [data.studentAttendances, openedSession, currentUser.id]);

  const openedSessionSubmission = useMemo(() => {
    if (!openedSession) return null;
    return (
      data.taskSubmissions.find(
        (t) => t.session_id === openedSession.id && t.student_id === currentUser.id
      ) ?? null
    );
  }, [data.taskSubmissions, openedSession, currentUser.id]);

  // Student's own PKL Journals
  const myJournals = useMemo(
    () =>
      data.pklJournals
        .filter((j) => j.student_id === currentUser.id)
        .sort((a, b) => b.journal_date.localeCompare(a.journal_date)),
    [data.pklJournals, currentUser.id]
  );

  const pklProgress = useMemo(
    () =>
      computePklProgress(
        data.schoolSettings.pkl_start_date,
        data.schoolSettings.pkl_end_date,
        wib.dateStr,
        myJournals
      ),
    [data.schoolSettings, wib.dateStr, myJournals]
  );

  const exportRange = useMemo(
    () =>
      resolvePeriodRange(
        data.schoolSettings.pkl_start_date,
        data.schoolSettings.pkl_end_date,
        { period: exportPeriod, startDate: '', endDate: '' }
      ),
    [data.schoolSettings, exportPeriod]
  );

  const filteredExportJournals = useMemo(
    () =>
      myJournals
        .filter((j) => isDateInRange(j.journal_date, exportRange.startDate, exportRange.endDate))
        .sort((a, b) => a.journal_date.localeCompare(b.journal_date)),
    [myJournals, exportRange]
  );

  const handleEnterLiveClass = (sessionId: string) => {
    studentCheckInSession(sessionId, currentUser.id);
    const existingSub = data.taskSubmissions.find(
      (t) => t.session_id === sessionId && t.student_id === currentUser.id
    );
    setTaskAnswer(existingSub?.answer_text ?? '');
    setTaskFileName(existingSub?.attachment_name ?? '');
    setTaskFileUrl(existingSub?.attachment_url ?? null);
    setOpenedSessionId(sessionId);
  };

  const handleOpenHistorySession = (sessionId: string) => {
    const existingSub = data.taskSubmissions.find(
      (t) => t.session_id === sessionId && t.student_id === currentUser.id
    );
    setTaskAnswer(existingSub?.answer_text ?? '');
    setTaskFileName(existingSub?.attachment_name ?? '');
    setTaskFileUrl(existingSub?.attachment_url ?? null);
    setOpenedSessionId(sessionId);
  };

  const handleTaskFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadAssetFile(file, 'submissions');
      setTaskFileUrl(uploaded.url);
      setTaskFileName(uploaded.fileName);
      const feedback = formatUploadFeedback(uploaded, `Lampiran ${uploaded.fileName}`);
      notify(feedback.message, feedback.type);
    } catch {
      notify('Gagal mengunggah lampiran tugas.', 'error');
    }
  };

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!openedSession) return;
    if (!taskAnswer.trim()) {
      notify('Tuliskan uraian jawaban tugas terlebih dahulu.', 'error');
      return;
    }
    submitTaskAnswer({
      session_id: openedSession.id,
      student_id: currentUser.id,
      answer_text: taskAnswer.trim(),
      attachment_url: taskFileUrl,
      attachment_name: taskFileName || null,
    });
  };

  const handleJournalPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadAssetFile(file, 'journals');
      setJournalForm((prev) => ({ ...prev, photo_url: uploaded.url }));
      const feedback = formatUploadFeedback(uploaded, 'Foto dokumentasi PKL');
      notify(feedback.message, feedback.type);
    } catch {
      notify('Gagal membaca foto dokumentasi.', 'error');
    }
  };

  const handleSaveJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalForm.dudi_name.trim() || !journalForm.activity.trim()) {
      notify('Nama DUDI dan uraian kegiatan harian wajib diisi.', 'error');
      return;
    }

    if (editingJournalId) {
      updatePklJournalEntry(editingJournalId, {
        journal_date: journalForm.journal_date,
        dudi_name: journalForm.dudi_name.trim(),
        work_start: journalForm.work_start,
        work_end: journalForm.work_end,
        activity: journalForm.activity.trim(),
        photo_url: journalForm.photo_url || null,
      });
      setEditingJournalId(null);
    } else {
      createPklJournal({
        student_id: currentUser.id,
        journal_date: journalForm.journal_date,
        dudi_name: journalForm.dudi_name.trim(),
        work_start: journalForm.work_start,
        work_end: journalForm.work_end,
        activity: journalForm.activity.trim(),
        photo_url: journalForm.photo_url || null,
      });
    }

    setJournalForm({
      journal_date: wib.dateStr,
      dudi_name: currentUser.dudi_name ?? '',
      work_start: '08:00',
      work_end: '16:00',
      activity: '',
      photo_url: '',
    });
  };

  const handleStartEditRevision = (jrn: PklJournal) => {
    setEditingJournalId(jrn.id);
    setJournalForm({
      journal_date: jrn.journal_date,
      dudi_name: jrn.dudi_name,
      work_start: jrn.work_start,
      work_end: jrn.work_end,
      activity: jrn.activity,
      photo_url: jrn.photo_url ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExportStudentJournalPdf = async () => {
    setExportingPdf(true);
    try {
      const mentor = currentUser.pembimbing_id
        ? profileMap.get(currentUser.pembimbing_id)
        : null;
      await generateOfficialPdfReport({
        settings: data.schoolSettings,
        title: 'Buku Jurnal Kegiatan Harian Praktik Kerja Lapangan (PKL)',
        subtitle: exportRange.label,
        metadataLines: [
          `Nama Siswa: ${currentUser.full_name}  |  NISN: ${currentUser.nip_nisn}  |  Kelas/Jurusan: ${
            currentUser.kelas ?? '-'
          } (${currentUser.jurusan ?? '-'})`,
          `Tempat PKL (DUDI): ${currentUser.dudi_name ?? '-'}  |  Pembimbing Sekolah: ${
            mentor?.full_name ?? '-'
          }`,
        ],
        columns: [...PKL_JOURNAL_PDF_COLUMNS],
        rows: buildPklJournalPdfRows(filteredExportJournals, {
          includeStudentHeader: false,
        }),
        columnStyles: {
          0: { cellWidth: 9, halign: 'center' },
          1: { cellWidth: 30 },
          2: { cellWidth: 24 },
          3: { cellWidth: 64 },
          4: { cellWidth: 22, halign: 'center' },
          5: { cellWidth: 33 },
        },
        summaryText: `Total Entri Jurnal: ${filteredExportJournals.length} hari kegiatan (${
          filteredExportJournals.filter((j) => j.status === 'approved').length
        } Disetujui oleh Pembimbing).`,
        rightSigner: {
          roleLabel: 'Guru Pembimbing PKL',
          name: mentor?.full_name ?? 'Pembimbing PKL',
          nip: mentor?.nip_nisn ?? '-',
        },
        fileName: `Buku_Jurnal_PKL_${currentUser.full_name.replace(/\s+/g, '_')}.pdf`,
        orientation: 'portrait',
      });
      notify('Buku Jurnal PKL (PDF) lengkap berhasil diunduh.');
    } catch {
      notify('Gagal membuat file Buku Jurnal PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const pageTitleMap: Record<string, string> = {
    classroom: openedSession ? 'Ruang Belajar Daring' : 'Smart Classroom PKL',
    journal: 'Jurnal Harian PKL (3 Bulan)',
    export: 'Cetak Buku Jurnal PKL (PDF)',
  };

  return (
    <LayoutShell
      navItems={STUDENT_NAV}
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
        setOpenedSessionId(null);
      }}
      pageTitle={pageTitleMap[activeTab] ?? 'Portal Siswa PKL'}
      isStudentMobileFirst
    >
      {/* TAB 1: SMART CLASSROOM ACCESS & RUANG BELAJAR */}
      {activeTab === 'classroom' && !openedSession && (
        <div className="space-y-6">
          {/* Focal Hero: Live WIB Clock & Kelas Sedang Berlangsung */}
          <section className="bg-[#0F172A] text-white rounded-2xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <p className="text-xs font-medium text-[#F59E0B]">
                  {currentUser.kelas} · {currentUser.dudi_name}
                </p>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight mt-0.5">
                  Halo, {currentUser.full_name}
                </h2>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <Clock className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                <div>
                  <div className="text-lg sm:text-xl font-bold text-white leading-none">
                    {wib.timeStr} WIB
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{wib.formattedDate}</div>
                </div>
              </div>
            </div>

            {/* Active Session Status Card */}
            {liveMatch ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F59E0B]">
                    Kelas Sedang Berlangsung · {liveMatch.schedule.start_time}–
                    {liveMatch.schedule.end_time} WIB
                  </span>
                  <span className="text-slate-300 font-mono tabular-nums">
                    {liveMatch.session
                      ? `Dibuka guru ${formatTimeWib(liveMatch.session.teacher_checkin_at)} · Batas tepat waktu ${data.schoolSettings.late_tolerance_minutes} mnt`
                      : `Toleransi hadir: ${data.schoolSettings.late_tolerance_minutes} menit`}
                  </span>
                </div>

                <div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                    {subjectMap.get(liveMatch.schedule.subject_id)?.name ?? 'Mata Pelajaran'}
                  </h3>
                  <p className="text-sm text-slate-300 mt-1">
                    Pengampu:{' '}
                    {
                      profileMap.get(
                        subjectMap.get(liveMatch.schedule.subject_id)?.teacher_id ?? ''
                      )?.full_name
                    }
                    {liveMatch.session ? ` · Topik: ${liveMatch.session.topic}` : ''}
                  </p>
                </div>

                {liveMatch.session ? (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                    {existingLiveAttendance ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenHistorySession(liveMatch.session!.id)}
                          className="min-h-[48px] px-6 py-3 rounded-xl bg-[#1E3A8A] text-white text-sm font-bold hover:bg-[#1E3A8A]/90 transition-colors inline-flex items-center justify-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                          Buka Ruang Belajar (Sudah Absen)
                        </button>
                        <span className="text-xs text-slate-300 font-mono tabular-nums">
                          Tercatat (1x/sesi):{' '}
                          <strong
                            className={
                              existingLiveAttendance.status === 'terlambat'
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                            }
                          >
                            {existingLiveAttendance.status.toUpperCase()}
                          </strong>{' '}
                          pada {formatTimeWib(existingLiveAttendance.checkin_at)}
                        </span>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleEnterLiveClass(liveMatch.session!.id)}
                          className="min-h-[48px] px-6 py-3 rounded-xl bg-[#D97706] text-white text-sm font-bold hover:bg-[#B45309] transition-colors inline-flex items-center justify-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          Masuk Kelas &amp; Absen
                        </button>
                        <span className="text-xs text-slate-300">
                          Absen hanya 1x per sesi. Lebih dari {data.schoolSettings.late_tolerance_minutes} menit sejak sesi dibuka guru otomatis tercatat Terlambat.
                        </span>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-amber-300">
                    Jam pelajaran sudah dimulai, namun guru pengampu belum membuka sesi KBM. Silakan muat ulang beberapa saat lagi.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-400">
                  Di Luar Jam Pelajaran Aktif ({wib.dayName}, {wib.hhmm} WIB)
                </div>
                <h3 className="text-lg font-bold text-white">
                  Belum Ada Kelas Daring yang Berlangsung Saat Ini
                </h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  Anda tetap dapat membaca ulang materi pada riwayat kelas sebelumnya atau mengisi Jurnal Harian PKL di tempat DUDI.
                </p>
                {canSimulateTime && (
                  <button
                    type="button"
                    onClick={() => setSimOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-semibold text-[#F59E0B] hover:bg-slate-800 transition-colors"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    {simulatedWib ? 'Ubah Simulasi Jam/Hari WIB' : 'Uji dengan Simulasi Jam/Hari WIB'}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* 2-Column Below Hero: Upcoming Schedule + Past Classes History */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Jadwal Mapel Berikutnya */}
            <section className="lg:col-span-5 bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
              <div className="px-5 py-4 border-b border-violet-100">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Jadwal KBM Daring Berikutnya ({currentUser.kelas})
                </h3>
              </div>
              <div className="divide-y divide-violet-100/80">
                {upcomingSchedules.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500 text-center">
                    Belum ada jadwal tambahan terdaftar untuk kelas Anda.
                  </div>
                ) : (
                  upcomingSchedules.map((sc) => {
                    const sub = subjectMap.get(sc.subject_id);
                    const teacher = sub ? profileMap.get(sub.teacher_id) : undefined;
                    return (
                      <div key={sc.id} className="px-5 py-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#1E3A8A]">
                            {DAY_NAMES_ID[sc.day_of_week]}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {sc.start_time}–{sc.end_time} WIB
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {sub?.name ?? '-'}
                        </div>
                        <div className="text-xs text-slate-500">{teacher?.full_name ?? '-'}</div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Riwayat Kelas & Materi */}
            <section className="lg:col-span-7 bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
              <div className="px-5 py-4 border-b border-violet-100">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Riwayat Kelas &amp; Arsip Materi Belajar
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ketuk pertemuan untuk membaca ulang materi atau melihat nilai tugas Anda.
                </p>
              </div>
              <div className="divide-y divide-violet-100/80">
                {classSessionHistory.map((ses) => {
                  const sch = scheduleMap.get(ses.schedule_id);
                  const sub = sch ? subjectMap.get(sch.subject_id) : undefined;
                  const att = data.studentAttendances.find(
                    (a) => a.session_id === ses.id && a.student_id === currentUser.id
                  );
                  const subm = data.taskSubmissions.find(
                    (t) => t.session_id === ses.id && t.student_id === currentUser.id
                  );
                  return (
                    <button
                      key={ses.id}
                      type="button"
                      onClick={() => handleOpenHistorySession(ses.id)}
                      className="w-full text-left px-5 py-4 hover:bg-[#F6F4FB]/70 transition-colors flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {formatDateId(ses.session_date)} · {sub?.name ?? '-'}
                        </div>
                        <div className="text-sm font-semibold text-[#0F172A] truncate">
                          {ses.topic}
                        </div>
                        <div className="text-xs text-slate-600">
                          Absensi:{' '}
                          <span className="font-semibold uppercase">
                            {att ? att.status : 'Belum Tercatat'}
                          </span>{' '}
                          · Tugas:{' '}
                          <span className="font-semibold text-[#1E3A8A]">
                            {subm
                              ? subm.score !== null && subm.score !== undefined
                                ? `Nilai ${subm.score}`
                                : 'Terkumpul'
                              : 'Belum Dikumpulkan'}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#1E3A8A] shrink-0">
                        Buka Materi
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ACTIVE RUANG BELAJAR DETAIL VIEW */}
      {activeTab === 'classroom' && openedSession && (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setOpenedSessionId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] hover:underline min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Kembali ke Daftar Kelas
          </button>

          <div className="bg-white rounded-2xl border border-violet-200/80 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-violet-100">
              <div className="space-y-1">
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  {formatDateId(openedSession.session_date)} ·{' '}
                  {
                    subjectMap.get(
                      scheduleMap.get(openedSession.schedule_id)?.subject_id ?? ''
                    )?.name
                  }
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-[#0F172A]">
                  {openedSession.topic}
                </h2>
                <div className="text-xs text-slate-600">
                  Guru: {profileMap.get(openedSession.teacher_id)?.full_name ?? '-'}
                </div>
              </div>

              <div className="text-xs font-semibold">
                {openedSessionAttendance ? (
                  <span
                    className={
                      openedSessionAttendance.status === 'hadir'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }
                  >
                    Absensi Tercatat: {openedSessionAttendance.status.toUpperCase()} (
                    {formatTimeWib(openedSessionAttendance.checkin_at)})
                  </span>
                ) : (
                  <span className="text-slate-500">Mode Baca Arsip Materi</span>
                )}
              </div>
            </div>

            {/* Material Content */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#0F172A]">Materi Pembelajaran</h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {openedSession.material_text}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {openedSession.material_url && (
                  <a
                    href={openedSession.material_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1E3A8A]/90 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    Buka Video / Referensi Materi
                  </a>
                )}
                {openedSession.material_file_name && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <FileText className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
                    Lampiran Modul: {openedSession.material_file_name}
                  </span>
                )}
              </div>
            </div>

            {/* Task Instruction & Submission Form */}
            <div className="pt-5 border-t border-violet-100 space-y-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">Instruksi &amp; Pengumpulan Tugas</h3>
                  {openedSession.task_deadline && (
                    <span className="text-xs font-mono tabular-nums text-amber-700 font-medium">
                      Batas: {openedSession.task_deadline} WIB
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {openedSession.task_instruction || 'Tidak ada instruksi tugas pada sesi ini.'}
                </p>
              </div>

              {openedSessionSubmission &&
                openedSessionSubmission.score !== null &&
                openedSessionSubmission.score !== undefined && (
                  <div className="p-4 rounded-xl bg-[#F6F4FB] border border-violet-200/80 space-y-1">
                    <div className="text-xs font-bold text-emerald-700 font-mono tabular-nums">
                      Nilai Tugas Anda: {openedSessionSubmission.score} / 100
                    </div>
                    <p className="text-xs text-slate-700">
                      Catatan Guru: {openedSessionSubmission.feedback || 'Sudah dinilai.'}
                    </p>
                  </div>
                )}

              <form onSubmit={handleSubmitTask} className="space-y-3">
                <div>
                  <label htmlFor="task-answer" className="block text-xs font-medium text-slate-700 mb-1">
                    Jawaban Tugas Anda
                  </label>
                  <textarea
                    id="task-answer"
                    rows={4}
                    required
                    value={taskAnswer}
                    onChange={(e) => setTaskAnswer(e.target.value)}
                    placeholder="Tuliskan hasil rangkuman, laporan praktik, atau jawaban tugas Anda di sini..."
                    className="w-full p-3.5 rounded-xl border border-slate-200 text-sm text-[#0F172A]"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 bg-[#F6F4FB]/50 text-xs font-medium text-slate-700 cursor-pointer hover:border-[#1E3A8A]">
                    <Upload className="w-4 h-4 text-[#1E3A8A]" aria-hidden="true" />
                    <span className="truncate max-w-xs">
                      {taskFileName || 'Lampirkan File PDF / Foto (Opsional)'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,image/*"
                      onChange={handleTaskFileUpload}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="submit"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-bold hover:bg-[#B45309] transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    {openedSessionSubmission ? 'Perbarui Jawaban Tugas' : 'Kirim Jawaban Tugas'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: JURNAL HARIAN PKL (3 BULAN) */}
      {activeTab === 'journal' && (
        <div className="space-y-6">
          {/* 3-Month Progress Overview Card */}
          <section className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Progres Jurnal PKL 3 Bulan (Bulan ke-{pklProgress.currentMonthIndex})
                </h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {formatDateId(data.schoolSettings.pkl_start_date)} –{' '}
                  {formatDateId(data.schoolSettings.pkl_end_date)}
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <span className="text-xl font-bold text-[#1E3A8A]">
                  {pklProgress.completionPercent}%
                </span>
                <span className="block text-[11px] text-slate-500">
                  {pklProgress.totalSubmitted} / {pklProgress.targetWorkDays} hari target
                </span>
              </div>
            </div>

            <div
              className="w-full h-2.5 rounded-full bg-violet-100 overflow-hidden"
              role="progressbar"
              aria-valuenow={pklProgress.completionPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Persentase ketercapaian jurnal PKL 3 bulan"
            >
              <div
                className="h-full bg-[#D97706] rounded-full transition-all duration-300"
                style={{ width: `${Math.max(4, pklProgress.completionPercent)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
              <span className="text-emerald-700 font-semibold">
                Disetujui: {pklProgress.approvedCount}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 font-semibold">
                Menunggu: {pklProgress.pendingCount}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-rose-700 font-semibold">
                Perlu Revisi: {pklProgress.revisionCount}
              </span>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Mobile-First Daily Journal Form */}
            <form
              onSubmit={handleSaveJournal}
              className="lg:col-span-5 bg-white rounded-2xl border border-violet-200/80 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  {editingJournalId ? 'Perbaiki Jurnal (Revisi)' : 'Isi Jurnal Harian PKL'}
                </h3>
                {editingJournalId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingJournalId(null);
                      setJournalForm({
                        journal_date: wib.dateStr,
                        dudi_name: currentUser.dudi_name ?? '',
                        work_start: '08:00',
                        work_end: '16:00',
                        activity: '',
                        photo_url: '',
                      });
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="jrn-date" className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal Kegiatan
                  </label>
                  <input
                    id="jrn-date"
                    type="date"
                    required
                    value={journalForm.journal_date}
                    onChange={(e) =>
                      setJournalForm((p) => ({ ...p, journal_date: e.target.value }))
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="jrn-dudi" className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Tempat PKL (DUDI)
                  </label>
                  <input
                    id="jrn-dudi"
                    type="text"
                    required
                    value={journalForm.dudi_name}
                    onChange={(e) =>
                      setJournalForm((p) => ({ ...p, dudi_name: e.target.value }))
                    }
                    placeholder="PT / CV / Instansi"
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="jrn-start" className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Masuk PKL
                  </label>
                  <input
                    id="jrn-start"
                    type="time"
                    required
                    value={journalForm.work_start}
                    onChange={(e) =>
                      setJournalForm((p) => ({ ...p, work_start: e.target.value }))
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="jrn-end" className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Pulang PKL
                  </label>
                  <input
                    id="jrn-end"
                    type="time"
                    required
                    value={journalForm.work_end}
                    onChange={(e) =>
                      setJournalForm((p) => ({ ...p, work_end: e.target.value }))
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="jrn-act" className="block text-xs font-medium text-slate-700 mb-1">
                  Uraian Kegiatan Harian di DUDI
                </label>
                <textarea
                  id="jrn-act"
                  rows={4}
                  required
                  value={journalForm.activity}
                  onChange={(e) =>
                    setJournalForm((p) => ({ ...p, activity: e.target.value }))
                  }
                  placeholder="Jelaskan pekerjaan yang dilakukan hari ini, alat yang dipakai, serta hasil kerjanya..."
                  className="w-full p-3.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700">
                  Foto Dokumentasi Kegiatan
                </label>
                <label className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-[#F6F4FB]/50 flex items-center justify-center gap-2 text-xs font-semibold text-[#1E3A8A] cursor-pointer hover:border-[#1E3A8A]">
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {journalForm.photo_url ? 'Ganti Foto Dokumentasi' : 'Unggah / Ambil Foto Kegiatan'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleJournalPhotoUpload}
                    className="sr-only"
                  />
                </label>
                {journalForm.photo_url && (
                  <img
                    src={journalForm.photo_url}
                    alt="Pratinjau foto kegiatan PKL"
                    referrerPolicy="no-referrer"
                    className="w-full h-40 object-cover rounded-xl border border-violet-200"
                  />
                )}
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#0F172A] text-white text-sm font-bold hover:bg-slate-800 transition-colors"
              >
                {editingJournalId ? 'Kirim Ulang Revisi Jurnal' : 'Simpan Jurnal Harian PKL'}
              </button>
            </form>

            {/* Journal History List */}
            <section className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Riwayat Jurnal Harian Anda ({myJournals.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('export')}
                  className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                >
                  Unduh Buku Jurnal PDF
                </button>
              </div>

              {myJournals.length === 0 ? (
                <div className="bg-white rounded-2xl border border-violet-200/80 p-8 text-center text-sm text-slate-500">
                  Belum ada jurnal PKL yang dicatat. Mulai isi kegiatan hari pertama Anda di formulir.
                </div>
              ) : (
                myJournals.map((jrn) => (
                  <article
                    key={jrn.id}
                    className="bg-white rounded-2xl border border-violet-200/80 p-4 sm:p-5 flex flex-col sm:flex-row gap-4"
                  >
                    {jrn.photo_url && (
                      <img
                        src={jrn.photo_url}
                        alt={`Dokumentasi PKL ${formatDateId(jrn.journal_date)}`}
                        referrerPolicy="no-referrer"
                        className="w-full sm:w-32 h-36 sm:h-24 object-cover rounded-xl border border-violet-200/70 shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          <span className="font-semibold text-[#0F172A]">
                            {formatDateId(jrn.journal_date)}
                          </span>{' '}
                          · {jrn.work_start}–{jrn.work_end} WIB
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

                      <div className="text-xs font-medium text-[#1E3A8A]">{jrn.dudi_name}</div>
                      <p className="text-sm text-slate-700 leading-relaxed">{jrn.activity}</p>

                      {jrn.mentor_note && (
                        <div className="text-xs text-slate-600 bg-[#F6F4FB] rounded-lg px-3 py-2">
                          <span className="font-semibold text-[#0F172A]">Catatan Pembimbing: </span>
                          {jrn.mentor_note}
                        </div>
                      )}

                      {jrn.status === 'revision' && (
                        <button
                          type="button"
                          onClick={() => handleStartEditRevision(jrn)}
                          className="text-xs font-semibold text-[#D97706] hover:underline"
                        >
                          Edit &amp; Kirim Ulang Jurnal Ini
                        </button>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: EXPORT BUKU JURNAL PKL PRIBADI (PDF) */}
      {activeTab === 'export' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-violet-200/80 p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Unduh Buku Jurnal PKL Resmi (PDF)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
                Dokumen dicetak dengan Kop Surat resmi {data.schoolSettings.school_name}, identitas siswa &amp; DUDI, tabel kegiatan tervalidasi, serta blok tanda tangan Kepala Sekolah dan Guru Pembimbing untuk lampiran laporan akhir PKL.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <select
                aria-label="Pilih periode buku jurnal PKL"
                value={exportPeriod}
                onChange={(e) => setExportPeriod(e.target.value as PeriodPreset)}
                className="h-11 px-3.5 rounded-xl border border-slate-200 bg-[#F6F4FB]/60 text-xs font-semibold text-[#0F172A]"
              >
                <option value="all">Lengkap 3 Bulan (Bulan 1–3)</option>
                <option value="month_1">Bulan ke-1</option>
                <option value="month_2">Bulan ke-2</option>
                <option value="month_3">Bulan ke-3</option>
              </select>

              <button
                type="button"
                onClick={handleExportStudentJournalPdf}
                disabled={exportingPdf}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-bold hover:bg-[#B45309] transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <FileDown className="w-4 h-4" aria-hidden="true" />
                {exportingPdf ? 'Menyiapkan PDF...' : 'Unduh Buku Jurnal PKL (PDF)'}
              </button>
            </div>
          </div>

          {/* Preview Table */}
          <div className="bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
            <div className="px-5 py-4 border-b border-violet-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-semibold text-[#0F172A]">{exportRange.label}</span>
              <span className="font-mono tabular-nums">
                {filteredExportJournals.length} kegiatan siap cetak
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-violet-100 bg-[#F6F4FB]/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 w-12">No</th>
                    <th className="py-3 px-4">Hari/Tanggal</th>
                    <th className="py-3 px-4">Jam Kerja</th>
                    <th className="py-3 px-4">Uraian Kegiatan di DUDI</th>
                    <th className="py-3 px-4">Status Validasi</th>
                    <th className="py-3 px-4">Paraf/Catatan Pembimbing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-100/70 text-sm">
                  {filteredExportJournals.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500 text-xs">
                        Belum ada entri jurnal pada periode yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filteredExportJournals.map((j, idx) => (
                      <tr key={j.id} className="hover:bg-[#F6F4FB]/40 align-top">
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-medium text-[#0F172A]">
                          {formatDayDateId(j.journal_date)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-xs text-slate-600">
                          {j.work_start}–{j.work_end} WIB
                        </td>
                        <td className="py-3 px-4 text-slate-700 max-w-md space-y-0.5">
                          <div className="text-xs font-semibold text-[#1E3A8A]">
                            {j.dudi_name}
                          </div>
                          <div>{j.activity}</div>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                          <span
                            className={
                              j.status === 'approved'
                                ? 'text-emerald-700'
                                : j.status === 'revision'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }
                          >
                            {j.status === 'approved'
                              ? 'Disetujui'
                              : j.status === 'revision'
                              ? 'Perlu Revisi'
                              : 'Menunggu'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-pre-line max-w-xs">
                          {formatMentorParafAndNote(j.status, j.mentor_note)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      <WibSimulationModal open={simOpen} onClose={() => setSimOpen(false)} />
    </LayoutShell>
  );
}

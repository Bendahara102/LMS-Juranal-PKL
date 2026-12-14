import { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, RefreshCw } from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import type { PeriodPreset, Profile, ReportFilter } from '../types/lms';
import {
  computeAttendanceSummary,
  DAY_NAMES_ID,
  formatDateId,
  formatDayDateId,
  formatTimeWib,
  isDateInRange,
  resolvePeriodRange,
} from '../utils/wibTime';
import {
  buildPklJournalPdfRows,
  formatMentorParafAndNote,
  generateOfficialPdfReport,
  PKL_JOURNAL_PDF_COLUMNS,
} from '../utils/exportPdf';
import { exportOfficialExcelReport } from '../utils/exportExcel';
import { AVAILABLE_CLASSES } from '../data/demoSeed';

type ReportTab = 'teacher_attendance' | 'student_attendance' | 'task_grades' | 'pkl_journals';

interface ReportsPanelProps {
  scope: 'admin' | 'guru';
  teacherProfile?: Profile;
}

export function ReportsPanel({ scope, teacherProfile }: ReportsPanelProps) {
  const { data, notify, refreshDataFromSupabase, syncingSupabase } = useLms();
  const [activeReport, setActiveReport] = useState<ReportTab>('teacher_attendance');
  const [exporting, setExporting] = useState<'pdf' | 'excel' | null>(null);

  const [filter, setFilter] = useState<ReportFilter>({
    period: 'all',
    startDate: data.schoolSettings.pkl_start_date,
    endDate: data.schoolSettings.pkl_end_date,
    kelas: 'ALL',
    subjectId: 'ALL',
    studentId: 'ALL',
  });

  const periodRange = useMemo(
    () =>
      resolvePeriodRange(
        data.schoolSettings.pkl_start_date,
        data.schoolSettings.pkl_end_date,
        filter
      ),
    [data.schoolSettings.pkl_start_date, data.schoolSettings.pkl_end_date, filter]
  );

  // Scope subjects & students based on Admin vs Guru
  const scopedSubjects = useMemo(() => {
    if (scope === 'guru' && teacherProfile) {
      return data.subjects.filter((s) => s.teacher_id === teacherProfile.id);
    }
    return data.subjects;
  }, [data.subjects, scope, teacherProfile]);

  const scopedStudents = useMemo(() => {
    const allStudents = data.profiles.filter((p) => p.role === 'siswa');
    if (scope === 'guru' && teacherProfile) {
      const taughtClasses = new Set(scopedSubjects.map((s) => s.kelas));
      return allStudents.filter(
        (st) =>
          st.pembimbing_id === teacherProfile.id ||
          (st.kelas ? taughtClasses.has(st.kelas) : false)
      );
    }
    return allStudents;
  }, [data.profiles, scope, teacherProfile, scopedSubjects]);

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

  // --- 1. REKAP ABSENSI GURU ---
  const teacherAttendanceRows = useMemo(() => {
    return data.learningSessions
      .filter((ses) => {
        if (scope === 'guru' && teacherProfile && ses.teacher_id !== teacherProfile.id) {
          return false;
        }
        if (!isDateInRange(ses.session_date, periodRange.startDate, periodRange.endDate)) {
          return false;
        }
        const sch = scheduleMap.get(ses.schedule_id);
        if (!sch) return false;
        if (filter.kelas !== 'ALL' && sch.kelas !== filter.kelas) return false;
        if (filter.subjectId !== 'ALL' && sch.subject_id !== filter.subjectId) return false;
        return true;
      })
      .sort((a, b) => b.session_date.localeCompare(a.session_date))
      .map((ses, idx) => {
        const sch = scheduleMap.get(ses.schedule_id);
        const sub = sch ? subjectMap.get(sch.subject_id) : undefined;
        const teacher = profileMap.get(ses.teacher_id);
        const presentCount = data.studentAttendances.filter(
          (a) =>
            a.session_id === ses.id &&
            (a.status === 'hadir' || a.status === 'terlambat')
        ).length;
        return {
          no: idx + 1,
          tanggal: formatDateId(ses.session_date),
          hari: sch ? DAY_NAMES_ID[sch.day_of_week] : '-',
          jam: sch ? `${sch.start_time}–${sch.end_time}` : '-',
          guru: teacher?.full_name ?? '-',
          mapel: sub?.name ?? '-',
          kelas: sch?.kelas ?? '-',
          checkin: formatTimeWib(ses.teacher_checkin_at),
          topik: ses.topic,
          siswaHadir: presentCount,
          status: ses.status === 'open' ? 'Berlangsung' : 'Selesai',
        };
      });
  }, [
    data.learningSessions,
    data.studentAttendances,
    scope,
    teacherProfile,
    periodRange,
    filter.kelas,
    filter.subjectId,
    scheduleMap,
    subjectMap,
    profileMap,
  ]);

  // --- 2. REKAP ABSENSI SISWA ---
  const studentAttendanceRows = useMemo(() => {
    const validSessionIds = new Set(
      data.learningSessions
        .filter((ses) => {
          if (scope === 'guru' && teacherProfile && ses.teacher_id !== teacherProfile.id) {
            return false;
          }
          if (!isDateInRange(ses.session_date, periodRange.startDate, periodRange.endDate)) {
            return false;
          }
          const sch = scheduleMap.get(ses.schedule_id);
          if (!sch) return false;
          if (filter.kelas !== 'ALL' && sch.kelas !== filter.kelas) return false;
          if (filter.subjectId !== 'ALL' && sch.subject_id !== filter.subjectId) return false;
          return true;
        })
        .map((s) => s.id)
    );

    const sessionMap = new Map(data.learningSessions.map((s) => [s.id, s]));

    return data.studentAttendances
      .filter((att) => {
        if (!validSessionIds.has(att.session_id)) return false;
        if (filter.studentId !== 'ALL' && att.student_id !== filter.studentId) return false;
        return true;
      })
      .map((att, idx) => {
        const ses = sessionMap.get(att.session_id);
        const sch = ses ? scheduleMap.get(ses.schedule_id) : undefined;
        const sub = sch ? subjectMap.get(sch.subject_id) : undefined;
        const student = profileMap.get(att.student_id);
        return {
          no: idx + 1,
          tanggal: ses ? formatDateId(ses.session_date) : '-',
          nisn: student?.nip_nisn ?? '-',
          namaSiswa: student?.full_name ?? '-',
          kelas: student?.kelas ?? sch?.kelas ?? '-',
          mapel: sub?.name ?? '-',
          jamMasuk: formatTimeWib(att.checkin_at),
          statusRaw: att.status,
          statusLabel: att.status.toUpperCase(),
        };
      });
  }, [
    data.learningSessions,
    data.studentAttendances,
    scope,
    teacherProfile,
    periodRange,
    filter.kelas,
    filter.subjectId,
    filter.studentId,
    scheduleMap,
    subjectMap,
    profileMap,
  ]);

  const studentAttSummary = useMemo(
    () => computeAttendanceSummary(studentAttendanceRows.map((r) => r.statusRaw)),
    [studentAttendanceRows]
  );

  // --- 3. REKAP NILAI TUGAS ---
  const taskGradeRows = useMemo(() => {
    const sessionMap = new Map(data.learningSessions.map((s) => [s.id, s]));
    return data.taskSubmissions
      .filter((subm) => {
        const ses = sessionMap.get(subm.session_id);
        if (!ses) return false;
        if (scope === 'guru' && teacherProfile && ses.teacher_id !== teacherProfile.id) {
          return false;
        }
        if (!isDateInRange(ses.session_date, periodRange.startDate, periodRange.endDate)) {
          return false;
        }
        const sch = scheduleMap.get(ses.schedule_id);
        if (filter.kelas !== 'ALL' && sch?.kelas !== filter.kelas) return false;
        if (filter.subjectId !== 'ALL' && sch?.subject_id !== filter.subjectId) return false;
        if (filter.studentId !== 'ALL' && subm.student_id !== filter.studentId) return false;
        return true;
      })
      .map((subm, idx) => {
        const ses = sessionMap.get(subm.session_id);
        const sch = ses ? scheduleMap.get(ses.schedule_id) : undefined;
        const sub = sch ? subjectMap.get(sch.subject_id) : undefined;
        const student = profileMap.get(subm.student_id);
        return {
          no: idx + 1,
          tanggal: ses ? formatDateId(ses.session_date) : '-',
          nisn: student?.nip_nisn ?? '-',
          namaSiswa: student?.full_name ?? '-',
          kelas: student?.kelas ?? '-',
          mapel: sub?.name ?? '-',
          topik: ses?.topic ?? '-',
          nilaiNum: subm.score ?? null,
          nilai: subm.score !== null && subm.score !== undefined ? subm.score : 'Belum Dinilai',
          catatan: subm.feedback || '-',
        };
      });
  }, [
    data.learningSessions,
    data.taskSubmissions,
    scope,
    teacherProfile,
    periodRange,
    filter.kelas,
    filter.subjectId,
    filter.studentId,
    scheduleMap,
    subjectMap,
    profileMap,
  ]);

  const averageGrade = useMemo(() => {
    const graded = taskGradeRows
      .map((r) => r.nilaiNum)
      .filter((n): n is number => typeof n === 'number');
    if (graded.length === 0) return 0;
    return Math.round((graded.reduce((acc, v) => acc + v, 0) / graded.length) * 10) / 10;
  }, [taskGradeRows]);

  // --- 4. REKAP JURNAL PKL ---
  const pklJournalRows = useMemo(() => {
    return data.pklJournals
      .filter((jrn) => {
        if (!isDateInRange(jrn.journal_date, periodRange.startDate, periodRange.endDate)) {
          return false;
        }
        const student = profileMap.get(jrn.student_id);
        if (scope === 'guru' && teacherProfile && student?.pembimbing_id !== teacherProfile.id) {
          return false;
        }
        if (filter.kelas !== 'ALL' && student?.kelas !== filter.kelas) return false;
        if (filter.studentId !== 'ALL' && jrn.student_id !== filter.studentId) return false;
        return true;
      })
      .sort((a, b) => a.journal_date.localeCompare(b.journal_date))
      .map((jrn, idx) => {
        const student = profileMap.get(jrn.student_id);
        const statusText =
          jrn.status === 'approved'
            ? 'Disetujui'
            : jrn.status === 'revision'
            ? 'Perlu Revisi'
            : 'Menunggu';
        return {
          no: idx + 1,
          raw: jrn,
          tanggal: formatDateId(jrn.journal_date),
          hariTanggal: formatDayDateId(jrn.journal_date),
          namaSiswa: student?.full_name ?? '-',
          kelas: student?.kelas ?? '-',
          dudi: jrn.dudi_name,
          jamKerja: `${jrn.work_start}–${jrn.work_end} WIB`,
          kegiatan: jrn.activity,
          status: statusText,
          parafCatatan: formatMentorParafAndNote(jrn.status, jrn.mentor_note),
          catatan: jrn.mentor_note || '-',
        };
      });
  }, [
    data.pklJournals,
    scope,
    teacherProfile,
    periodRange,
    filter.kelas,
    filter.studentId,
    profileMap,
  ]);

  const signerInfo = useMemo(() => {
    if (scope === 'guru' && teacherProfile) {
      return {
        roleLabel: 'Guru Mata Pelajaran / Pembimbing PKL',
        name: teacherProfile.full_name,
        nip: teacherProfile.nip_nisn,
      };
    }
    const admin = data.profiles.find((p) => p.role === 'admin');
    return {
      roleLabel: 'Waka Kurikulum / Ketua Pokja PKL',
      name: admin?.full_name ?? 'Ketua Pokja PKL',
      nip: admin?.nip_nisn ?? '-',
    };
  }, [scope, teacherProfile, data.profiles]);

  const handleExportPdf = async () => {
    setExporting('pdf');
    try {
      if (activeReport === 'teacher_attendance') {
        await generateOfficialPdfReport({
          settings: data.schoolSettings,
          title: 'Rekapitulasi Absensi Mengajar Guru KBM Daring PKL',
          subtitle: periodRange.label,
          metadataLines: [
            `Filter Kelas: ${filter.kelas === 'ALL' ? 'Semua Kelas' : filter.kelas}  |  Total Sesi Tercatat: ${teacherAttendanceRows.length} sesi`,
          ],
          columns: ['No', 'Tanggal', 'Hari / Jam', 'Nama Guru', 'Mata Pelajaran', 'Kelas', 'Check-In', 'Siswa Hadir'],
          rows: teacherAttendanceRows.map((r) => [
            r.no,
            r.tanggal,
            `${r.hari}, ${r.jam}`,
            r.guru,
            r.mapel,
            r.kelas,
            r.checkin,
            r.siswaHadir,
          ]),
          summaryText: `Total Sesi Mengajar Daring Terlaksana: ${teacherAttendanceRows.length} sesi pada ${periodRange.label}.`,
          rightSigner: signerInfo,
          fileName: `Rekap_Absensi_Guru_${periodRange.startDate}.pdf`,
          orientation: 'landscape',
        });
      } else if (activeReport === 'student_attendance') {
        await generateOfficialPdfReport({
          settings: data.schoolSettings,
          title: 'Rekapitulasi Absensi Siswa KBM Daring PKL',
          subtitle: periodRange.label,
          metadataLines: [
            `Kelas: ${filter.kelas === 'ALL' ? 'Semua Kelas' : filter.kelas}  |  Tingkat Kehadiran: ${studentAttSummary.presentRatePercent}%`,
          ],
          columns: ['No', 'Tanggal', 'NISN', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Waktu Masuk', 'Status'],
          rows: studentAttendanceRows.map((r) => [
            r.no,
            r.tanggal,
            r.nisn,
            r.namaSiswa,
            r.kelas,
            r.mapel,
            r.jamMasuk,
            r.statusLabel,
          ]),
          summaryText: `Ringkasan Kehadiran: Hadir ${studentAttSummary.hadir} | Terlambat ${studentAttSummary.terlambat} | Izin ${studentAttSummary.izin} | Sakit ${studentAttSummary.sakit} | Alpha ${studentAttSummary.alpha} | Persentase Kehadiran: ${studentAttSummary.presentRatePercent}%`,
          rightSigner: signerInfo,
          fileName: `Rekap_Absensi_Siswa_${periodRange.startDate}.pdf`,
          orientation: 'landscape',
        });
      } else if (activeReport === 'task_grades') {
        await generateOfficialPdfReport({
          settings: data.schoolSettings,
          title: 'Rekapitulasi Nilai Tugas KBM Daring PKL',
          subtitle: periodRange.label,
          metadataLines: [
            `Kelas: ${filter.kelas === 'ALL' ? 'Semua Kelas' : filter.kelas}  |  Rata-Rata Nilai Terkoreksi: ${averageGrade}`,
          ],
          columns: ['No', 'Tanggal', 'NISN', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Topik', 'Nilai'],
          rows: taskGradeRows.map((r) => [
            r.no,
            r.tanggal,
            r.nisn,
            r.namaSiswa,
            r.kelas,
            r.mapel,
            r.topik,
            r.nilai,
          ]),
          summaryText: `Total Pengumpulan Tugas: ${taskGradeRows.length} berkas | Rata-rata Nilai: ${averageGrade}`,
          rightSigner: signerInfo,
          fileName: `Rekap_Nilai_Tugas_KBM_${periodRange.startDate}.pdf`,
          orientation: 'landscape',
        });
      } else {
        const approvedCount = pklJournalRows.filter((r) => r.status === 'Disetujui').length;
        const selectedStudent =
          filter.studentId !== 'ALL' ? profileMap.get(filter.studentId) : null;
        await generateOfficialPdfReport({
          settings: data.schoolSettings,
          title: 'Rekapitulasi & Buku Jurnal Kegiatan PKL (3 Bulan)',
          subtitle: periodRange.label,
          metadataLines: selectedStudent
            ? [
                `Nama Siswa: ${selectedStudent.full_name}  |  NISN: ${selectedStudent.nip_nisn}  |  Kelas: ${selectedStudent.kelas ?? '-'}`,
                `Tempat PKL (DUDI): ${selectedStudent.dudi_name ?? '-'}  |  Total Jurnal: ${pklJournalRows.length} (Disetujui: ${approvedCount})`,
              ]
            : [
                `Kelas: ${filter.kelas === 'ALL' ? 'Semua Kelas' : filter.kelas}  |  Total Jurnal: ${pklJournalRows.length} (Disetujui: ${approvedCount})`,
              ],
          columns: [...PKL_JOURNAL_PDF_COLUMNS],
          rows: buildPklJournalPdfRows(
            pklJournalRows.map((r) => ({
              journal_date: r.raw.journal_date,
              work_start: r.raw.work_start,
              work_end: r.raw.work_end,
              dudi_name: r.dudi,
              activity: r.kegiatan,
              status: r.raw.status,
              mentor_note: r.raw.mentor_note,
              studentName: r.namaSiswa,
              studentKelas: r.kelas,
            })),
            { includeStudentHeader: !selectedStudent }
          ),
          columnStyles: {
            0: { cellWidth: 10, halign: 'center' },
            1: { cellWidth: 38 },
            2: { cellWidth: 26 },
            3: { cellWidth: 112 },
            4: { cellWidth: 26, halign: 'center' },
            5: { cellWidth: 57 },
          },
          summaryText: `Ringkasan Jurnal PKL: ${pklJournalRows.length} entri tercatat (${approvedCount} Disetujui, ${
            pklJournalRows.length - approvedCount
          } Menunggu/Revisi).`,
          rightSigner: signerInfo,
          fileName: `Buku_Jurnal_PKL_3Bulan_${periodRange.startDate}.pdf`,
          orientation: 'landscape',
        });
      }
      notify('Laporan PDF resmi dengan Kop Surat berhasil diunduh.');
    } catch {
      notify('Terjadi kendala saat membuat file PDF.', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleExportExcel = () => {
    setExporting('excel');
    try {
      if (activeReport === 'teacher_attendance') {
        exportOfficialExcelReport({
          settings: data.schoolSettings,
          sheetName: 'Absensi Guru',
          title: 'Rekap Absensi Mengajar Guru KBM Daring PKL',
          periodLabel: periodRange.label,
          headers: ['No', 'Tanggal', 'Hari', 'Jam Jadwal', 'Nama Guru', 'Mata Pelajaran', 'Kelas', 'Check-In WIB', 'Topik', 'Siswa Hadir', 'Status'],
          rows: teacherAttendanceRows.map((r) => [
            r.no,
            r.tanggal,
            r.hari,
            r.jam,
            r.guru,
            r.mapel,
            r.kelas,
            r.checkin,
            r.topik,
            r.siswaHadir,
            r.status,
          ]),
          summaryRows: [
            ['TOTAL SESI TERLAKSANA', teacherAttendanceRows.length, '', '', '', '', '', '', '', '', '100%'],
          ],
          fileName: `Rekap_Absensi_Guru_${periodRange.startDate}.xlsx`,
        });
      } else if (activeReport === 'student_attendance') {
        exportOfficialExcelReport({
          settings: data.schoolSettings,
          sheetName: 'Absensi Siswa',
          title: 'Rekap Absensi Siswa KBM Daring PKL',
          periodLabel: periodRange.label,
          headers: ['No', 'Tanggal', 'NISN', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Waktu Masuk WIB', 'Status'],
          rows: studentAttendanceRows.map((r) => [
            r.no,
            r.tanggal,
            r.nisn,
            r.namaSiswa,
            r.kelas,
            r.mapel,
            r.jamMasuk,
            r.statusLabel,
          ]),
          summaryRows: [
            ['RINGKASAN KEHADIRAN', `Hadir: ${studentAttSummary.hadir}`, `Terlambat: ${studentAttSummary.terlambat}`, `Izin: ${studentAttSummary.izin}`, `Sakit: ${studentAttSummary.sakit}`, `Alpha: ${studentAttSummary.alpha}`, 'Persentase Hadir', `${studentAttSummary.presentRatePercent}%`],
          ],
          fileName: `Rekap_Absensi_Siswa_${periodRange.startDate}.xlsx`,
        });
      } else if (activeReport === 'task_grades') {
        exportOfficialExcelReport({
          settings: data.schoolSettings,
          sheetName: 'Nilai Tugas',
          title: 'Rekap Nilai Tugas KBM Daring PKL',
          periodLabel: periodRange.label,
          headers: ['No', 'Tanggal', 'NISN', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Topik', 'Nilai', 'Catatan Guru'],
          rows: taskGradeRows.map((r) => [
            r.no,
            r.tanggal,
            r.nisn,
            r.namaSiswa,
            r.kelas,
            r.mapel,
            r.topik,
            r.nilai,
            r.catatan,
          ]),
          summaryRows: [
            ['TOTAL PENGUMPULAN', taskGradeRows.length, '', '', '', '', 'RATA-RATA NILAI', averageGrade, ''],
          ],
          fileName: `Rekap_Nilai_Tugas_${periodRange.startDate}.xlsx`,
        });
      } else {
        const approvedCount = pklJournalRows.filter((r) => r.status === 'Disetujui').length;
        const approvalRate =
          pklJournalRows.length === 0
            ? 0
            : Math.round((approvedCount / pklJournalRows.length) * 100);
        exportOfficialExcelReport({
          settings: data.schoolSettings,
          sheetName: 'Jurnal PKL 3 Bulan',
          title: 'Rekapitulasi & Buku Jurnal Harian PKL (Periode 3 Bulan)',
          periodLabel: periodRange.label,
          headers: [
            'No',
            'Hari/Tanggal',
            'Nama Siswa',
            'Kelas',
            'Tempat PKL (DUDI)',
            'Jam Kerja',
            'Uraian Kegiatan di DUDI',
            'Status Validasi',
            'Paraf/Catatan Pembimbing',
          ],
          rows: pklJournalRows.map((r) => [
            r.no,
            r.hariTanggal,
            r.namaSiswa,
            r.kelas,
            r.dudi,
            r.jamKerja,
            r.kegiatan,
            r.status,
            r.parafCatatan.replace(/\n/g, ' - '),
          ]),
          summaryRows: [
            ['TOTAL JURNAL', pklJournalRows.length, 'DISETUJUI', approvedCount, 'PERSENTASE VALIDASI', `${approvalRate}%`, '', '', ''],
          ],
          fileName: `Rekap_Jurnal_PKL_3Bulan_${periodRange.startDate}.xlsx`,
        });
      }
      notify('File Excel (.xlsx) siap olah berhasil diunduh.');
    } catch {
      notify('Terjadi kendala saat membuat file Excel.', 'error');
    } finally {
      setExporting(null);
    }
  };

  const tabs: { id: ReportTab; label: string }[] = [
    { id: 'teacher_attendance', label: 'Absensi Guru' },
    { id: 'student_attendance', label: 'Absensi Siswa' },
    { id: 'task_grades', label: 'Nilai Tugas KBM' },
    { id: 'pkl_journals', label: 'Jurnal PKL (3 Bulan)' },
  ];

  return (
    <div className="space-y-6">
      {/* Segmented Report Selector + Export CTAs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-white border border-violet-200/80 rounded-xl w-fit"
          role="tablist"
          aria-label="Jenis laporan rekapitulasi"
        >
          {tabs.map((tab) => {
            const active = activeReport === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveReport(tab.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:text-[#0F172A] hover:bg-[#F6F4FB]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSupabaseConfigured && (
            <button
              type="button"
              onClick={() => void refreshDataFromSupabase(true)}
              disabled={syncingSupabase}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-violet-200 bg-white text-[#0F172A] text-xs font-semibold hover:bg-[#F6F4FB] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#1E3A8A] ${syncingSupabase ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {syncingSupabase ? 'Menarik Data...' : 'Tarik Data Supabase'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting !== null}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-semibold hover:bg-[#B45309] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            {exporting === 'pdf' ? 'Menyiapkan PDF...' : 'Export PDF (Kop Surat)'}
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting !== null}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
            {exporting === 'excel' ? 'Menyiapkan Excel...' : 'Export Excel (.xlsx)'}
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-violet-200/80 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="report-period" className="block text-xs font-medium text-slate-600">
              Periode PKL
            </label>
            <select
              id="report-period"
              value={filter.period}
              onChange={(e) =>
                setFilter((prev) => ({ ...prev, period: e.target.value as PeriodPreset }))
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F6F4FB]/50 text-sm text-[#0F172A]"
            >
              <option value="all">Semua Periode (3 Bulan)</option>
              <option value="month_1">Bulan ke-1</option>
              <option value="month_2">Bulan ke-2</option>
              <option value="month_3">Bulan ke-3</option>
              <option value="custom">Rentang Tanggal Kustom</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-kelas" className="block text-xs font-medium text-slate-600">
              Kelas
            </label>
            <select
              id="report-kelas"
              value={filter.kelas}
              onChange={(e) => setFilter((prev) => ({ ...prev, kelas: e.target.value }))}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F6F4FB]/50 text-sm text-[#0F172A]"
            >
              <option value="ALL">Semua Kelas</option>
              {AVAILABLE_CLASSES.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          {activeReport !== 'pkl_journals' && (
            <div className="space-y-1.5">
              <label htmlFor="report-mapel" className="block text-xs font-medium text-slate-600">
                Mata Pelajaran
              </label>
              <select
                id="report-mapel"
                value={filter.subjectId}
                onChange={(e) =>
                  setFilter((prev) => ({ ...prev, subjectId: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F6F4FB]/50 text-sm text-[#0F172A]"
              >
                <option value="ALL">Semua Mapel</option>
                {scopedSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} ({sub.kelas})
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeReport !== 'teacher_attendance' && (
            <div className="space-y-1.5">
              <label htmlFor="report-student" className="block text-xs font-medium text-slate-600">
                Siswa
              </label>
              <select
                id="report-student"
                value={filter.studentId}
                onChange={(e) =>
                  setFilter((prev) => ({ ...prev, studentId: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F6F4FB]/50 text-sm text-[#0F172A]"
              >
                <option value="ALL">Semua Siswa</option>
                {scopedStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name} ({st.kelas})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {filter.period === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-violet-100">
            <div className="space-y-1.5">
              <label htmlFor="report-start" className="block text-xs font-medium text-slate-600">
                Dari Tanggal
              </label>
              <input
                id="report-start"
                type="date"
                value={filter.startDate}
                onChange={(e) =>
                  setFilter((prev) => ({ ...prev, startDate: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="report-end" className="block text-xs font-medium text-slate-600">
                Sampai Tanggal
              </label>
              <input
                id="report-end"
                type="date"
                value={filter.endDate}
                onChange={(e) =>
                  setFilter((prev) => ({ ...prev, endDate: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        )}

        {/* Active filter summary line (clean unboxed metadata) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-violet-100 text-xs text-slate-600">
          <span>{periodRange.label}</span>
          {activeReport === 'student_attendance' && (
            <span className="font-mono tabular-nums text-[#0F172A] font-medium">
              Hadir {studentAttSummary.hadir} · Terlambat {studentAttSummary.terlambat} · Izin{' '}
              {studentAttSummary.izin} · Sakit {studentAttSummary.sakit} · Alpha{' '}
              {studentAttSummary.alpha} · Kehadiran {studentAttSummary.presentRatePercent}%
            </span>
          )}
          {activeReport === 'task_grades' && (
            <span className="font-mono tabular-nums text-[#0F172A] font-medium">
              {taskGradeRows.length} pengumpulan · Rata-rata {averageGrade}
            </span>
          )}
          {activeReport === 'teacher_attendance' && (
            <span className="font-mono tabular-nums text-[#0F172A] font-medium">
              {teacherAttendanceRows.length} sesi mengajar tercatat
            </span>
          )}
          {activeReport === 'pkl_journals' && (
            <span className="font-mono tabular-nums text-[#0F172A] font-medium">
              {pklJournalRows.length} entri jurnal PKL
            </span>
          )}
        </div>
      </div>

      {/* Preview Data Table */}
      <div className="bg-white rounded-2xl border border-violet-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          {activeReport === 'teacher_attendance' && (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-violet-100 bg-[#F6F4FB]/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-12">No</th>
                  <th className="py-3 px-4">Tanggal & Jam</th>
                  <th className="py-3 px-4">Guru</th>
                  <th className="py-3 px-4">Mapel & Kelas</th>
                  <th className="py-3 px-4">Check-In WIB</th>
                  <th className="py-3 px-4">Topik</th>
                  <th className="py-3 px-4 text-right">Siswa Hadir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100/70 text-sm">
                {teacherAttendanceRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 text-sm">
                      Belum ada sesi mengajar pada rentang filter ini.
                    </td>
                  </tr>
                ) : (
                  teacherAttendanceRows.map((row) => (
                    <tr key={`${row.no}-${row.checkin}`} className="hover:bg-[#F6F4FB]/50">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500">
                        {row.no}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-[#0F172A]">{row.tanggal}</div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          {row.hari} · {row.jam}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#0F172A]">{row.guru}</td>
                      <td className="py-3 px-4">
                        <div className="text-[#0F172A]">{row.mapel}</div>
                        <div className="text-xs text-slate-500">{row.kelas}</div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-emerald-700 font-medium whitespace-nowrap">
                        {row.checkin}
                      </td>
                      <td className="py-3 px-4 text-slate-700 max-w-xs truncate">{row.topik}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#1E3A8A]">
                        {row.siswaHadir}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeReport === 'student_attendance' && (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-violet-100 bg-[#F6F4FB]/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-12">No</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Siswa & NISN</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-4">Masuk WIB</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100/70 text-sm">
                {studentAttendanceRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 text-sm">
                      Tidak ada catatan absensi siswa pada filter ini.
                    </td>
                  </tr>
                ) : (
                  studentAttendanceRows.map((row) => (
                    <tr key={`${row.no}-${row.nisn}-${row.tanggal}`} className="hover:bg-[#F6F4FB]/50">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500">
                        {row.no}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700">{row.tanggal}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#0F172A]">{row.namaSiswa}</div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          NISN {row.nisn}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700">{row.kelas}</td>
                      <td className="py-3 px-4 text-slate-700">{row.mapel}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {row.jamMasuk}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-xs whitespace-nowrap">
                        <span
                          className={
                            row.statusRaw === 'hadir'
                              ? 'text-emerald-700'
                              : row.statusRaw === 'terlambat'
                              ? 'text-amber-700'
                              : row.statusRaw === 'alpha'
                              ? 'text-rose-700'
                              : 'text-slate-600'
                          }
                        >
                          {row.statusLabel}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeReport === 'task_grades' && (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-violet-100 bg-[#F6F4FB]/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-12">No</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Siswa</th>
                  <th className="py-3 px-4">Mapel & Topik</th>
                  <th className="py-3 px-4">Catatan</th>
                  <th className="py-3 px-4 text-right">Nilai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100/70 text-sm">
                {taskGradeRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                      Belum ada pengumpulan tugas pada filter ini.
                    </td>
                  </tr>
                ) : (
                  taskGradeRows.map((row) => (
                    <tr key={`${row.no}-${row.nisn}-${row.topik}`} className="hover:bg-[#F6F4FB]/50">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500">
                        {row.no}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700">{row.tanggal}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#0F172A]">{row.namaSiswa}</div>
                        <div className="text-xs text-slate-500">
                          {row.kelas} · {row.nisn}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[#0F172A] font-medium">{row.mapel}</div>
                        <div className="text-xs text-slate-500 truncate max-w-xs">{row.topik}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {row.catatan}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#1E3A8A]">
                        {row.nilai}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeReport === 'pkl_journals' && (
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
                {pklJournalRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                      Tidak ada jurnal PKL pada rentang filter ini.
                    </td>
                  </tr>
                ) : (
                  pklJournalRows.map((row) => (
                    <tr
                      key={`${row.no}-${row.tanggal}-${row.namaSiswa}`}
                      className="hover:bg-[#F6F4FB]/50 align-top"
                    >
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500">
                        {row.no}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-medium text-[#0F172A]">
                        {row.hariTanggal}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-xs text-slate-600">
                        {row.jamKerja}
                      </td>
                      <td className="py-3 px-4 text-slate-700 max-w-md space-y-0.5">
                        <div className="text-xs font-semibold text-[#1E3A8A]">
                          {row.namaSiswa} ({row.kelas}) · {row.dudi}
                        </div>
                        <p className="line-clamp-2">{row.kegiatan}</p>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        <span
                          className={
                            row.status === 'Disetujui'
                              ? 'text-emerald-700'
                              : row.status === 'Perlu Revisi'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-pre-line max-w-xs">
                        {row.parafCatatan}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

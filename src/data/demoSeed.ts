import type { LmsStoreData } from '../types/lms';
import { addDaysToDateStr, getWibNow, minutesToHhmm } from '../utils/wibTime';

export const DEFAULT_SCHOOL_LOGO =
  '/src/assets/images/school_emblem_maarif_1797089433646.jpg';
export const SAMPLE_PKL_PHOTO_TKJ =
  '/src/assets/images/pkl_photo_tkj_lab_1797089433294.jpg';
export const SAMPLE_PKL_PHOTO_MP =
  '/src/assets/images/pkl_photo_mp_office_1797089436559.jpg';

export const AVAILABLE_CLASSES = ['XI TKJ 1', 'XI TKJ 2', 'XI MP 1', 'XI MP 2'];

/**
 * Clean empty store state for production / GitHub deployment builds.
 * Contains only default official school letterhead settings and waits purely
 * for live Supabase GET responses without injecting dummy demo accounts.
 */
export function buildEmptyLmsData(referenceDate: Date = new Date()): LmsStoreData {
  const wib = getWibNow(referenceDate);
  const pklStart = wib.dateStr;
  const pklEnd = addDaysToDateStr(pklStart, 89);

  return {
    schoolSettings: {
      id: '00000000-0000-4000-8000-000000000001',
      school_name: "SMKS Ma'arif 1 Sendang Agung",
      foundation_name: "YAYASAN / LEMBAGA PENDIDIKAN MA'ARIF NU",
      address:
        'Jl. Pendidikan No. 12, Sendang Agung, Kec. Sendang Agung, Kab. Lampung Tengah, Lampung 34174',
      headmaster_name: 'Drs. H. Ahmad Fauzi, M.Pd.',
      headmaster_nip: '19680514 199403 1 006',
      pkl_start_date: pklStart,
      pkl_end_date: pklEnd,
      logo_url: DEFAULT_SCHOOL_LOGO,
      late_tolerance_minutes: 15,
    },
    profiles: [],
    dudiPartners: [],
    subjects: [],
    schedules: [],
    learningSessions: [],
    studentAttendances: [],
    taskSubmissions: [],
    pklJournals: [],
  };
}

/**
 * Generates deterministic yet live-anchored demo data for SMK Ma'arif 1 Sendang Agung.
 * Automatically aligns a current-day WIB schedule window around the current WIB hour
 * so Smart Classroom Access ("Kelas Sedang Berlangsung") and Guru "Buka Sesi KBM"
 * can be demonstrated immediately at any hour of the day.
 */
export function buildInitialDemoData(referenceDate: Date = new Date()): LmsStoreData {
  const wib = getWibNow(referenceDate);
  const todayStr = wib.dateStr;
  // Map Sunday (7) onto Saturday (6) for school schedule demonstration while keeping live clock authentic
  const activeDayOfWeek = (wib.dayOfWeek === 7 ? 6 : wib.dayOfWeek) as 1 | 2 | 3 | 4 | 5 | 6;

  // PKL 3-Month Period anchored so today sits inside Bulan ke-2 (~Day 48 of 90)
  const pklStart = addDaysToDateStr(todayStr, -47);
  const pklEnd = addDaysToDateStr(pklStart, 89);

  // Live window around current WIB time so Siswa sees an active session RIGHT NOW
  const liveStartMin = Math.max(0, wib.minutesOfDay - 10);
  const liveEndMin = Math.min(23 * 60 + 50, wib.minutesOfDay + 80);
  const liveStart = minutesToHhmm(liveStartMin);
  const liveEnd = minutesToHhmm(liveEndMin);

  // Upcoming window shortly after live window for Guru "Buka Sesi KBM" & Siswa "Jadwal Berikutnya"
  const nextStartMin = Math.min(23 * 60 + 10, liveEndMin + 15);
  const nextEndMin = Math.min(23 * 60 + 55, nextStartMin + 90);
  const nextStart = minutesToHhmm(nextStartMin);
  const nextEnd = minutesToHhmm(nextEndMin);

  const yesterdayStr = addDaysToDateStr(todayStr, -1);
  const twoDaysAgoStr = addDaysToDateStr(todayStr, -2);
  const fiveDaysAgoStr = addDaysToDateStr(todayStr, -5);
  const month1Date1 = addDaysToDateStr(pklStart, 4);
  const month1Date2 = addDaysToDateStr(pklStart, 14);
  const month1Date3 = addDaysToDateStr(pklStart, 24);
  const month2Date1 = addDaysToDateStr(pklStart, 35);
  const month2Date2 = addDaysToDateStr(pklStart, 42);

  return {
    schoolSettings: {
      id: 'settings-1',
      school_name: "SMK Ma'arif 1 Sendang Agung",
      foundation_name: "LEMBAGA PENDIDIKAN MA'ARIF NU KABUPATEN LAMPUNG TENGAH",
      address:
        'Jl. Pendidikan No. 12, Sendang Agung, Kec. Sendang Agung, Kab. Lampung Tengah, Lampung 34174',
      headmaster_name: 'Drs. H. Ahmad Fauzi, M.Pd.',
      headmaster_nip: '19680514 199403 1 006',
      pkl_start_date: pklStart,
      pkl_end_date: pklEnd,
      logo_url: DEFAULT_SCHOOL_LOGO,
      late_tolerance_minutes: 15,
    },
    dudiPartners: [
      {
        id: 'dudi-1',
        name: 'PT Telkom Akses Lampung Tengah',
        address: 'Jl. Proklamator Raya No. 45, Bandar Jaya',
        jurusan: 'TKJ',
        mentor_field_name: 'Bpk. Hendra Kusuma, S.T.',
        phone: '0812-7901-3341',
      },
      {
        id: 'dudi-2',
        name: 'CV Sendang Net Media',
        address: 'Jl. Raya Sendang Agung Km. 2, Lampung Tengah',
        jurusan: 'TKJ',
        mentor_field_name: 'Bpk. Rudi Hartono',
        phone: '0852-6811-2090',
      },
      {
        id: 'dudi-3',
        name: 'Kantor Kecamatan Sendang Agung',
        address: 'Jl. Merdeka No. 1, Sendang Agung',
        jurusan: 'MP',
        mentor_field_name: 'Ibu Sri Wahyuni, S.Sos.',
        phone: '0813-6944-5102',
      },
      {
        id: 'dudi-4',
        name: "BMT Ma'arif Sejahtera Kalirejo",
        address: 'Jl. Raya Kalirejo No. 88, Lampung Tengah',
        jurusan: 'MP',
        mentor_field_name: 'Bpk. M. Sholehuddin, S.E.',
        phone: '0853-7781-0412',
      },
    ],
    profiles: [
      {
        id: 'usr-admin-1',
        email: 'kurikulum@smkmaarif1sa.sch.id',
        full_name: 'H. Muhammad Ridwan, S.Pd.',
        role: 'admin',
        nip_nisn: '19790321 200604 1 009',
        kelas: null,
        jurusan: null,
        dudi_name: null,
        pembimbing_id: null,
      },
      {
        id: 'usr-guru-1',
        email: 'budi.tkj@smkmaarif1sa.sch.id',
        full_name: 'Budi Santoso, S.Kom.',
        role: 'guru',
        nip_nisn: '19860812 201101 1 004',
        kelas: null,
        jurusan: 'TKJ',
        dudi_name: null,
        pembimbing_id: null,
      },
      {
        id: 'usr-guru-2',
        email: 'siti.mp@smkmaarif1sa.sch.id',
        full_name: 'Siti Rahmawati, S.Pd.',
        role: 'guru',
        nip_nisn: '19891105 201402 2 003',
        kelas: null,
        jurusan: 'MP',
        dudi_name: null,
        pembimbing_id: null,
      },
      {
        id: 'usr-guru-3',
        email: 'arif.normatif@smkmaarif1sa.sch.id',
        full_name: 'Arif Hidayatullah, M.Pd.',
        role: 'guru',
        nip_nisn: '19840419 201001 1 007',
        kelas: null,
        jurusan: null,
        dudi_name: null,
        pembimbing_id: null,
      },
      {
        id: 'usr-siswa-1',
        email: 'ahmad.rizki@siswa.smkmaarif1sa.sch.id',
        full_name: 'Ahmad Rizki Pratama',
        role: 'siswa',
        nip_nisn: '0084512901',
        kelas: 'XI TKJ 1',
        jurusan: 'TKJ',
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        pembimbing_id: 'usr-guru-1',
      },
      {
        id: 'usr-siswa-2',
        email: 'dimas.saputra@siswa.smkmaarif1sa.sch.id',
        full_name: 'Dimas Adi Saputra',
        role: 'siswa',
        nip_nisn: '0084512902',
        kelas: 'XI TKJ 1',
        jurusan: 'TKJ',
        dudi_name: 'CV Sendang Net Media',
        pembimbing_id: 'usr-guru-1',
      },
      {
        id: 'usr-siswa-3',
        email: 'fajar.nugroho@siswa.smkmaarif1sa.sch.id',
        full_name: 'Fajar Dwi Nugroho',
        role: 'siswa',
        nip_nisn: '0084512903',
        kelas: 'XI TKJ 1',
        jurusan: 'TKJ',
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        pembimbing_id: 'usr-guru-1',
      },
      {
        id: 'usr-siswa-4',
        email: 'nabila.putri@siswa.smkmaarif1sa.sch.id',
        full_name: 'Nabila Putri Az-Zahra',
        role: 'siswa',
        nip_nisn: '0084513104',
        kelas: 'XI MP 1',
        jurusan: 'MP',
        dudi_name: 'Kantor Kecamatan Sendang Agung',
        pembimbing_id: 'usr-guru-2',
      },
      {
        id: 'usr-siswa-5',
        email: 'ratna.dewi@siswa.smkmaarif1sa.sch.id',
        full_name: 'Ratna Sari Dewi',
        role: 'siswa',
        nip_nisn: '0084513105',
        kelas: 'XI MP 1',
        jurusan: 'MP',
        dudi_name: "BMT Ma'arif Sejahtera Kalirejo",
        pembimbing_id: 'usr-guru-2',
      },
      {
        id: 'usr-siswa-6',
        email: 'bagas.setiawan@siswa.smkmaarif1sa.sch.id',
        full_name: 'Bagas Setiawan',
        role: 'siswa',
        nip_nisn: '0084512910',
        kelas: 'XI TKJ 2',
        jurusan: 'TKJ',
        dudi_name: 'CV Sendang Net Media',
        pembimbing_id: 'usr-guru-1',
      },
    ],
    subjects: [
      {
        id: 'sub-1',
        name: 'Administrasi Infrastruktur Jaringan',
        kelas: 'XI TKJ 1',
        teacher_id: 'usr-guru-1',
      },
      {
        id: 'sub-2',
        name: 'Teknologi Layanan Jaringan',
        kelas: 'XI TKJ 1',
        teacher_id: 'usr-guru-1',
      },
      {
        id: 'sub-3',
        name: 'Kearsipan & Korespondensi Digital',
        kelas: 'XI MP 1',
        teacher_id: 'usr-guru-2',
      },
      {
        id: 'sub-4',
        name: 'Bahasa Indonesia & Laporan PKL',
        kelas: 'XI TKJ 1',
        teacher_id: 'usr-guru-3',
      },
      {
        id: 'sub-5',
        name: 'Administrasi Sistem Jaringan',
        kelas: 'XI TKJ 2',
        teacher_id: 'usr-guru-1',
      },
    ],
    schedules: [
      // Active right now in WIB for XI TKJ 1 (Guru: Budi Santoso) — session already opened
      {
        id: 'sch-live-1',
        subject_id: 'sub-1',
        kelas: 'XI TKJ 1',
        day_of_week: activeDayOfWeek,
        start_time: liveStart,
        end_time: liveEnd,
      },
      // Upcoming slot today for XI TKJ 1 (Guru: Budi Santoso) — ready for Guru to click "Buka Sesi KBM"
      {
        id: 'sch-next-1',
        subject_id: 'sub-2',
        kelas: 'XI TKJ 1',
        day_of_week: activeDayOfWeek,
        start_time: nextStart,
        end_time: nextEnd,
      },
      // Active right now for XI MP 1 (Guru: Siti Rahmawati)
      {
        id: 'sch-live-mp',
        subject_id: 'sub-3',
        kelas: 'XI MP 1',
        day_of_week: activeDayOfWeek,
        start_time: liveStart,
        end_time: liveEnd,
      },
      // Additional weekly schedules
      {
        id: 'sch-week-1',
        subject_id: 'sub-4',
        kelas: 'XI TKJ 1',
        day_of_week: ((activeDayOfWeek % 6) + 1) as 1 | 2 | 3 | 4 | 5 | 6,
        start_time: '08:00',
        end_time: '09:30',
      },
      {
        id: 'sch-week-2',
        subject_id: 'sub-5',
        kelas: 'XI TKJ 2',
        day_of_week: activeDayOfWeek,
        start_time: '13:00',
        end_time: '14:30',
      },
    ],
    learningSessions: [
      // Open session right now for XI TKJ 1 so Siswa Ahmad Rizki can test "Masuk Kelas & Absen" immediately!
      {
        id: 'ses-live-1',
        schedule_id: 'sch-live-1',
        teacher_id: 'usr-guru-1',
        session_date: todayStr,
        topic: 'Konfigurasi VLAN & Routing Statis Mikrotik di Lingkungan DUDI',
        material_text:
          'Pelajari konsep segmentasi jaringan menggunakan VLAN ID 10 (Staff) dan VLAN ID 20 (Tamu) pada router Mikrotik. Pastikan trunk port antar switch terkonfigurasi sesuai standar keamanan jaringan tempat PKL masing-masing.',
        material_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        material_file_name: 'Modul_VLAN_Mikrotik_XI_TKJ.pdf',
        task_instruction:
          'Buat ringkasan topologi jaringan yang digunakan di tempat PKL Anda (atau simulasi Packet Tracer/Winbox) beserta pembagian IP Address dan VLAN, lalu kumpulkan uraian singkat di kolom jawaban.',
        task_deadline: `${todayStr} 21:00`,
        teacher_checkin_at: new Date(referenceDate.getTime() - 9 * 60000).toISOString(),
        status: 'open',
      },
      // Open session right now for XI MP 1
      {
        id: 'ses-live-mp',
        schedule_id: 'sch-live-mp',
        teacher_id: 'usr-guru-2',
        session_date: todayStr,
        topic: 'Digitalisasi Surat Masuk & Indeks Arsip Sistem Tanggal',
        material_text:
          'Simak alur pencatatan buku agenda tunggal dan penamaan berkas PDF arsip instansi agar mudah ditelusuri kembali saat audit administrasi.',
        material_url: 'https://www.youtube.com/watch?v=ScMzIvxBSi4',
        material_file_name: 'Panduan_Kearsipan_Digital_MP.pdf',
        task_instruction:
          'Tuliskan contoh 3 format penamaan file surat masuk berdasarkan prosedur di instansi tempat PKL Anda.',
        task_deadline: `${todayStr} 21:00`,
        teacher_checkin_at: new Date(referenceDate.getTime() - 8 * 60000).toISOString(),
        status: 'open',
      },
      // Previous closed session (yesterday) so history & reports are richly populated
      {
        id: 'ses-hist-1',
        schedule_id: 'sch-week-1',
        teacher_id: 'usr-guru-3',
        session_date: yesterdayStr,
        topic: 'Sistematika Penulisan Laporan Akhir PKL Sesuai PUEBI',
        material_text:
          'Laporan PKL terdiri dari Bab I Pendahuluan, Bab II Profil DUDI, Bab III Pelaksanaan Kegiatan, dan Bab IV Penutup. Gunakan bahasa baku serta lampirkan dokumentasi kegiatan.',
        material_url: 'https://www.youtube.com/watch?v=ysz5S6PUM-U',
        material_file_name: 'Template_Laporan_PKL_SMK_Maarif1.pdf',
        task_instruction:
          'Susun draf kerangka Bab II (Profil Singkat & Struktur Organisasi DUDI tempat PKL Anda).',
        task_deadline: `${yesterdayStr} 21:00`,
        teacher_checkin_at: `${yesterdayStr}T01:02:00.000Z`,
        status: 'closed',
      },
      // Earlier closed session (5 days ago)
      {
        id: 'ses-hist-2',
        schedule_id: 'sch-live-1',
        teacher_id: 'usr-guru-1',
        session_date: fiveDaysAgoStr,
        topic: 'Manajemen Bandwidth Queue Tree & Firewall Filter Rules',
        material_text:
          'Implementasi Simple Queue dan Queue Tree untuk membatasi trafik klien agar layanan operasional kantor DUDI tetap stabil.',
        material_url: '',
        material_file_name: 'Jobsheet_Bandwidth_Management.pdf',
        task_instruction:
          'Jelaskan perbedaan Simple Queue dan Queue Tree serta kapan masing-masing tepat diterapkan.',
        task_deadline: `${fiveDaysAgoStr} 21:00`,
        teacher_checkin_at: `${fiveDaysAgoStr}T01:05:00.000Z`,
        status: 'closed',
      },
    ],
    studentAttendances: [
      // In today's live session, Dimas & Fajar already checked in; Ahmad Rizki has NOT checked in yet so user can test live check-in!
      {
        id: 'att-live-2',
        session_id: 'ses-live-1',
        student_id: 'usr-siswa-2',
        checkin_at: new Date(referenceDate.getTime() - 5 * 60000).toISOString(),
        status: 'hadir',
      },
      {
        id: 'att-live-3',
        session_id: 'ses-live-1',
        student_id: 'usr-siswa-3',
        checkin_at: new Date(referenceDate.getTime() - 2 * 60000).toISOString(),
        status: 'hadir',
      },
      {
        id: 'att-live-mp-1',
        session_id: 'ses-live-mp',
        student_id: 'usr-siswa-4',
        checkin_at: new Date(referenceDate.getTime() - 4 * 60000).toISOString(),
        status: 'hadir',
      },
      // Yesterday's closed session attendances
      {
        id: 'att-hist-1',
        session_id: 'ses-hist-1',
        student_id: 'usr-siswa-1',
        checkin_at: `${yesterdayStr}T01:04:00.000Z`,
        status: 'hadir',
      },
      {
        id: 'att-hist-2',
        session_id: 'ses-hist-1',
        student_id: 'usr-siswa-2',
        checkin_at: `${yesterdayStr}T01:21:00.000Z`,
        status: 'terlambat',
      },
      {
        id: 'att-hist-3',
        session_id: 'ses-hist-1',
        student_id: 'usr-siswa-3',
        checkin_at: `${yesterdayStr}T01:00:00.000Z`,
        status: 'izin',
      },
      // 5 days ago session attendances
      {
        id: 'att-hist-4',
        session_id: 'ses-hist-2',
        student_id: 'usr-siswa-1',
        checkin_at: `${fiveDaysAgoStr}T01:06:00.000Z`,
        status: 'hadir',
      },
      {
        id: 'att-hist-5',
        session_id: 'ses-hist-2',
        student_id: 'usr-siswa-2',
        checkin_at: `${fiveDaysAgoStr}T01:09:00.000Z`,
        status: 'hadir',
      },
      {
        id: 'att-hist-6',
        session_id: 'ses-hist-2',
        student_id: 'usr-siswa-3',
        checkin_at: `${fiveDaysAgoStr}T01:00:00.000Z`,
        status: 'sakit',
      },
    ],
    taskSubmissions: [
      {
        id: 'subm-1',
        session_id: 'ses-live-1',
        student_id: 'usr-siswa-2',
        answer_text:
          'Di CV Sendang Net Media, jaringan klien dipisah menjadi VLAN 10 (192.168.10.0/24) untuk kasir & admin serta VLAN 20 (192.168.20.0/24) untuk hotspot publik menggunakan Mikrotik RB750Gr3.',
        attachment_url: null,
        attachment_name: 'Topologi_SendangNet.pdf',
        score: null,
        feedback: null,
        submitted_at: new Date(referenceDate.getTime() - 3 * 60000).toISOString(),
      },
      {
        id: 'subm-2',
        session_id: 'ses-hist-1',
        student_id: 'usr-siswa-1',
        answer_text:
          'Bab II Profil PT Telkom Akses Lampung Tengah mencakup sejarah unit layanan akses fiber optik, struktur tim provisioning & assurance, serta standar K3 teknisi lapangan.',
        attachment_url: null,
        attachment_name: 'Draf_Bab2_AhmadRizki.docx',
        score: 92,
        feedback: 'Sistematika sangat rapi dan istilah teknis ditulis konsisten.',
        submitted_at: `${yesterdayStr}T06:30:00.000Z`,
      },
      {
        id: 'subm-3',
        session_id: 'ses-hist-2',
        student_id: 'usr-siswa-1',
        answer_text:
          'Simple Queue cocok untuk pembatasan bandwidth cepat berbasis IP target, sedangkan Queue Tree bekerja bersama Mangle firewall untuk prioritas trafik spesifik seperti VoIP atau HTTP.',
        attachment_url: null,
        attachment_name: null,
        score: 88,
        feedback: 'Penjelasan tepat. Tambahkan contoh parameter max-limit pada pertemuan berikut.',
        submitted_at: `${fiveDaysAgoStr}T07:15:00.000Z`,
      },
      {
        id: 'subm-4',
        session_id: 'ses-hist-2',
        student_id: 'usr-siswa-2',
        answer_text:
          'Simple Queue langsung mengatur upload dan download per alamat IP secara berurutan, sementara Queue Tree mendukung hierarki parent-child dengan packet mark.',
        attachment_url: null,
        attachment_name: null,
        score: 85,
        feedback: 'Bagus, sudah memahami konsep packet mark.',
        submitted_at: `${fiveDaysAgoStr}T08:05:00.000Z`,
      },
    ],
    pklJournals: [
      {
        id: 'jrn-1',
        student_id: 'usr-siswa-1',
        journal_date: month1Date1,
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        work_start: '08:00',
        work_end: '16:00',
        activity:
          'Orientasi lingkungan kerja, pengenalan SOP K3 lapangan, serta pemeriksaan inventaris perangkat ONT dan kabel patch cord fiber optik.',
        photo_url: SAMPLE_PKL_PHOTO_TKJ,
        status: 'approved',
        mentor_note: 'Dokumentasi jelas dan uraian sesuai kompetensi TKJ.',
      },
      {
        id: 'jrn-2',
        student_id: 'usr-siswa-1',
        journal_date: month1Date2,
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        work_start: '08:00',
        work_end: '16:15',
        activity:
          'Melakukan terminasi kabel UTP Cat6 standar T568B dan pengujian redaman optik menggunakan Optical Power Meter (OPM) pada ODP sektor Sendang Agung.',
        photo_url: SAMPLE_PKL_PHOTO_TKJ,
        status: 'approved',
        mentor_note: 'Pertahankan kedisiplinan jam kerja dan ketelitian pengukuran.',
      },
      {
        id: 'jrn-3',
        student_id: 'usr-siswa-1',
        journal_date: month1Date3,
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        work_start: '08:05',
        work_end: '16:00',
        activity:
          'Membantu konfigurasi switch manageable di ruang server serta pelabelan ulang patch panel untuk memudahkan troubleshooting.',
        photo_url: SAMPLE_PKL_PHOTO_TKJ,
        status: 'approved',
        mentor_note: 'Sangat baik, pelabelan jaringan merupakan praktik industri penting.',
      },
      {
        id: 'jrn-4',
        student_id: 'usr-siswa-1',
        journal_date: month2Date1,
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        work_start: '08:00',
        work_end: '16:00',
        activity:
          'Troubleshooting gangguan koneksi pelanggan korporat, pengecekan konfigurasi PPPoE dan penggantian konektor RJ45 yang korosi.',
        photo_url: SAMPLE_PKL_PHOTO_TKJ,
        status: 'approved',
        mentor_note: 'Langkah diagnosa runtut.',
      },
      {
        id: 'jrn-5',
        student_id: 'usr-siswa-1',
        journal_date: twoDaysAgoStr,
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        work_start: '08:00',
        work_end: '16:00',
        activity:
          'Monitoring trafik router distribusi menggunakan Winbox dan mencatat log gangguan harian ke sistem tiket DUDI.',
        photo_url: SAMPLE_PKL_PHOTO_TKJ,
        status: 'pending',
        mentor_note: null,
      },
      {
        id: 'jrn-6',
        student_id: 'usr-siswa-2',
        journal_date: yesterdayStr,
        dudi_name: 'CV Sendang Net Media',
        work_start: '08:30',
        work_end: '16:30',
        activity:
          'Pemasangan Access Point dual-band dan pengaturan channel WiFi di area kantor klien agar tidak terjadi interferensi.',
        photo_url: SAMPLE_PKL_PHOTO_TKJ,
        status: 'pending',
        mentor_note: null,
      },
      {
        id: 'jrn-7',
        student_id: 'usr-siswa-3',
        journal_date: month2Date2,
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        work_start: '08:00',
        work_end: '15:30',
        activity: 'Membantu teknisi menarik kabel jaringan di gedung kantor.',
        photo_url: SAMPLE_PKL_PHOTO_TKJ,
        status: 'revision',
        mentor_note:
          'Mohon lengkapi detail alat yang digunakan, panjang kabel, dan hasil uji konektivitas.',
      },
      {
        id: 'jrn-8',
        student_id: 'usr-siswa-4',
        journal_date: month1Date2,
        dudi_name: 'Kantor Kecamatan Sendang Agung',
        work_start: '07:45',
        work_end: '15:30',
        activity:
          'Mengagenda surat masuk/keluar pada buku register administrasi umum serta memindai arsip surat keterangan kependudukan ke folder digital.',
        photo_url: SAMPLE_PKL_PHOTO_MP,
        status: 'approved',
        mentor_note: 'Rapi dan sesuai standar kearsipan instansi pemerintahan.',
      },
      {
        id: 'jrn-9',
        student_id: 'usr-siswa-4',
        journal_date: yesterdayStr,
        dudi_name: 'Kantor Kecamatan Sendang Agung',
        work_start: '07:50',
        work_end: '15:30',
        activity:
          'Membantu penyusunan daftar hadir rapat koordinasi kampung dan penataan map ordner arsip triwulan.',
        photo_url: SAMPLE_PKL_PHOTO_MP,
        status: 'pending',
        mentor_note: null,
      },
      {
        id: 'jrn-10',
        student_id: 'usr-siswa-5',
        journal_date: month2Date1,
        dudi_name: "BMT Ma'arif Sejahtera Kalirejo",
        work_start: '08:00',
        work_end: '16:00',
        activity:
          'Pencatatan berkas permohonan anggota baru dan verifikasi kelengkapan formulir administrasi simpan pinjam syariah.',
        photo_url: SAMPLE_PKL_PHOTO_MP,
        status: 'approved',
        mentor_note: 'Teliti dan komunikatif dalam pelayanan nasabah.',
      },
    ],
  };
}

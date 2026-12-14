import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import type { SchoolSettings } from '../types/lms';
import { formatDayDateId } from './wibTime';
import {
  buildOfficialPdfDocument,
  buildPklJournalPdfRows,
  generatePdfHeader,
  generateSignatureBlock,
  OFFICIAL_FOUNDATION_HEADER,
  OFFICIAL_SCHOOL_HEADER,
  PKL_JOURNAL_PDF_COLUMNS,
} from './exportPdf';
import {
  buildOfficialExcelWorkbook,
  computeAutoColumnWidths,
} from './exportExcel';

const MOCK_SETTINGS: SchoolSettings = {
  id: 'settings-test',
  school_name: "SMK Ma'arif 1 Sendang Agung",
  foundation_name: "LEMBAGA PENDIDIKAN MA'ARIF NU KABUPATEN LAMPUNG TENGAH",
  address:
    'Jl. Pendidikan No. 12, Sendang Agung, Kec. Sendang Agung, Kab. Lampung Tengah, Lampung 34174',
  headmaster_name: 'Drs. H. Ahmad Fauzi, M.Pd.',
  headmaster_nip: '19680514 199403 1 006',
  pkl_start_date: '2026-10-26',
  pkl_end_date: '2027-01-23',
  logo_url: '',
  late_tolerance_minutes: 15,
};

test('formatDayDateId formats YYYY-MM-DD with accurate WIB day name', () => {
  assert.equal(formatDayDateId('2026-12-12'), 'Sabtu, 12 Desember 2026');
  assert.equal(formatDayDateId('2026-10-26'), 'Senin, 26 Oktober 2026');
});

test('generatePdfHeader renders official Kop Surat with double separator lines and returns table startY', () => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const textCalls: string[] = [];
  const lineCalls: number[][] = [];
  const origText = doc.text.bind(doc);
  const origLine = doc.line.bind(doc);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (doc as any).text = (txt: string | string[], x: number, y: number, options?: any) => {
    textCalls.push(Array.isArray(txt) ? txt.join(' ') : String(txt));
    return origText(txt, x, y, options);
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (doc as any).line = (x1: number, y1: number, x2: number, y2: number) => {
    lineCalls.push([x1, y1, x2, y2]);
    return origLine(x1, y1, x2, y2);
  };

  const nextY = generatePdfHeader(
    doc,
    'Rekapitulasi Absensi Mengajar Guru',
    'Semua Periode (3 Bulan)',
    { settings: MOCK_SETTINGS }
  );

  assert.ok(nextY >= 45, `Expected cursorY >= 45, got ${nextY}`);
  assert.ok(
    textCalls.includes(OFFICIAL_FOUNDATION_HEADER),
    'Expected official foundation header text'
  );
  assert.ok(
    textCalls.includes(OFFICIAL_SCHOOL_HEADER),
    'Expected SMKS MA\'ARIF 1 SENDANG AGUNG header text'
  );
  assert.equal(lineCalls.length, 2, 'Expected double separator lines (2 horizontal lines)');
  assert.ok(lineCalls[1][1] > lineCalls[0][1], 'Second separator line must sit below first');
});

test('generateSignatureBlock renders on the last page and creates new page when overflowing', () => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.addPage();
  assert.equal(doc.getNumberOfPages(), 2);

  // Near bottom of page 2 (A4 portrait height = 297mm) -> should cleanly push to page 3
  const endY = generateSignatureBlock(doc, 'Guru Pembimbing PKL', 'Budi Santoso, S.Kom.', {
    startY: 270,
    headmasterName: MOCK_SETTINGS.headmaster_name,
    headmasterNip: MOCK_SETTINGS.headmaster_nip,
    nip: '19850101 201001 1 002',
  });

  assert.equal(doc.getNumberOfPages(), 3, 'Expected overflow signature block to move to new last page');
  assert.ok(endY > 40 && endY < 100);
});

test('buildPklJournalPdfRows builds exact 6 columns with Hari/Tanggal and Paraf/Catatan Pembimbing', () => {
  assert.deepEqual([...PKL_JOURNAL_PDF_COLUMNS], [
    'No',
    'Hari/Tanggal',
    'Jam Kerja',
    'Uraian Kegiatan di DUDI',
    'Status Validasi',
    'Paraf/Catatan Pembimbing',
  ]);

  const rows = buildPklJournalPdfRows(
    [
      {
        journal_date: '2026-12-12',
        work_start: '08:00',
        work_end: '16:00',
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        activity: 'Terminasi kabel fiber optik ODP dan pengujian redaman OPM.',
        status: 'approved',
        mentor_note: 'Dokumentasi rapi dan sesuai SOP K3.',
      },
      {
        journal_date: '2026-12-11',
        work_start: '08:00',
        work_end: '15:30',
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        activity: 'Konfigurasi VLAN switch akses.',
        status: 'pending',
        mentor_note: null,
      },
    ],
    { includeStudentHeader: false }
  );

  assert.equal(rows.length, 2);
  assert.equal(rows[0].length, 6);
  assert.equal(rows[0][0], 1);
  assert.equal(rows[0][1], 'Sabtu, 12 Desember 2026');
  assert.equal(rows[0][2], '08:00–16:00 WIB');
  assert.ok(String(rows[0][3]).includes('Terminasi kabel fiber optik'));
  assert.equal(rows[0][4], 'Disetujui');
  assert.ok(String(rows[0][5]).includes('[Paraf: Disetujui]'));
  assert.ok(String(rows[0][5]).includes('Dokumentasi rapi'));
  assert.equal(rows[1][4], 'Menunggu');
  assert.equal(rows[1][5], '(Menunggu Paraf)');
});

test('buildOfficialPdfDocument builds valid multi-section PDF with Kop Surat and signature block', async () => {
  const doc = await buildOfficialPdfDocument({
    settings: MOCK_SETTINGS,
    title: 'Buku Jurnal Kegiatan Harian Praktik Kerja Lapangan (PKL)',
    subtitle: 'Semua Periode (3 Bulan)',
    metadataLines: ['Nama Siswa: Ahmad Rizki Pratama | Kelas: XI TKJ 1'],
    columns: [...PKL_JOURNAL_PDF_COLUMNS],
    rows: buildPklJournalPdfRows([
      {
        journal_date: '2026-12-12',
        work_start: '08:00',
        work_end: '16:00',
        dudi_name: 'PT Telkom Akses Lampung Tengah',
        activity: 'Instalasi & pengujian perangkat jaringan pelanggan.',
        status: 'approved',
        mentor_note: 'Sangat baik.',
      },
    ]),
    summaryText: 'Total Entri Jurnal: 1 hari kegiatan.',
    rightSigner: {
      roleLabel: 'Guru Pembimbing PKL',
      name: 'Budi Santoso, S.Kom.',
      nip: '19850101 201001 1 002',
    },
    fileName: 'test_jurnal.pdf',
  });

  assert.ok(doc.getNumberOfPages() >= 1);
  const bytes = doc.output('arraybuffer');
  assert.ok(bytes.byteLength > 1500, 'Expected non-trivial PDF output bytes');
});

test('computeAutoColumnWidths and buildOfficialExcelWorkbook auto-size !cols without clipping', () => {
  const headers = ['No', 'Hari/Tanggal', 'Uraian Kegiatan di DUDI', 'Status Validasi'];
  const longActivity =
    'Melakukan konfigurasi VLAN & routing statis Mikrotik RB750Gr3 serta dokumentasi topologi jaringan DUDI';
  const rows: (string | number)[][] = [
    [1, 'Sabtu, 12 Desember 2026', longActivity, 'Disetujui'],
  ];

  const cols = computeAutoColumnWidths(headers, rows);
  assert.equal(cols.length, 4);
  assert.ok((cols[0].wch ?? 0) >= 6 && (cols[0].wch ?? 0) <= 10, 'No column should stay compact');
  assert.ok(
    (cols[1].wch ?? 0) >= 'Sabtu, 12 Desember 2026'.length + 4,
    'Date column must fit full Indonesian day+date without truncation'
  );
  assert.equal(cols[2].wch, 62, 'Very long activity text caps cleanly at maxWidth 62');
  assert.ok((cols[3].wch ?? 0) >= 'Status Validasi'.length + 4);

  const wb = buildOfficialExcelWorkbook({
    settings: MOCK_SETTINGS,
    sheetName: 'Jurnal PKL 3 Bulan',
    title: 'Rekapitulasi Jurnal Harian PKL',
    periodLabel: 'Semua Periode (3 Bulan)',
    headers,
    rows,
    summaryRows: [['TOTAL', 1, 'DISETUJUI', '100%']],
    fileName: 'test_jurnal.xlsx',
  });

  const ws = wb.Sheets['Jurnal PKL 3 Bulan'];
  assert.ok(ws, 'Worksheet must exist');
  assert.ok(Array.isArray(ws['!cols']) && ws['!cols'].length === 4, 'ws[!cols] must be set');
  assert.ok((ws['!cols'][0].wch ?? 0) <= 14, 'Merged Kop Surat banner must not bloat Column A');
  assert.ok(Array.isArray(ws['!merges']) && ws['!merges'].length === 3, 'Banner rows must be merged across columns');
  assert.ok(ws['!autofilter']?.ref, 'AutoFilter must be configured on header row');
});

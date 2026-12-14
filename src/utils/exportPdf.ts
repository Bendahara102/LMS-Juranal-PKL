import { jsPDF } from 'jspdf';
import autoTable, { type Styles } from 'jspdf-autotable';
import type { JournalStatus, SchoolSettings } from '../types/lms';
import { formatDateId, formatDayDateId, getWibNow } from './wibTime';

export const OFFICIAL_FOUNDATION_HEADER = "YAYASAN / LEMBAGA PENDIDIKAN MA'ARIF NU";
export const OFFICIAL_SCHOOL_HEADER = "SMKS MA'ARIF 1 SENDANG AGUNG";
export const OFFICIAL_KOP_TITLE = `${OFFICIAL_FOUNDATION_HEADER} - ${OFFICIAL_SCHOOL_HEADER}`;
export const DEFAULT_SCHOOL_ADDRESS =
  'Jl. Pendidikan No. 12, Sendang Agung, Kec. Sendang Agung, Kab. Lampung Tengah, Lampung 34174';

export const PKL_JOURNAL_PDF_COLUMNS = [
  'No',
  'Hari/Tanggal',
  'Jam Kerja',
  'Uraian Kegiatan di DUDI',
  'Status Validasi',
  'Paraf/Catatan Pembimbing',
] as const;

export interface PdfSigner {
  roleLabel: string;
  name: string;
  nip?: string;
}

export interface PdfHeaderOptions {
  settings?: Partial<SchoolSettings>;
  logoDataUrl?: string | null;
  metadataLines?: string[];
  marginX?: number;
}

export interface PdfSignatureOptions {
  startY?: number;
  nip?: string;
  headmasterName?: string;
  headmasterNip?: string;
  location?: string;
  dateLabel?: string;
  marginX?: number;
  schoolFooterName?: string;
}

export interface PdfReportConfig {
  settings: SchoolSettings;
  title: string;
  subtitle: string;
  metadataLines?: string[];
  columns: string[];
  rows: (string | number)[][];
  columnStyles?: Record<number, Partial<Styles>>;
  summaryText?: string;
  rightSigner: PdfSigner;
  fileName: string;
  orientation?: 'portrait' | 'landscape';
}

export interface PklJournalPdfEntry {
  journal_date: string;
  work_start: string;
  work_end: string;
  dudi_name: string;
  activity: string;
  status: JournalStatus;
  mentor_note?: string | null;
  studentName?: string;
  studentKelas?: string;
}

function resolveKopSchoolName(configuredName?: string): string {
  const clean = configuredName?.trim();
  if (!clean) return OFFICIAL_SCHOOL_HEADER;
  // Normalize default school name to official Kop Surat naming "SMKS MA'ARIF 1 SENDANG AGUNG"
  if (/^smks?\s+ma['’]?arif\s+1\s+sendang\s+agung$/i.test(clean)) {
    return OFFICIAL_SCHOOL_HEADER;
  }
  return clean.toUpperCase();
}

export function formatJournalValidationLabel(status: JournalStatus): string {
  if (status === 'approved') return 'Disetujui';
  if (status === 'revision') return 'Perlu Revisi';
  return 'Menunggu';
}

export function formatMentorParafAndNote(
  status: JournalStatus,
  mentorNote?: string | null
): string {
  const note = mentorNote?.trim();
  if (status === 'approved') {
    return note ? `[Paraf: Disetujui]\n${note}` : '[Paraf: Disetujui]';
  }
  if (status === 'revision') {
    return note ? `[Perlu Revisi]\n${note}` : '[Perlu Revisi]';
  }
  return note ? note : '(Menunggu Paraf)';
}

/**
 * Builds standardized 6-column rows for Buku Jurnal PKL (PDF):
 * [No, Hari/Tanggal, Jam Kerja, Uraian Kegiatan di DUDI, Status Validasi, Paraf/Catatan Pembimbing]
 */
export function buildPklJournalPdfRows(
  entries: PklJournalPdfEntry[],
  options?: { includeStudentHeader?: boolean }
): (string | number)[][] {
  const includeStudent = options?.includeStudentHeader ?? false;
  return entries.map((entry, idx) => {
    const dayDate = formatDayDateId(entry.journal_date);
    const workHours = `${entry.work_start}–${entry.work_end} WIB`;
    const contextHeader = includeStudent
      ? `${entry.studentName ?? '-'}${entry.studentKelas ? ` (${entry.studentKelas})` : ''} · ${entry.dudi_name}`
      : entry.dudi_name;
    const activityDetail = contextHeader
      ? `${contextHeader}\n${entry.activity}`
      : entry.activity;

    return [
      idx + 1,
      dayDate,
      workHours,
      activityDetail,
      formatJournalValidationLabel(entry.status),
      formatMentorParafAndNote(entry.status, entry.mentor_note),
    ];
  });
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
  if (typeof fetch !== 'function' || typeof FileReader === 'undefined') return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Centralized official Kop Surat header utility for all PDF exports.
 * Renders "YAYASAN / LEMBAGA PENDIDIKAN MA'ARIF NU" + "SMKS MA'ARIF 1 SENDANG AGUNG"
 * with official double separator line, report title, subtitle, and optional metadata.
 * Returns the vertical Y cursor where content/tables should begin.
 */
export function generatePdfHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  options: PdfHeaderOptions = {}
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = options.marginX ?? 14;
  const logoData = options.logoDataUrl ?? null;

  if (logoData) {
    try {
      const imgFormat = logoData.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoData, imgFormat, marginX, 10.5, 20, 20);
    } catch {
      // Continue cleanly if custom URL format is unsupported
    }
  }

  const centerX = pageWidth / 2 + (logoData ? 6 : 0);
  const schoolHeader = resolveKopSchoolName(options.settings?.school_name);
  const addressText = options.settings?.address?.trim() || DEFAULT_SCHOOL_ADDRESS;

  // Line 1: Official Foundation / LP Ma'arif NU
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(OFFICIAL_FOUNDATION_HEADER, centerX, 14.5, { align: 'center' });

  // Line 2: Official School Name (SMKS MA'ARIF 1 SENDANG AGUNG)
  doc.setFontSize(14);
  doc.setTextColor(30, 58, 138);
  doc.text(schoolHeader, centerX, 21, { align: 'center' });

  // Line 3: School Address
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(71, 85, 105);
  doc.text(addressText, centerX, 26.2, {
    align: 'center',
    maxWidth: pageWidth - marginX * 2 - (logoData ? 28 : 8),
  });

  // Official Double Separator Line (Thick Dark Navy + Thin Gold Accent)
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.95);
  doc.line(marginX, 33.5, pageWidth - marginX, 33.5);
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.35);
  doc.line(marginX, 34.9, pageWidth - marginX, 34.9);

  // Report Title & Subtitle
  let cursorY = 42;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(title.toUpperCase(), pageWidth / 2, cursorY, { align: 'center' });

  cursorY += 5.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5.2;

  if (options.metadataLines && options.metadataLines.length > 0) {
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    for (const line of options.metadataLines) {
      doc.text(line, marginX, cursorY, {
        maxWidth: pageWidth - marginX * 2,
      });
      cursorY += 4.3;
    }
    cursorY += 1.5;
  }

  return cursorY;
}

/**
 * Centralized official signature block rendered on the last page of the PDF.
 * Displays Kepala Sekolah on the left and the specified roleLabel & personName on the right.
 */
export function generateSignatureBlock(
  doc: jsPDF,
  roleLabel: string,
  personName: string,
  options: PdfSignatureOptions = {}
): number {
  const totalPages = doc.getNumberOfPages();
  doc.setPage(totalPages);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = options.marginX ?? 14;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lastTableY = (doc as any).lastAutoTable?.finalY as number | undefined;
  let sigY = options.startY ?? (lastTableY !== undefined ? lastTableY + 10 : 60);

  // Ensure signature block fits cleanly on the last page; otherwise create a fresh final page
  if (sigY + 38 > pageHeight - 12) {
    doc.addPage();
    sigY = 22;
    const newPageNum = doc.getNumberOfPages();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${options.schoolFooterName ?? OFFICIAL_SCHOOL_HEADER} — Dicetak melalui LMS & E-Jurnal PKL`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Halaman ${newPageNum}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const location = options.location ?? 'Sendang Agung';
  const dateLabel = options.dateLabel ?? formatDateId(getWibNow().dateStr);
  const headmasterName = options.headmasterName || 'Drs. H. Ahmad Fauzi, M.Pd.';
  const headmasterNip = options.headmasterNip || '-';

  const leftSignX = marginX + 6;
  const rightSignX = pageWidth - marginX - 68;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);

  // Left: Mengetahui Kepala Sekolah
  doc.text('Mengetahui,', leftSignX, sigY + 4.5);
  doc.text('Kepala Sekolah', leftSignX, sigY + 9);

  // Right: Place, Date + Role Label
  doc.text(`${location}, ${dateLabel}`, rightSignX, sigY);
  doc.text(roleLabel, rightSignX, sigY + 5);

  // Signature Names
  const nameY = sigY + 26;
  doc.setFont('helvetica', 'bold');
  doc.text(headmasterName, leftSignX, nameY);
  doc.text(personName, rightSignX, nameY);

  // NIP / NISN lines
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`NIP. ${headmasterNip}`, leftSignX, nameY + 4.2);
  if (options.nip) {
    doc.text(`NIP/NISN. ${options.nip}`, rightSignX, nameY + 4.2);
  }

  return nameY + 8;
}

export async function buildOfficialPdfDocument(
  config: PdfReportConfig
): Promise<jsPDF> {
  const orientation = config.orientation ?? 'portrait';
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;

  const logoData = await loadImageAsDataUrl(config.settings.logo_url);
  const startY = generatePdfHeader(doc, config.title, config.subtitle, {
    settings: config.settings,
    logoDataUrl: logoData,
    metadataLines: config.metadataLines,
    marginX,
  });

  const footerSchool = resolveKopSchoolName(config.settings.school_name);

  autoTable(doc, {
    startY,
    head: [config.columns],
    body:
      config.rows.length > 0
        ? config.rows
        : [
            [
              {
                content: 'Tidak ada data pada filter yang dipilih.',
                colSpan: config.columns.length,
              },
            ],
          ],
    margin: { left: marginX, right: marginX, bottom: 16 },
    columnStyles: config.columnStyles,
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'left',
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [248, 247, 252],
    },
    didDrawPage: (data) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `${footerSchool} — Dicetak melalui LMS & E-Jurnal PKL`,
        marginX,
        pageHeight - 8
      );
      doc.text(`Halaman ${data.pageNumber}`, pageWidth - marginX, pageHeight - 8, {
        align: 'right',
      });
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const finalY = ((doc as any).lastAutoTable?.finalY as number | undefined) ?? startY + 20;
  let nextY = finalY + 8;

  if (config.summaryText) {
    doc.setPage(doc.getNumberOfPages());
    if (nextY + 12 > pageHeight - 14) {
      doc.addPage();
      nextY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(config.summaryText, marginX, nextY, {
      maxWidth: pageWidth - marginX * 2,
    });
    nextY += 8;
  }

  generateSignatureBlock(doc, config.rightSigner.roleLabel, config.rightSigner.name, {
    startY: nextY,
    nip: config.rightSigner.nip,
    headmasterName: config.settings.headmaster_name,
    headmasterNip: config.settings.headmaster_nip,
    marginX,
    schoolFooterName: footerSchool,
  });

  return doc;
}

export async function generateOfficialPdfReport(
  config: PdfReportConfig
): Promise<void> {
  const doc = await buildOfficialPdfDocument(config);
  doc.save(config.fileName.endsWith('.pdf') ? config.fileName : `${config.fileName}.pdf`);
}

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SchoolSettings } from '../types/lms';
import { formatDateId, getWibNow } from './wibTime';

export interface PdfSigner {
  roleLabel: string;
  name: string;
  nip?: string;
}

export interface PdfReportConfig {
  settings: SchoolSettings;
  title: string;
  subtitle: string;
  metadataLines?: string[];
  columns: string[];
  rows: (string | number)[][];
  summaryText?: string;
  rightSigner: PdfSigner;
  fileName: string;
  orientation?: 'portrait' | 'landscape';
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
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

export async function generateOfficialPdfReport(config: PdfReportConfig): Promise<void> {
  const orientation = config.orientation ?? 'portrait';
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;

  // --- 1. KOP SURAT RESMI SMK MA'ARIF 1 SENDANG AGUNG ---
  const logoData = await loadImageAsDataUrl(config.settings.logo_url);
  if (logoData) {
    try {
      const imgFormat = logoData.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoData, imgFormat, marginX, 11, 20, 20);
    } catch {
      // Continue cleanly if custom URL format is unsupported
    }
  }

  const centerX = pageWidth / 2 + (logoData ? 6 : 0);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(config.settings.foundation_name.toUpperCase(), centerX, 15, {
    align: 'center',
  });

  doc.setFontSize(14);
  doc.setTextColor(30, 58, 138);
  doc.text(config.settings.school_name.toUpperCase(), centerX, 21.5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(config.settings.address, centerX, 26.8, {
    align: 'center',
    maxWidth: pageWidth - marginX * 2 - 26,
  });

  // Double official letterhead border (Navy + Gold)
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.9);
  doc.line(marginX, 34, pageWidth - marginX, 34);
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.35);
  doc.line(marginX, 35.4, pageWidth - marginX, 35.4);

  // --- 2. JUDUL LAPORAN & PERIODE ---
  let cursorY = 42.5;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(config.title.toUpperCase(), pageWidth / 2, cursorY, { align: 'center' });

  cursorY += 5.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(config.subtitle, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5;

  if (config.metadataLines && config.metadataLines.length > 0) {
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    for (const line of config.metadataLines) {
      doc.text(line, marginX, cursorY);
      cursorY += 4.2;
    }
    cursorY += 1.5;
  }

  // --- 3. TABEL DATA (autoTable) ---
  autoTable(doc, {
    startY: cursorY,
    head: [config.columns],
    body:
      config.rows.length > 0
        ? config.rows
        : [[{ content: 'Tidak ada data pada filter yang dipilih.', colSpan: config.columns.length }]],
    margin: { left: marginX, right: marginX },
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.6,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 247, 252],
    },
    didDrawPage: (data) => {
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `${config.settings.school_name} — Dicetak melalui LMS & E-Jurnal PKL`,
        marginX,
        pageHeight - 8
      );
      doc.text(
        `Halaman ${data.pageNumber}`,
        pageWidth - marginX,
        pageHeight - 8,
        { align: 'right' }
      );
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const finalY = ((doc as any).lastAutoTable?.finalY as number | undefined) ?? cursorY + 20;
  let sigY = finalY + 8;

  if (config.summaryText) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(config.summaryText, marginX, sigY, {
      maxWidth: pageWidth - marginX * 2,
    });
    sigY += 8;
  }

  // Ensure signature block doesn't clip at bottom of page
  if (sigY + 34 > pageHeight - 12) {
    doc.addPage();
    sigY = 20;
  }

  // --- 4. BLOK TANDA TANGAN RESMI (KIRI: KEPALA SEKOLAH, KANAN: GURU/PEMBIMBING) ---
  const todayId = formatDateId(getWibNow().dateStr);
  const leftSignX = marginX + 6;
  const rightSignX = pageWidth - marginX - 66;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);

  // Left: Mengetahui Kepala Sekolah
  doc.text('Mengetahui,', leftSignX, sigY + 4.5);
  doc.text('Kepala Sekolah', leftSignX, sigY + 9);

  // Right: Sendang Agung, <Tanggal> + Guru/Pembimbing
  doc.text(`Sendang Agung, ${todayId}`, rightSignX, sigY);
  doc.text(config.rightSigner.roleLabel, rightSignX, sigY + 5);

  const nameY = sigY + 26;
  doc.setFont('helvetica', 'bold');
  doc.text(config.settings.headmaster_name, leftSignX, nameY);
  doc.text(config.rightSigner.name, rightSignX, nameY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`NIP. ${config.settings.headmaster_nip || '-'}`, leftSignX, nameY + 4.2);
  if (config.rightSigner.nip) {
    doc.text(`NIP/NISN. ${config.rightSigner.nip}`, rightSignX, nameY + 4.2);
  }

  doc.save(config.fileName.endsWith('.pdf') ? config.fileName : `${config.fileName}.pdf`);
}

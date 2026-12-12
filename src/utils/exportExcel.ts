import * as XLSX from 'xlsx';
import type { SchoolSettings } from '../types/lms';
import { formatDateId, getWibNow } from './wibTime';

export interface ExcelReportConfig {
  settings: SchoolSettings;
  sheetName: string;
  title: string;
  periodLabel: string;
  headers: string[];
  rows: (string | number)[][];
  summaryRows?: (string | number)[][];
  fileName: string;
}

export function exportOfficialExcelReport(config: ExcelReportConfig): void {
  const wb = XLSX.utils.book_new();
  const printedDate = formatDateId(getWibNow().dateStr);

  const aoa: (string | number)[][] = [
    [config.settings.school_name.toUpperCase()],
    [config.title.toUpperCase()],
    [`Periode: ${config.periodLabel} | Dicetak: ${printedDate}`],
    [],
    config.headers,
    ...config.rows,
  ];

  if (config.summaryRows && config.summaryRows.length > 0) {
    aoa.push([]);
    aoa.push(...config.summaryRows);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Auto-calculate clean column widths
  const colWidths = config.headers.map((header, colIdx) => {
    let maxLen = String(header).length;
    for (const row of config.rows) {
      const val = row[colIdx] !== undefined && row[colIdx] !== null ? String(row[colIdx]) : '';
      if (val.length > maxLen) maxLen = val.length;
    }
    return { wch: Math.min(48, Math.max(12, maxLen + 4)) };
  });
  ws['!cols'] = colWidths;

  const safeSheet = config.sheetName.slice(0, 31).replace(/[\\/?*[\]]/g, '');
  XLSX.utils.book_append_sheet(wb, ws, safeSheet || 'Laporan');

  const safeFile = config.fileName.endsWith('.xlsx')
    ? config.fileName
    : `${config.fileName}.xlsx`;
  XLSX.writeFile(wb, safeFile);
}

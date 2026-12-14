import * as XLSX from 'xlsx';
import type { SchoolSettings } from '../types/lms';
import { OFFICIAL_KOP_TITLE } from './exportPdf';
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

export interface AutoColWidthOptions {
  minWidth?: number;
  maxWidth?: number;
  padding?: number;
}

function measureCellDisplayWidth(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const text = String(value);
  if (!text) return 0;

  let longestLine = 0;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Uppercase glyphs are slightly wider in Excel default fonts (Calibri / Arial)
    const upperCount = (trimmed.match(/[A-Z]/g) ?? []).length;
    const weightedLength = trimmed.length + Math.ceil(upperCount * 0.14);
    if (weightedLength > longestLine) {
      longestLine = weightedLength;
    }
  }
  return longestLine;
}

/**
 * Automatically computes Excel column widths (!cols) from table headers, data rows,
 * and summary rows so cell values are never clipped when opened in Microsoft Excel.
 * Keeps narrow index columns (e.g. "No") compact and ignores merged report banner rows.
 */
export function computeAutoColumnWidths(
  headers: string[],
  rows: (string | number)[][],
  summaryRows: (string | number)[][] = [],
  options: AutoColWidthOptions = {}
): XLSX.ColInfo[] {
  const defaultMin = options.minWidth ?? 12;
  const maxWidth = options.maxWidth ?? 62;
  const padding = options.padding ?? 4;

  const colCount = Math.max(
    headers.length,
    ...rows.map((r) => r.length),
    ...summaryRows.map((r) => r.length),
    0
  );

  const cols: XLSX.ColInfo[] = [];

  for (let colIdx = 0; colIdx < colCount; colIdx++) {
    const headerVal = headers[colIdx] ?? '';
    const isIndexCol =
      colIdx === 0 && /^no\.?$/i.test(String(headerVal).trim());

    let maxContentLen = measureCellDisplayWidth(headerVal);

    for (const row of rows) {
      const len = measureCellDisplayWidth(row[colIdx]);
      if (len > maxContentLen) maxContentLen = len;
    }

    for (const sRow of summaryRows) {
      const len = measureCellDisplayWidth(sRow[colIdx]);
      if (len > maxContentLen) maxContentLen = len;
    }

    const colMin = isIndexCol ? 6 : defaultMin;
    const computedWch = Math.min(maxWidth, Math.max(colMin, maxContentLen + padding));
    cols.push({ wch: computedWch });
  }

  return cols;
}

/**
 * Builds an official formatted XLSX workbook with merged letterhead banner,
 * auto-filter header row, and auto-computed !cols widths.
 */
export function buildOfficialExcelWorkbook(config: ExcelReportConfig): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const printedDate = formatDateId(getWibNow().dateStr);

  const bannerHeader =
    config.settings.school_name &&
    !/^smks?\s+ma['’]?arif\s+1\s+sendang\s+agung$/i.test(config.settings.school_name.trim())
      ? `${config.settings.foundation_name.toUpperCase()} - ${config.settings.school_name.toUpperCase()}`
      : OFFICIAL_KOP_TITLE;

  const aoa: (string | number)[][] = [
    [bannerHeader],
    [config.title.toUpperCase()],
    [`Periode: ${config.periodLabel} | Dicetak: ${printedDate} (WIB)`],
    [],
    config.headers,
    ...config.rows,
  ];

  if (config.summaryRows && config.summaryRows.length > 0) {
    aoa.push([]);
    aoa.push(...config.summaryRows);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Auto-calculate column widths across headers, data rows, and summary rows
  ws['!cols'] = computeAutoColumnWidths(
    config.headers,
    config.rows,
    config.summaryRows ?? []
  );

  // Merge banner rows cleanly across table columns so long letterhead never clips or stretches Col A
  const lastColIdx = Math.max(0, config.headers.length - 1);
  if (lastColIdx > 0) {
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIdx } },
    ];
  }

  // Add Excel AutoFilter on table header row (row index 4 -> Excel row 5)
  if (config.headers.length > 0) {
    const endRowIdx = 4 + config.rows.length;
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: 4, c: 0 },
        e: { r: endRowIdx, c: lastColIdx },
      }),
    };
  }

  const safeSheet = config.sheetName.slice(0, 31).replace(/[\\/?*[\]]/g, '');
  XLSX.utils.book_append_sheet(wb, ws, safeSheet || 'Laporan');
  return wb;
}

export function exportOfficialExcelReport(config: ExcelReportConfig): void {
  const wb = buildOfficialExcelWorkbook(config);
  const safeFile = config.fileName.endsWith('.xlsx')
    ? config.fileName
    : `${config.fileName}.xlsx`;
  XLSX.writeFile(wb, safeFile);
}

import type { AttendanceStatus, PklJournal, ReportFilter } from '../types/lms';

export const DAY_NAMES_ID: Record<number, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
  7: 'Minggu',
};

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export interface WibNow {
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:MM:SS
  hhmm: string; // HH:MM
  dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1=Senin .. 7=Minggu
  dayName: string;
  formattedDate: string; // e.g., "Sabtu, 12 Desember 2026"
  minutesOfDay: number;
}

/**
 * Returns deterministic wall-clock date/time parts in Asia/Jakarta (WIB, UTC+7).
 */
export function getWibNow(dateInput: Date = new Date()): WibNow {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  });

  const parts = formatter.formatToParts(dateInput);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const year = map.year;
  const month = map.month;
  const day = map.day;
  const hour = map.hour === '24' ? '00' : map.hour;
  const minute = map.minute;
  const second = map.second;

  const weekdayMap: Record<string, 1 | 2 | 3 | 4 | 5 | 6 | 7> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };

  const dayOfWeek = weekdayMap[map.weekday] ?? 1;
  const dayName = DAY_NAMES_ID[dayOfWeek];
  const monthIndex = Math.max(0, Math.min(11, parseInt(month, 10) - 1));
  const dayNum = parseInt(day, 10);

  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${hour}:${minute}:${second}`,
    hhmm: `${hour}:${minute}`,
    dayOfWeek,
    dayName,
    formattedDate: `${dayName}, ${dayNum} ${MONTH_NAMES_ID[monthIndex]} ${year}`,
    minutesOfDay: parseInt(hour, 10) * 60 + parseInt(minute, 10),
  };
}

export function timeToMinutes(hhmm: string): number {
  const clean = hhmm.trim().slice(0, 5);
  const [hStr, mStr] = clean.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToHhmm(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isWithinScheduleWindow(
  currentHhmm: string,
  startTime: string,
  endTime: string
): boolean {
  const nowMin = timeToMinutes(currentHhmm);
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  return nowMin >= startMin && nowMin <= endMin;
}

/**
 * Determines whether a student check-in is 'hadir' or 'terlambat'
 * relative to the schedule start time + toleranceMinutes in WIB.
 */
export function computeAttendanceStatus(
  checkinIso: string,
  scheduleStartTime: string,
  toleranceMinutes = 15
): 'hadir' | 'terlambat' {
  const checkinWib = getWibNow(new Date(checkinIso));
  const startMin = timeToMinutes(scheduleStartTime);
  if (checkinWib.minutesOfDay <= startMin + toleranceMinutes) {
    return 'hadir';
  }
  return 'terlambat';
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  utcDate.setUTCDate(utcDate.getUTCDate() + days);
  const yy = utcDate.getUTCFullYear();
  const mm = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDays(startDateStr: string, endDateStr: string): number {
  const [y1, m1, d1] = startDateStr.split('-').map(Number);
  const [y2, m2, d2] = endDateStr.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function formatDateId(dateStr: string): string {
  if (!dateStr) return '-';
  const clean = dateStr.slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${d} ${MONTH_NAMES_ID[m - 1] ?? ''} ${y}`;
}

export function formatTimeWib(isoStr: string): string {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return `${getWibNow(d).hhmm} WIB`;
}

export interface PeriodRange {
  startDate: string;
  endDate: string;
  label: string;
}

/**
 * Resolves Bulan ke-1, ke-2, ke-3, Semua, or Custom date ranges relative to PKL start/end dates.
 */
export function resolvePeriodRange(
  pklStartDate: string,
  pklEndDate: string,
  filter: Pick<ReportFilter, 'period' | 'startDate' | 'endDate'>
): PeriodRange {
  if (filter.period === 'month_1') {
    const end = addDaysToDateStr(pklStartDate, 29);
    return {
      startDate: pklStartDate,
      endDate: end,
      label: `Bulan ke-1 (${formatDateId(pklStartDate)} – ${formatDateId(end)})`,
    };
  }
  if (filter.period === 'month_2') {
    const start = addDaysToDateStr(pklStartDate, 30);
    const end = addDaysToDateStr(pklStartDate, 59);
    return {
      startDate: start,
      endDate: end,
      label: `Bulan ke-2 (${formatDateId(start)} – ${formatDateId(end)})`,
    };
  }
  if (filter.period === 'month_3') {
    const start = addDaysToDateStr(pklStartDate, 60);
    return {
      startDate: start,
      endDate: pklEndDate,
      label: `Bulan ke-3 (${formatDateId(start)} – ${formatDateId(pklEndDate)})`,
    };
  }
  if (filter.period === 'custom' && filter.startDate && filter.endDate) {
    return {
      startDate: filter.startDate,
      endDate: filter.endDate,
      label: `Periode ${formatDateId(filter.startDate)} – ${formatDateId(filter.endDate)}`,
    };
  }
  return {
    startDate: pklStartDate,
    endDate: pklEndDate,
    label: `Periode Penuh PKL 3 Bulan (${formatDateId(pklStartDate)} – ${formatDateId(pklEndDate)})`,
  };
}

export function isDateInRange(dateStr: string, startDate: string, endDate: string): boolean {
  if (!dateStr) return false;
  const clean = dateStr.slice(0, 10);
  if (startDate && clean < startDate) return false;
  if (endDate && clean > endDate) return false;
  return true;
}

export interface PklProgressStats {
  totalDays: number;
  elapsedDays: number;
  targetWorkDays: number;
  totalSubmitted: number;
  approvedCount: number;
  pendingCount: number;
  revisionCount: number;
  completionPercent: number;
  currentMonthIndex: 1 | 2 | 3;
}

export function computePklProgress(
  pklStartDate: string,
  pklEndDate: string,
  todayWibDate: string,
  journals: PklJournal[]
): PklProgressStats {
  const totalDays = Math.max(1, diffDays(pklStartDate, pklEndDate) + 1);
  const rawElapsed = diffDays(pklStartDate, todayWibDate) + 1;
  const elapsedDays = Math.max(0, Math.min(totalDays, rawElapsed));
  // 3-month PKL standard active working days ~ 60 entries (approx 20 workdays/month)
  const targetWorkDays = Math.max(20, Math.round((totalDays / 7) * 5));

  const approvedCount = journals.filter((j) => j.status === 'approved').length;
  const pendingCount = journals.filter((j) => j.status === 'pending').length;
  const revisionCount = journals.filter((j) => j.status === 'revision').length;
  const totalSubmitted = journals.length;
  const completionPercent = Math.min(100, Math.round((totalSubmitted / targetWorkDays) * 100));

  let currentMonthIndex: 1 | 2 | 3 = 1;
  if (elapsedDays > 60) currentMonthIndex = 3;
  else if (elapsedDays > 30) currentMonthIndex = 2;

  return {
    totalDays,
    elapsedDays,
    targetWorkDays,
    totalSubmitted,
    approvedCount,
    pendingCount,
    revisionCount,
    completionPercent,
    currentMonthIndex,
  };
}

export interface AttendanceSummary {
  total: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpha: number;
  presentRatePercent: number; // (hadir + terlambat) / total * 100
}

export function computeAttendanceSummary(
  statuses: AttendanceStatus[]
): AttendanceSummary {
  const counts: Record<AttendanceStatus, number> = {
    hadir: 0,
    terlambat: 0,
    izin: 0,
    sakit: 0,
    alpha: 0,
  };
  for (const s of statuses) {
    if (s in counts) counts[s] += 1;
  }
  const total = statuses.length;
  const presentRatePercent =
    total === 0 ? 0 : Math.round(((counts.hadir + counts.terlambat) / total) * 100);
  return {
    total,
    ...counts,
    presentRatePercent,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWibNow,
  isWithinScheduleWindow,
  computeAttendanceStatus,
  resolvePeriodRange,
  computePklProgress,
  computeAttendanceSummary,
  isDateInRange,
} from './wibTime';
import type { PklJournal } from '../types/lms';

test('getWibNow converts UTC timestamp accurately to Asia/Jakarta (UTC+7)', () => {
  // 2026-12-12T01:30:00Z -> 2026-12-12 08:30:00 WIB (Sabtu)
  const wib = getWibNow(new Date('2026-12-12T01:30:00Z'));
  assert.equal(wib.dateStr, '2026-12-12');
  assert.equal(wib.hhmm, '08:30');
  assert.equal(wib.dayOfWeek, 6);
  assert.equal(wib.dayName, 'Sabtu');
  assert.equal(wib.minutesOfDay, 8 * 60 + 30);
});

test('isWithinScheduleWindow checks inclusive start and end boundaries', () => {
  assert.equal(isWithinScheduleWindow('08:00', '08:00', '09:30'), true);
  assert.equal(isWithinScheduleWindow('09:30', '08:00', '09:30'), true);
  assert.equal(isWithinScheduleWindow('08:45', '08:00', '09:30'), true);
  assert.equal(isWithinScheduleWindow('07:59', '08:00', '09:30'), false);
  assert.equal(isWithinScheduleWindow('09:31', '08:00', '09:30'), false);
});

test('computeAttendanceStatus classifies Hadir vs Terlambat with 15-min tolerance', () => {
  // Schedule starts 08:00 WIB -> 08:10 WIB is hadir, 08:15 WIB is hadir, 08:16 WIB is terlambat
  assert.equal(
    computeAttendanceStatus('2026-12-12T01:10:00Z', '08:00', 15),
    'hadir'
  );
  assert.equal(
    computeAttendanceStatus('2026-12-12T01:15:00Z', '08:00', 15),
    'hadir'
  );
  assert.equal(
    computeAttendanceStatus('2026-12-12T01:16:00Z', '08:00', 15),
    'terlambat'
  );
});

test('resolvePeriodRange computes Month 1, 2, 3 and Custom windows cleanly', () => {
  const m1 = resolvePeriodRange('2026-10-01', '2026-12-30', {
    period: 'month_1',
    startDate: '',
    endDate: '',
  });
  assert.equal(m1.startDate, '2026-10-01');
  assert.equal(m1.endDate, '2026-10-30');

  const m2 = resolvePeriodRange('2026-10-01', '2026-12-30', {
    period: 'month_2',
    startDate: '',
    endDate: '',
  });
  assert.equal(m2.startDate, '2026-10-31');
  assert.equal(m2.endDate, '2026-11-29');

  const m3 = resolvePeriodRange('2026-10-01', '2026-12-30', {
    period: 'month_3',
    startDate: '',
    endDate: '',
  });
  assert.equal(m3.startDate, '2026-11-30');
  assert.equal(m3.endDate, '2026-12-30');

  assert.equal(isDateInRange('2026-11-15', m2.startDate, m2.endDate), true);
  assert.equal(isDateInRange('2026-10-15', m2.startDate, m2.endDate), false);
});

test('computePklProgress tracks 3-month journal completion and month phase', () => {
  const sampleJournals: PklJournal[] = [
    {
      id: 'j1',
      student_id: 's1',
      journal_date: '2026-10-05',
      dudi_name: 'PT Telkom',
      work_start: '08:00',
      work_end: '16:00',
      activity: 'Crimping kabel LAN',
      status: 'approved',
    },
    {
      id: 'j2',
      student_id: 's1',
      journal_date: '2026-11-05',
      dudi_name: 'PT Telkom',
      work_start: '08:00',
      work_end: '16:00',
      activity: 'Konfigurasi Mikrotik',
      status: 'pending',
    },
    {
      id: 'j3',
      student_id: 's1',
      journal_date: '2026-12-05',
      dudi_name: 'PT Telkom',
      work_start: '08:00',
      work_end: '16:00',
      activity: 'Instalasi Access Point',
      status: 'revision',
    },
  ];

  const stats = computePklProgress('2026-10-01', '2026-12-30', '2026-12-12', sampleJournals);
  assert.equal(stats.totalSubmitted, 3);
  assert.equal(stats.approvedCount, 1);
  assert.equal(stats.pendingCount, 1);
  assert.equal(stats.revisionCount, 1);
  assert.equal(stats.currentMonthIndex, 3);
  assert.ok(stats.completionPercent > 0 && stats.completionPercent <= 100);
});

test('computeAttendanceSummary computes attendance rate across all statuses', () => {
  const summary = computeAttendanceSummary([
    'hadir',
    'hadir',
    'terlambat',
    'izin',
    'alpha',
  ]);
  assert.equal(summary.total, 5);
  assert.equal(summary.hadir, 2);
  assert.equal(summary.terlambat, 1);
  assert.equal(summary.izin, 1);
  assert.equal(summary.alpha, 1);
  assert.equal(summary.presentRatePercent, 60);
});

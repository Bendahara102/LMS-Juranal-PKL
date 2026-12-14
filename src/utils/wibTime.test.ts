import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWibNow,
  parseWibDateTime,
  getDateForDayOfWeekInWibWeek,
  isWithinScheduleWindow,
  isScheduleActiveAtWib,
  computeAttendanceStatusFromSessionOpen,
  getMinutesSinceSessionOpen,
  recordUniqueStudentAttendance,
  resolvePeriodRange,
  computePklProgress,
  computeAttendanceSummary,
  isDateInRange,
} from './wibTime';
import type { PklJournal, StudentAttendance } from '../types/lms';

test('getWibNow converts UTC timestamp accurately to Asia/Jakarta (UTC+7)', () => {
  // 2026-12-12T01:30:00Z -> 2026-12-12 08:30:00 WIB (Sabtu = 6)
  const wib = getWibNow(new Date('2026-12-12T01:30:00Z'));
  assert.equal(wib.dateStr, '2026-12-12');
  assert.equal(wib.hhmm, '08:30');
  assert.equal(wib.dayOfWeek, 6);
  assert.equal(wib.dayName, 'Sabtu');
  assert.equal(wib.minutesOfDay, 8 * 60 + 30);
});

test('parseWibDateTime creates exact UTC+7 instant independent of browser timezone', () => {
  const d = parseWibDateTime('2026-12-14', '08:20', 0);
  // 08:20 WIB = 01:20 UTC
  assert.equal(d.toISOString(), '2026-12-14T01:20:00.000Z');
  const wib = getWibNow(d);
  assert.equal(wib.dateStr, '2026-12-14');
  assert.equal(wib.hhmm, '08:20');
  assert.equal(wib.dayOfWeek, 1); // Senin
});

test('getDateForDayOfWeekInWibWeek resolves weekdays accurately in WIB', () => {
  // 2026-12-12 is Saturday (6) -> Senin (1) of same week is 2026-12-07, Minggu (7) is 2026-12-13
  assert.equal(getDateForDayOfWeekInWibWeek('2026-12-12', 1), '2026-12-07');
  assert.equal(getDateForDayOfWeekInWibWeek('2026-12-12', 6), '2026-12-12');
  assert.equal(getDateForDayOfWeekInWibWeek('2026-12-12', 7), '2026-12-13');
});

test('isScheduleActiveAtWib strictly requires matching WIB weekday and time window', () => {
  const mondaySchedule = { day_of_week: 1, start_time: '08:00', end_time: '09:30' };
  const mondayMorning = getWibNow(parseWibDateTime('2026-12-14', '08:15'));
  const tuesdayMorning = getWibNow(parseWibDateTime('2026-12-15', '08:15'));
  const mondayAfter = getWibNow(parseWibDateTime('2026-12-14', '09:31'));

  assert.equal(isScheduleActiveAtWib(mondaySchedule, mondayMorning), true);
  assert.equal(isScheduleActiveAtWib(mondaySchedule, tuesdayMorning), false);
  assert.equal(isScheduleActiveAtWib(mondaySchedule, mondayAfter), false);
});

test('isWithinScheduleWindow checks inclusive start and end boundaries', () => {
  assert.equal(isWithinScheduleWindow('08:00', '08:00', '09:30'), true);
  assert.equal(isWithinScheduleWindow('09:30', '08:00', '09:30'), true);
  assert.equal(isWithinScheduleWindow('07:59', '08:00', '09:30'), false);
  assert.equal(isWithinScheduleWindow('09:31', '08:00', '09:30'), false);
});

test('computeAttendanceStatusFromSessionOpen enforces >15 minutes since teacher opened session', () => {
  const teacherOpen = parseWibDateTime('2026-12-14', '08:00', 0).toISOString();

  // +0 min -> hadir
  assert.equal(
    computeAttendanceStatusFromSessionOpen(
      parseWibDateTime('2026-12-14', '08:00', 0).toISOString(),
      teacherOpen,
      15
    ),
    'hadir'
  );

  // +15 min exact -> hadir
  assert.equal(
    computeAttendanceStatusFromSessionOpen(
      parseWibDateTime('2026-12-14', '08:15', 0).toISOString(),
      teacherOpen,
      15
    ),
    'hadir'
  );

  // +15 min 1 sec -> terlambat (strictly > 15 menit sejak sesi dibuka guru)
  assert.equal(
    computeAttendanceStatusFromSessionOpen(
      parseWibDateTime('2026-12-14', '08:15', 1).toISOString(),
      teacherOpen,
      15
    ),
    'terlambat'
  );

  // +20 min -> terlambat
  const lateIso = parseWibDateTime('2026-12-14', '08:20', 0).toISOString();
  assert.equal(computeAttendanceStatusFromSessionOpen(lateIso, teacherOpen, 15), 'terlambat');
  assert.equal(getMinutesSinceSessionOpen(lateIso, teacherOpen), 20);
});

test('recordUniqueStudentAttendance prevents duplicate check-in per (session_id, student_id)', () => {
  const first: StudentAttendance = {
    id: 'att-1',
    session_id: 'ses-1',
    student_id: 'stu-1',
    checkin_at: '2026-12-14T01:05:00.000Z',
    status: 'hadir',
  };

  const r1 = recordUniqueStudentAttendance([], first);
  assert.equal(r1.inserted, true);
  assert.equal(r1.duplicate, false);
  assert.equal(r1.attendances.length, 1);

  // Second attempt for SAME session + SAME student must be blocked
  const duplicateAttempt: StudentAttendance = {
    id: 'att-2',
    session_id: 'ses-1',
    student_id: 'stu-1',
    checkin_at: '2026-12-14T01:25:00.000Z',
    status: 'terlambat',
  };
  const r2 = recordUniqueStudentAttendance(r1.attendances, duplicateAttempt);
  assert.equal(r2.inserted, false);
  assert.equal(r2.duplicate, true);
  assert.equal(r2.attendances.length, 1);
  assert.equal(r2.record.id, 'att-1');
  assert.equal(r2.record.status, 'hadir');

  // Different session for SAME student is allowed
  const otherSession: StudentAttendance = {
    id: 'att-3',
    session_id: 'ses-2',
    student_id: 'stu-1',
    checkin_at: '2026-12-14T02:05:00.000Z',
    status: 'hadir',
  };
  const r3 = recordUniqueStudentAttendance(r2.attendances, otherSession);
  assert.equal(r3.inserted, true);
  assert.equal(r3.attendances.length, 2);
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

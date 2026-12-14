import React, { useEffect, useMemo, useState } from 'react';
import { Clock, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useLms } from '../context/LmsContext';
import {
  DAY_NAMES_ID,
  formatDateId,
  formatTimeWib,
  getDateForDayOfWeekInWibWeek,
  getWibNow,
  minutesToHhmm,
  parseWibDateTime,
  timeToMinutes,
} from '../utils/wibTime';

interface WibSimulationModalProps {
  open: boolean;
  onClose: () => void;
}

export function WibSimulationModal({ open, onClose }: WibSimulationModalProps) {
  const {
    data,
    wibNow,
    simulatedWib,
    setSimulatedWib,
    resetSimulatedWib,
    canSimulateTime,
  } = useLms();

  const [dateInput, setDateInput] = useState(wibNow.dateStr);
  const [timeInput, setTimeInput] = useState(wibNow.hhmm);

  useEffect(() => {
    if (open) {
      setDateInput(simulatedWib?.dateStr ?? wibNow.dateStr);
      setTimeInput(simulatedWib?.hhmm ?? wibNow.hhmm);
    }
  }, [open, simulatedWib, wibNow.dateStr, wibNow.hhmm]);

  const openSessionPresets = useMemo(() => {
    const openSes = data.learningSessions.find((s) => s.status === 'open');
    if (!openSes) return null;
    const sch = data.schedules.find((sc) => sc.id === openSes.schedule_id);
    if (!sch) return null;
    const sub = data.subjects.find((s) => s.id === sch.subject_id);
    const openWib = getWibNow(new Date(openSes.teacher_checkin_at));
    const schStartMin = timeToMinutes(sch.start_time);
    const schEndMin = timeToMinutes(sch.end_time);

    const onTimeMin = Math.min(schEndMin, Math.max(schStartMin, openWib.minutesOfDay + 5));
    const lateMin = Math.min(schEndMin, Math.max(schStartMin, openWib.minutesOfDay + 20));
    const outsideMin = schStartMin >= 7 * 60 ? 6 * 60 : 20 * 60;

    return {
      session: openSes,
      schedule: sch,
      subjectName: sub?.name ?? 'Sesi KBM Aktif',
      openTimeLabel: formatTimeWib(openSes.teacher_checkin_at),
      onTimeHhmm: minutesToHhmm(onTimeMin),
      lateHhmm: minutesToHhmm(lateMin),
      outsideHhmm: minutesToHhmm(outsideMin),
    };
  }, [data.learningSessions, data.schedules, data.subjects]);

  if (!open || !canSimulateTime) return null;

  const selectedDayOfWeek = getWibNow(parseWibDateTime(dateInput, timeInput)).dayOfWeek;
  const realWib = getWibNow();

  const handleSelectWeekday = (day: 1 | 2 | 3 | 4 | 5 | 6 | 7) => {
    const mappedDate = getDateForDayOfWeekInWibWeek(dateInput, day);
    setDateInput(mappedDate);
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    setSimulatedWib(dateInput, timeInput);
    onClose();
  };

  const handleQuickPreset = (targetDate: string, targetHhmm: string) => {
    setSimulatedWib(targetDate, targetHhmm);
    onClose();
  };

  const handleReset = () => {
    resetSimulatedWib();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sim-wib-title"
    >
      <div className="bg-white w-full max-w-xl max-h-[90vh] rounded-2xl border border-violet-200/80 shadow-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-[#0F172A] text-white">
          <div className="flex items-center gap-3 min-w-0">
            <SlidersHorizontal className="w-5 h-5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="sim-wib-title" className="text-base font-bold tracking-tight truncate">
                Simulasi Jam &amp; Hari (Asia/Jakarta · WIB)
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Uji deteksi jadwal WIB, tombol Masuk Kelas &amp; Absen, serta status Terlambat (&gt;15 menit)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup simulasi jam WIB"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Status Waktu Saat Ini */}
          <div className="p-4 rounded-xl bg-[#F6F4FB] border border-violet-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#0F172A]">
                {simulatedWib ? 'Simulasi WIB Sedang Aktif' : 'Waktu Real-Time Asia/Jakarta (WIB)'}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600">
                Aktif: <strong className="text-[#1E3A8A]">{wibNow.formattedDate} · {wibNow.hhmm} WIB</strong>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                Waktu asli WIB: {realWib.formattedDate} · {realWib.hhmm} WIB
              </div>
            </div>

            {simulatedWib && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0F172A] hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Kembali Real-Time
              </button>
            )}
          </div>

          {/* Preset Cepat Uji Coba */}
          {openSessionPresets && (
            <section className="space-y-2.5">
              <div className="space-y-0.5">
                <h3 className="text-xs font-bold text-[#0F172A]">
                  Preset Cepat Uji Absensi ({openSessionPresets.subjectName} · {openSessionPresets.schedule.kelas})
                </h3>
                <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Sesi dibuka guru: {openSessionPresets.openTimeLabel} · Jadwal:{' '}
                  {openSessionPresets.schedule.start_time}–{openSessionPresets.schedule.end_time} WIB (
                  {formatDateId(openSessionPresets.session.session_date)})
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleQuickPreset(
                      openSessionPresets.session.session_date,
                      openSessionPresets.onTimeHhmm
                    )
                  }
                  className="text-left p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 transition-colors space-y-0.5"
                >
                  <div className="text-xs font-bold text-emerald-800">Uji Tepat Waktu</div>
                  <div className="text-[11px] font-mono tabular-nums text-emerald-700">
                    {openSessionPresets.onTimeHhmm} WIB (+5 mnt)
                  </div>
                  <div className="text-[11px] text-slate-600">Status → HADIR</div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleQuickPreset(
                      openSessionPresets.session.session_date,
                      openSessionPresets.lateHhmm
                    )
                  }
                  className="text-left p-3 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/80 transition-colors space-y-0.5"
                >
                  <div className="text-xs font-bold text-amber-900">Uji Terlambat</div>
                  <div className="text-[11px] font-mono tabular-nums text-amber-800">
                    {openSessionPresets.lateHhmm} WIB (+20 mnt)
                  </div>
                  <div className="text-[11px] text-slate-600">Status → TERLAMBAT</div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleQuickPreset(
                      openSessionPresets.session.session_date,
                      openSessionPresets.outsideHhmm
                    )
                  }
                  className="text-left p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors space-y-0.5"
                >
                  <div className="text-xs font-bold text-slate-800">Di Luar Jam KBM</div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-600">
                    {openSessionPresets.outsideHhmm} WIB
                  </div>
                  <div className="text-[11px] text-slate-500">Tampilkan Jadwal Berikut</div>
                </button>
              </div>
            </section>
          )}

          {/* Custom Day / Date / WIB Time Form */}
          <form onSubmit={handleApply} className="space-y-4 pt-2 border-t border-violet-100">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700">
                Pilih Hari (WIB)
              </span>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {([1, 2, 3, 4, 5, 6, 7] as const).map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => handleSelectWeekday(day)}
                    className={`py-2 px-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      selectedDayOfWeek === day
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#F6F4FB] text-slate-700 hover:bg-violet-100'
                    }`}
                  >
                    {DAY_NAMES_ID[day].slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="sim-wib-date" className="block text-xs font-medium text-slate-700 mb-1">
                  Tanggal Simulasi (WIB)
                </label>
                <input
                  id="sim-wib-date"
                  type="date"
                  required
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="sim-wib-time" className="block text-xs font-medium text-slate-700 mb-1">
                  Jam Simulasi (Asia/Jakarta · WIB)
                </label>
                <input
                  id="sim-wib-time"
                  type="time"
                  required
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-bold hover:bg-[#B45309] transition-colors"
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                Terapkan Simulasi WIB
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

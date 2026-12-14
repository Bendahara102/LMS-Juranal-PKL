import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Database,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { SchoolLogo } from './SchoolLogo';
import { formatDateId } from '../utils/wibTime';
import { SupabaseSetupModal } from './SupabaseSetupModal';
import { AppFooter } from './AppFooter';

export function LoginView() {
  const {
    data,
    connectionStatus,
    showDemoControls,
    loginDemoAsRole,
    loginWithEmail,
    toasts,
    dismissToast,
  } = useLms();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setSubmitting(true);
    const res = await loginWithEmail(email, password);
    if (!res.ok && res.error) {
      setLoginError(res.error);
    }
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-[#F6F4FB] flex flex-col lg:flex-row">
      {/* Left Institutional Brand Canvas */}
      <div className="lg:w-[46%] bg-[#0F172A] text-white px-6 py-10 sm:px-12 lg:px-14 lg:py-16 flex flex-col justify-between">
        <div className="space-y-8">
          <div className="flex items-center gap-4">
            <SchoolLogo
              src={data.schoolSettings.logo_url}
              schoolName={data.schoolSettings.school_name}
              sizeClass="w-14 h-14"
            />
            <div>
              <p className="text-xs font-medium text-[#F59E0B] tracking-wide">
                Portal Akademik &amp; Monitoring PKL
              </p>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                {data.schoolSettings.school_name}
              </h1>
            </div>
          </div>

          <div className="space-y-4 max-w-md pt-2">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight headline-balance text-white">
              KBM Daring &amp; E-Jurnal PKL Terpadu Selama 3 Bulan
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Absensi otomatis berbasis jam pelajaran Waktu Indonesia Barat (WIB), pengumpulan tugas daring, validasi jurnal harian DUDI, serta ekspor laporan resmi berkop surat sekolah.
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-6 pt-4 border-t border-slate-800 max-w-md">
            <div>
              <dt className="text-xs text-slate-400">Periode PKL Aktif</dt>
              <dd className="mt-1 text-sm font-semibold text-white font-mono tabular-nums">
                {formatDateId(data.schoolSettings.pkl_start_date)} –{' '}
                {formatDateId(data.schoolSettings.pkl_end_date)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Program Keahlian</dt>
              <dd className="mt-1 text-sm font-semibold text-white">
                TKJ &amp; Manajemen Perkantoran
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <span>{data.schoolSettings.address}</span>
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="inline-flex items-center gap-1.5 text-[#F59E0B] hover:text-amber-300 font-medium whitespace-nowrap shrink-0"
          >
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            {connectionStatus.connected
              ? 'Supabase Terhubung'
              : showDemoControls
              ? 'Mode Demo · Setup Supabase'
              : 'Pengaturan Database'}
          </button>
        </div>
      </div>

      {/* Right Portal Access & Instant Demo Switcher */}
      <main className="flex-1 flex items-center justify-center px-6 py-10 sm:px-12">
        <div className="w-full max-w-lg space-y-8">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Masuk ke Portal Sekolah
            </h2>
            <p className="text-sm text-slate-600">
              {showDemoControls
                ? 'Gunakan akun sekolah Anda atau uji langsung peran melalui Mode Demo di bawah.'
                : 'Masuk menggunakan akun email dan kata sandi resmi sekolah Anda.'}
            </p>
          </div>

          {/* Demo Role Direct Entry — automatically hidden on GitHub/production builds or live Supabase */}
          {showDemoControls && (
            <>
              <section className="space-y-3" aria-labelledby="demo-role-heading">
                <div className="flex items-center justify-between">
                  <h3 id="demo-role-heading" className="text-xs font-semibold text-slate-600">
                    Akses Cepat Mode Demo / Preview
                  </h3>
                  <span className="text-xs text-slate-500">Preview Sementara</span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => loginDemoAsRole('admin')}
                    className="group w-full text-left p-4 rounded-xl bg-white border border-violet-200/80 hover:border-[#1E3A8A] transition-colors flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-[#F59E0B] flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          Admin (Kurikulum / Pokja PKL)
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          Manajemen User, Jadwal, DUDI, Kop Surat &amp; Rekap Global
                        </div>
                      </div>
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-[#1E3A8A] shrink-0"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => loginDemoAsRole('guru', 'usr-guru-1')}
                    className="group w-full text-left p-4 rounded-xl bg-white border border-violet-200/80 hover:border-[#1E3A8A] transition-colors flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-[#1E3A8A] text-white flex items-center justify-center shrink-0">
                        <BookOpen className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          Guru Mapel &amp; Pembimbing PKL (Budi Santoso, S.Kom.)
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          Buka Sesi KBM WIB, Absensi &amp; Nilai, Validasi Jurnal PKL
                        </div>
                      </div>
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-[#1E3A8A] shrink-0"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => loginDemoAsRole('siswa', 'usr-siswa-1')}
                    className="group w-full text-left p-4 rounded-xl bg-white border border-violet-200/80 hover:border-[#D97706] transition-colors flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-[#D97706] text-white flex items-center justify-center shrink-0">
                        <UserCheck className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          Siswa PKL — Ahmad Rizki Pratama (XI TKJ 1)
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          Smart Classroom WIB, Absen Masuk, Jurnal Harian &amp; Cetak PDF
                        </div>
                      </div>
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-[#D97706] shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </section>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-violet-200" />
                <span className="px-3 text-xs text-slate-500">atau masuk dengan email</span>
                <div className="flex-grow border-t border-violet-200" />
              </div>
            </>
          )}

          <form
            onSubmit={handleSubmit}
            className="bg-white p-6 rounded-2xl border border-violet-200/80 space-y-4"
          >
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-700">
                Email Sekolah
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@smkmaarif1sa.sch.id"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-[#F6F4FB]/40 text-sm text-[#0F172A]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                Kata Sandi
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-[#F6F4FB]/40 text-sm text-[#0F172A]"
              />
            </div>

            {loginError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-slate-800 transition-colors disabled:opacity-60"
            >
              {submitting ? 'Memproses...' : 'Masuk Portal'}
            </button>
          </form>
          <AppFooter className="mt-4 rounded-xl border border-violet-200/70" />
        </div>
      </main>

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto px-3.5 py-2.5 rounded-xl shadow-lg border text-xs font-medium flex items-center justify-between gap-3 ${
                toast.type === 'error'
                  ? 'bg-rose-950 text-white border-rose-800'
                  : toast.type === 'info'
                  ? 'bg-[#0F172A] text-white border-slate-700'
                  : 'bg-[#0F172A] text-white border-[#D97706]/60'
              }`}
            >
              <span className="leading-snug">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Tutup notifikasi"
                className="text-slate-400 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <SupabaseSetupModal open={setupOpen} onClose={() => setSetupOpen(false)} />
    </div>
  );
}

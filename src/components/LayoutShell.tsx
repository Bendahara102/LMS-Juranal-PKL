import React, { useState } from 'react';
import {
  Clock,
  Database,
  LogOut,
  Menu,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { SchoolLogo } from './SchoolLogo';
import { formatDateId } from '../utils/wibTime';
import { SupabaseSetupModal } from './SupabaseSetupModal';
import { WibSimulationModal } from './WibSimulationModal';
import { AppFooter } from './AppFooter';

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface LayoutShellProps {
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  pageTitle: string;
  isStudentMobileFirst?: boolean;
  children: React.ReactNode;
}

export function LayoutShell({
  navItems,
  activeTab,
  onSelectTab,
  pageTitle,
  isStudentMobileFirst = false,
  children,
}: LayoutShellProps) {
  const {
    data,
    currentUser,
    wibNow,
    simulatedWib,
    canSimulateTime,
    showDemoControls,
    connectionStatus,
    loginDemoAsRole,
    logout,
    toasts,
    dismissToast,
  } = useLms();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [simOpen, setSimOpen] = useState(false);

  if (!currentUser) return null;

  const roleLabel =
    currentUser.role === 'admin'
      ? 'Admin Kurikulum / Pokja PKL'
      : currentUser.role === 'guru'
      ? 'Guru Mapel & Pembimbing PKL'
      : `Siswa PKL · ${currentUser.kelas ?? ''}`;

  const renderSidebarBody = () => (
    <div className="flex flex-col h-full bg-[#0F172A] text-white">
      {/* School Identity */}
      <div className="px-5 py-5 border-b border-slate-800/90 flex items-center gap-3">
        <SchoolLogo
          src={data.schoolSettings.logo_url}
          schoolName={data.schoolSettings.school_name}
          sizeClass="w-10 h-10"
        />
        <div className="min-w-0">
          <div className="text-[13px] font-bold tracking-tight leading-snug text-white line-clamp-2">
            {data.schoolSettings.school_name}
          </div>
          <div className="text-[11px] text-[#F59E0B] truncate mt-0.5">
            LMS &amp; E-Jurnal PKL 3 Bulan
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Navigasi utama">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setDrawerOpen(false);
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1E3A8A] text-white'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${active ? 'text-[#F59E0B]' : 'text-slate-400'}`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Period & Quick Demo Role Switch */}
      <div className="p-4 border-t border-slate-800/90 space-y-3">
        <div className="text-[11px] text-slate-400 space-y-0.5">
          <div>Periode PKL Aktif</div>
          <div className="text-xs text-slate-200 font-mono tabular-nums">
            {formatDateId(data.schoolSettings.pkl_start_date)} –{' '}
            {formatDateId(data.schoolSettings.pkl_end_date)}
          </div>
        </div>

        {/* Role Switcher for rapid testing in Demo/Preview only — hidden in GitHub/production & live Supabase */}
        {showDemoControls && (
          <div className="space-y-1.5">
            <div className="text-[11px] text-slate-400">Ganti Peran Demo</div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
              {(['admin', 'guru', 'siswa'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    loginDemoAsRole(
                      r,
                      r === 'guru' ? 'usr-guru-1' : r === 'siswa' ? 'usr-siswa-1' : undefined
                    );
                    setDrawerOpen(false);
                  }}
                  className={`py-1.5 rounded-md text-[11px] font-semibold capitalize transition-colors ${
                    currentUser.role === r
                      ? 'bg-[#D97706] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          Keluar Portal
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F4FB] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 shrink-0 sticky top-0 h-screen border-r border-slate-800">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Drawer (Admin/Guru & Student Profile Switch) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[82vw] h-full shadow-2xl z-10">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup menu navigasi"
              className="absolute top-4 right-3 z-20 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarBody()}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar (<= 56px on mobile to honor <=15% sticky surface cap with bottom nav) */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-violet-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="md:hidden min-h-[40px] min-w-[40px] -ml-1.5 flex items-center justify-center rounded-lg text-[#0F172A] hover:bg-[#F6F4FB]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-[#0F172A] truncate">
                {pageTitle}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate">
                {currentUser.full_name} · {roleLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Asia/Jakarta (WIB) Clock + Demo/Admin Time Simulation Trigger */}
            {canSimulateTime ? (
              <button
                type="button"
                onClick={() => setSimOpen(true)}
                aria-label="Simulasi Jam dan Hari WIB"
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                  simulatedWib
                    ? 'border-[#D97706] bg-amber-50 text-amber-950 hover:bg-amber-100'
                    : 'border-violet-200 bg-white text-[#0F172A] hover:bg-[#F6F4FB]'
                }`}
              >
                <SlidersHorizontal
                  className="w-3.5 h-3.5 text-[#D97706] shrink-0"
                  aria-hidden="true"
                />
                <span className="font-semibold">
                  {simulatedWib ? `Sim ${wibNow.hhmm} WIB` : `${wibNow.hhmm} WIB`}
                </span>
                <span className="hidden lg:inline font-sans text-slate-500">
                  · {wibNow.dayName} · Simulasi Jam/Hari
                </span>
              </button>
            ) : (
              <div
                className="hidden sm:flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#0F172A]"
                aria-label={`Waktu Indonesia Barat ${wibNow.timeStr}`}
              >
                <Clock className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
                <span className="font-semibold">{wibNow.timeStr} WIB</span>
                <span className="hidden lg:inline text-slate-400">· {wibNow.formattedDate}</span>
              </div>
            )}

            {/* Supabase / Demo Status Trigger */}
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-violet-200 bg-[#F6F4FB] hover:bg-violet-100/70 text-xs font-semibold text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
              aria-label="Status koneksi Supabase dan panduan setup"
            >
              <Database
                className={`w-3.5 h-3.5 ${
                  connectionStatus.connected ? 'text-emerald-600' : 'text-[#D97706]'
                }`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {connectionStatus.connected
                  ? 'Supabase'
                  : showDemoControls
                  ? 'Mode Demo'
                  : 'Database'}
              </span>
              <span className="sm:hidden">
                {connectionStatus.connected || !showDemoControls ? 'DB' : 'Demo'}
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-8">
          {children}
        </main>

        <AppFooter withMobileBottomOffset={isStudentMobileFirst} />
      </div>

      {/* Mobile-First Bottom Tab Bar for Student PKL */}
      {isStudentMobileFirst && (
        <nav
          aria-label="Navigasi bawah siswa PKL"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-violet-200/90 grid"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors ${
                  active ? 'text-[#1E3A8A]' : 'text-slate-500'
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${active ? 'text-[#D97706]' : 'text-slate-500'}`}
                />
                <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                  {item.shortLabel ?? item.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Single Compact Toast Notification */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-16 md:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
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
      <WibSimulationModal open={simOpen} onClose={() => setSimOpen(false)} />
    </div>
  );
}

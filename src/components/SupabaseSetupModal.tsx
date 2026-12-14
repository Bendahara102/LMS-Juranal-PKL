import { useState } from 'react';
import { Check, Copy, Database, RefreshCw, X } from 'lucide-react';
import { useLms } from '../context/LmsContext';
import { SUPABASE_SCHEMA_SQL } from '../lib/supabaseSchema';
import { isSupabaseConfigured } from '../lib/supabaseClient';

interface SupabaseSetupModalProps {
  open: boolean;
  onClose: () => void;
}

export function SupabaseSetupModal({ open, onClose }: SupabaseSetupModalProps) {
  const { connectionStatus, refreshConnectionStatus, notify } = useLms();
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [checking, setChecking] = useState(false);

  if (!open) return null;

  const envSnippet = `VITE_SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"\nVITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"`;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopiedSql(true);
      notify('Skema supabase_schema.sql berhasil disalin ke clipboard.');
      window.setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      notify('Gagal menyalin otomatis. Silakan blok teks SQL dan salin manual.', 'error');
    }
  };

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(envSnippet);
      setCopiedEnv(true);
      notify('Contoh variabel .env berhasil disalin.');
      window.setTimeout(() => setCopiedEnv(false), 2500);
    } catch {
      notify('Gagal menyalin variabel .env.', 'error');
    }
  };

  const handleTest = async () => {
    setChecking(true);
    const result = await refreshConnectionStatus();
    setChecking(false);
    notify(result.message, result.connected ? 'success' : 'info');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supabase-guide-title"
    >
      <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-2xl border border-violet-200/80 shadow-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-[#0F172A] text-white">
          <div className="flex items-center gap-3 min-w-0">
            <Database className="w-5 h-5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="supabase-guide-title"
                className="text-base font-semibold tracking-tight truncate"
              >
                Panduan Setup Supabase (PostgreSQL, Auth & Storage)
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Hubungkan database produksi SMK Ma&apos;arif 1 Sendang Agung atau uji koneksi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan setup Supabase"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Status Koneksi */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-[#F6F4FB] border border-violet-200/80">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <span>
                  Status Saat Ini:{' '}
                  {connectionStatus.connected
                    ? 'Terhubung ke Supabase'
                    : isSupabaseConfigured
                    ? 'Kredensial Terisi — Menunggu Skema/Akses'
                    : 'Mode Demo / Preview Aktif'}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {connectionStatus.message}
              </p>
            </div>
            <button
              type="button"
              onClick={handleTest}
              disabled={checking}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1E3A8A]/90 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {checking ? 'Menguji...' : 'Uji Koneksi Supabase'}
            </button>
          </div>

          {/* Langkah 1: Konfigurasi Environment */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                01. Konfigurasi Variabel Environment (.env)
              </h3>
              <button
                type="button"
                onClick={handleCopyEnv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedEnv ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedEnv ? 'Disalin' : 'Salin .env'}
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Buat proyek baru di Dashboard Supabase, lalu masukkan Project URL dan Anon Public Key ke file{' '}
              <code className="font-mono text-[#1E3A8A]">.env</code> (atau Secrets environment). Setiap kali aplikasi dibuka, data diambil langsung (GET) dari Supabase dan setiap tombol simpan mengirim data (POST) ke Supabase tanpa menggunakan <code className="font-mono">localStorage</code>.
            </p>
            <pre className="p-3.5 rounded-xl bg-[#0F172A] text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed">
              {envSnippet}
            </pre>
          </section>

          {/* Langkah 2: Skema SQL */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                02. Jalankan Skema Database & RLS (supabase_schema.sql)
              </h3>
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D97706] text-white text-xs font-semibold hover:bg-[#B45309] transition-colors whitespace-nowrap shrink-0"
              >
                {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSql ? 'SQL Tersalin' : 'Salin Seluruh SQL'}
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Buka menu <strong>SQL Editor</strong> di Supabase, tempel seluruh skrip di bawah ini untuk membuat 9 tabel inti (<code className="font-mono">profiles</code>, <code className="font-mono">dudi_partners</code>, <code className="font-mono">subjects</code>, <code className="font-mono">schedules</code>, <code className="font-mono">learning_sessions</code>, <code className="font-mono">student_attendances</code>, <code className="font-mono">task_submissions</code>, <code className="font-mono">pkl_journals</code>, <code className="font-mono">school_settings</code>), kebijakan Row Level Security (RLS), serta bucket Storage <code className="font-mono">pkl-uploads</code> untuk foto jurnal PKL dan lampiran materi/tugas.
            </p>
            <pre className="p-4 rounded-xl bg-[#0F172A] text-slate-200 font-mono text-[11.5px] max-h-72 overflow-auto leading-relaxed border border-slate-800">
              {SUPABASE_SCHEMA_SQL}
            </pre>
          </section>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-3.5 border-t border-violet-100 bg-[#F6F4FB]/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}

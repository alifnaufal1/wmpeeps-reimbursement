import React from 'react';
import {
  Database,
  LogOut,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';

interface SetupViewProps {
  mode: 'missing_env' | 'unregistered';
  userEmail: string;
  userName: string;
  isLoading: boolean;
  errorMessage: string | null;
  onRetryLoad: () => void;
  onLogout: () => void;
}

export const SetupView: React.FC<SetupViewProps> = ({
  mode,
  userEmail,
  userName,
  isLoading,
  errorMessage,
  onRetryLoad,
  onLogout,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 text-[#272422] flex flex-col">
      <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <span className="font-display text-base sm:text-lg font-bold text-[#0a172e] whitespace-nowrap">
            People Space
          </span>
          <span className="text-xs text-slate-400 hidden sm:inline">/</span>
          <span className="text-xs font-medium text-slate-600 truncate hidden sm:inline">
            {mode === 'missing_env'
              ? 'Konfigurasi Environment Supabase'
              : 'Verifikasi Akses Akun'}
          </span>
        </div>

        {userEmail && (
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-semibold text-[#0a172e]">{userName}</p>
              <p className="text-xs text-slate-500">{userEmail}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#272422] hover:bg-slate-50 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        {mode === 'missing_env' ? (
          <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white p-5 sm:p-8 space-y-5">
            <div className="flex items-start gap-3.5">
              <Database className="h-6 w-6 shrink-0 text-[#033367] mt-0.5" />
              <div className="space-y-1.5">
                <h1 className="font-display text-xl font-bold text-[#0a172e]">
                  Konfigurasi Supabase Belum Terpasang
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Pastikan file <span className="font-mono font-semibold">.env.local</span> di
                  project lokal Anda sudah berisi kredensial Supabase dan Google Drive API
                  sebelum menjalankan aplikasi.
                </p>
              </div>
            </div>

            <div className="rounded-md bg-[#0a172e] p-4 font-mono text-xs text-slate-100 overflow-x-auto leading-relaxed">
              <p>VITE_SUPABASE_URL=https://&lt;project-ref&gt;.supabase.co</p>
              <p>VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...</p>
              <p>SUPABASE_URL=https://&lt;project-ref&gt;.supabase.co</p>
              <p>SUPABASE_ANON_KEY=sb_publishable_...</p>
              <p>GOOGLE_DRIVE_CLIENT_ID=...</p>
              <p>GOOGLE_DRIVE_CLIENT_SECRET=...</p>
              <p>GOOGLE_DRIVE_REFRESH_TOKEN=...</p>
            </div>

            {errorMessage && (
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
                {errorMessage}
              </div>
            )}

            <div className="flex justify-end border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Muat Ulang Aplikasi</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-5 sm:p-8 space-y-5 sm:space-y-6">
            <div className="flex items-start gap-3.5">
              <ShieldAlert className="h-6 w-6 shrink-0 text-[#ef8423] mt-0.5" />
              <div className="space-y-1.5">
                <h1 className="font-display text-xl font-bold text-[#0a172e]">
                  Email Belum Terdaftar di Database Karyawan
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Akun Google{' '}
                  <span className="font-semibold text-[#0a172e]">{userEmail}</span> belum
                  terdaftar atau berstatus nonaktif di daftar karyawan{' '}
                  <strong>People Space</strong>.
                </p>
              </div>
            </div>

            <div className="rounded-md bg-[#fde7c2] px-4 py-3 text-xs text-[#272422] leading-relaxed">
              Hubungi Admin (<strong>Mbak Mia</strong> / <strong>Tim Finance</strong> /{' '}
              <strong>Super Admin</strong>) agar email Anda ditambahkan ke daftar karyawan
              melalui menu <strong>Pengaturan &amp; Whitelist</strong>.
            </div>

            {errorMessage && (
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
              <button
                type="button"
                onClick={onLogout}
                className="text-xs font-semibold text-[#033367] hover:underline"
              >
                Ganti Akun Google
              </button>
              <button
                type="button"
                onClick={onRetryLoad}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>Cek Ulang Akses</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

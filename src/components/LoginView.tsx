import React from 'react';
import { FileCheck2, LockKeyhole, ShieldCheck } from 'lucide-react';

interface LoginViewProps {
  onLogin: () => void;
  isLoggingIn: boolean;
  errorMessage: string | null;
  hasLinkedBackend: boolean;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onLogin,
  isLoggingIn,
  errorMessage,
  hasLinkedBackend,
}) => {
  return (
    <div className="min-h-screen bg-[#ffffff] text-[#272422] flex flex-col lg:flex-row">
      {/* Left Brand Anchor Column */}
      <div className="lg:w-[46%] bg-[#0a172e] text-white px-8 py-12 lg:px-14 lg:py-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-4 border-b border-white/15 pb-6">
            <span className="font-display text-2xl font-bold tracking-tight text-white">
              People Space
            </span>
            <span className="text-xs font-medium text-[#fde7c2]">
              Portal Reimbursement & Overtime
            </span>
          </div>

          <div className="mt-12 lg:mt-16 max-w-md space-y-6">
            <h1 className="font-display text-3xl lg:text-4xl font-bold leading-tight text-white [text-wrap:balance]">
              Pengajuan dan Persetujuan Reimbursement Terpusat
            </h1>
            <p className="text-sm lg:text-base leading-relaxed text-slate-300">
              Terhubung ke Google Spreadsheet perusahaan melalui backend Google Apps
              Script (<span className="font-mono text-[#fde7c2]">Kode.gs</span>) dengan
              verifikasi dua admin dan privasi penuh antar karyawan.
            </p>
          </div>
        </div>

        <div className="mt-12 space-y-5 border-t border-white/15 pt-8">
          <div className="flex items-start gap-3.5">
            <FileCheck2 className="h-5 w-5 shrink-0 text-[#ef8423] mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white">
                01. Unggah Bukti & Rincian Klaim
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Isi alasan, nominal, kategori, tanggal pengeluaran, dan lampirkan foto
                struk atau dokumen PDF.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#ef8423] mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white">
                02. Tinjauan & Persetujuan Admin
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Setiap pengajuan ditinjau melalui portal dengan keputusan akhir oleh
                Admin 1 (Mbak Mia) dan riwayat tersimpan rapi di Spreadsheet.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <LockKeyhole className="h-5 w-5 shrink-0 text-[#ef8423] mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white">
                03. Isolasi Ketat Riwayat Karyawan
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Karyawan tidak perlu akses ke file Spreadsheet induk dan hanya dapat
                mengakses riwayat pengajuan miliknya sendiri.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 lg:px-16 bg-white">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wide text-[#033367]">
              Masuk dengan Akun Google
            </p>
            <h2 className="font-display text-2xl font-bold text-[#0a172e]">
              Autentikasi Karyawan & Admin
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Gunakan email Google Anda yang sudah didaftarkan oleh Admin di tab Users
              Spreadsheet.
            </p>
          </div>

          {hasLinkedBackend && (
            <div className="rounded-md bg-[#fde7c2] px-4 py-3 text-xs text-[#272422]">
              Backend Apps Script perusahaan telah terdeteksi dari tautan. Masuk dengan
              akun Google Anda untuk membuka dashboard sesuai role.
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]"
            >
              {errorMessage}
            </div>
          )}

          <div className="pt-1">
            <button
              type="button"
              onClick={onLogin}
              disabled={isLoggingIn}
              className="gsi-material-button w-full"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn ? 'Menghubungkan akun...' : 'Sign in with Google'}
                </span>
              </div>
            </button>
          </div>

          <div className="border-t border-slate-200 pt-5 text-xs text-slate-500 leading-relaxed">
            Login Google hanya memverifikasi email dan nama akun Anda—tanpa meminta izin
            mengubah Google Drive pribadi Anda.
          </div>
        </div>
      </div>
    </div>
  );
};

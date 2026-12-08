import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { getEnvScriptUrl, isValidAppsScriptUrl } from '../services/googleWorkspace';
import { buildAppsScriptCode } from '../utils/appsScriptTemplate';

interface SetupViewProps {
  mode: 'needs_script_url' | 'unregistered';
  userEmail: string;
  userName: string;
  currentScriptUrl: string;
  isLoading: boolean;
  errorMessage: string | null;
  onConnectScriptUrl: (url: string) => void;
  onRetryLoad: () => void;
  onDisconnectScriptUrl: () => void;
  onLogout: () => void;
}

export const SetupView: React.FC<SetupViewProps> = ({
  mode,
  userEmail,
  userName,
  currentScriptUrl,
  isLoading,
  errorMessage,
  onConnectScriptUrl,
  onRetryLoad,
  onDisconnectScriptUrl,
  onLogout,
}) => {
  const [urlInput, setUrlInput] = useState(currentScriptUrl || '');
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const envScriptUrl = useMemo(() => getEnvScriptUrl(), []);
  const kodeGsText = useMemo(() => buildAppsScriptCode(), []);

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAppsScriptUrl(urlInput)) {
      setLocalError(
        'Masukkan URL Web App Google Apps Script yang valid (berawalan https://script.google.com/macros/s/ dan berakhiran /exec).'
      );
      return;
    }
    setLocalError(null);
    onConnectScriptUrl(urlInput.trim());
  };

  const handleCopyKode = async () => {
    await navigator.clipboard.writeText(kodeGsText);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleDownloadKode = () => {
    const blob = new Blob([kodeGsText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Kode.gs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-[#272422] flex flex-col">
      <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <span className="font-display text-base sm:text-lg font-bold text-[#0a172e] whitespace-nowrap">
            People Space
          </span>
          <span className="text-xs text-slate-400 hidden sm:inline">/</span>
          <span className="text-xs font-medium text-slate-600 truncate hidden sm:inline">
            {mode === 'needs_script_url'
              ? 'Koneksi Backend Kode.gs'
              : 'Verifikasi Whitelist'}
          </span>
        </div>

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
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        {mode === 'unregistered' ? (
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-5 sm:p-8 space-y-5 sm:space-y-6">
            <div className="flex items-start gap-3.5">
              <ShieldAlert className="h-6 w-6 shrink-0 text-[#ef8423] mt-0.5" />
              <div className="space-y-1.5">
                <h1 className="font-display text-xl font-bold text-[#0a172e]">
                  Email Belum Terdaftar di Tab Users
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Akun Google{' '}
                  <span className="font-semibold text-[#0a172e]">{userEmail}</span> belum
                  terdaftar pada tab <span className="font-mono text-xs">Users</span> di
                  Google Spreadsheet perusahaan.
                </p>
              </div>
            </div>

            <div className="rounded-md bg-[#fde7c2] px-4 py-3 text-xs text-[#272422] leading-relaxed">
              Hubungi Admin (<strong>Mbak Mia</strong> atau <strong>Mas Akbar</strong>)
              atau pemilik Spreadsheet agar email Anda ditambahkan ke tab{' '}
              <span className="font-mono">Users</span>.
            </div>

            {errorMessage && (
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onLogout}
                  className="text-xs font-semibold text-[#033367] hover:underline"
                >
                  Ganti Akun Google
                </button>
                <button
                  type="button"
                  onClick={onDisconnectScriptUrl}
                  className="text-xs font-semibold text-slate-500 hover:text-[#0a172e] hover:underline"
                >
                  Ganti URL Kode.gs / Setup Baru
                </button>
              </div>
              <button
                type="button"
                onClick={onRetryLoad}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Cek Ulang Akses</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-4xl rounded-lg border border-slate-200 bg-white p-5 sm:p-8 space-y-6 sm:space-y-7">
            <div className="space-y-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0a172e]">
                Hubungkan Backend Google Apps Script (Kode.gs)
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Dengan arsitektur <strong>Kode.gs</strong>, karyawan tidak memerlukan
                akses langsung ke Google Spreadsheet dan data antar-karyawan terisolasi
                sepenuhnya di sisi server Apps Script.
              </p>
            </div>

            {(errorMessage || localError) && (
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
                {localError || errorMessage}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
              {/* Step 1: Copy / Download Kode.gs */}
              <div className="lg:col-span-7 rounded-lg border border-slate-200 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[#033367]">
                    <Code2 className="h-4 w-4 shrink-0" />
                    <h2 className="text-sm font-bold">
                      Langkah 1: Pasang Kode.gs di Spreadsheet
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyKode}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#033367] hover:bg-slate-50"
                    >
                      {copiedCode ? (
                        <Check className="h-3 w-3 text-[#16A34A]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedCode ? 'Disalin' : 'Salin Kode.gs'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadKode}
                      className="inline-flex items-center gap-1 rounded bg-[#033367] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0a172e]"
                    >
                      <Download className="h-3 w-3" />
                      <span>Unduh</span>
                    </button>
                  </div>
                </div>

                <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 leading-relaxed">
                  <li>
                    Buka Google Spreadsheet Anda → menu{' '}
                    <strong>Extensions → Apps Script</strong>.
                  </li>
                  <li>
                    Tempel isi <strong>Kode.gs</strong> lalu klik Save.
                  </li>
                  <li>
                    Pilih fungsi <span className="font-mono font-semibold text-[#0a172e]">setupSpreadsheet</span> di toolbar atas → klik <strong>Run</strong> 1 kali (otomatis membuat tab <span className="font-mono">Reimbursements</span>, <span className="font-mono">Overtimes</span>, <span className="font-mono">Users</span>, <span className="font-mono">Config</span>, 2 Folder Drive, serta mengisi akun awal jika tab <span className="font-mono">Users</span> masih kosong).
                  </li>
                  <li>
                    Untuk bulking karyawan, Anda bisa langsung menempel daftar karyawan ke
                    tab <span className="font-mono font-semibold text-[#0a172e]">Users</span> di Spreadsheet atau lewat menu Pengaturan.
                  </li>
                  <li>
                    Klik <strong>Deploy → New deployment → Web app</strong>: pilih{' '}
                    <em>Execute as: Me</em> dan <em>Who has access: Anyone</em>.
                  </li>
                </ol>

                <div className="rounded-md bg-[#fde7c2] px-3.5 py-2.5 text-[11px] text-[#272422] leading-relaxed">
                  Agar semua akun Gmail karyawan bisa login tanpa Error 403, pastikan
                  status OAuth di Google Cloud Console (<em>Audience</em>) sudah diklik{' '}
                  <strong>Publish App</strong>.
                </div>
              </div>

              {/* Step 2: Paste Web App URL */}
              <form
                onSubmit={handleSubmitUrl}
                className="lg:col-span-5 rounded-lg border border-slate-200 p-5 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[#033367]">
                    <Link2 className="h-4 w-4" />
                    <h2 className="text-sm font-bold">
                      Langkah 2: Tempel URL Web App
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Salin URL Web App hasil deploy dari Google Apps Script (berakhiran{' '}
                    <span className="font-mono">/exec</span>) atau buka link undangan
                    dari Admin.
                  </p>
                  <div>
                    <label
                      htmlFor="script-url-input"
                      className="block text-xs font-semibold text-[#0a172e] mb-1"
                    >
                      URL Web App Kode.gs
                    </label>
                    <input
                      id="script-url-input"
                      type="url"
                      required
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  {envScriptUrl && envScriptUrl !== urlInput.trim() && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        setUrlInput(envScriptUrl);
                        setLocalError(null);
                        onConnectScriptUrl(envScriptUrl);
                      }}
                      className="w-full rounded-md border border-[#033367] bg-white px-4 py-2 text-xs font-semibold text-[#033367] transition-colors hover:bg-slate-50 disabled:opacity-60"
                    >
                      Gunakan URL Default Environment
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#ef8423] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#d97318] disabled:opacity-60"
                  >
                    {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>
                      {isLoading ? 'Menghubungkan ke Kode.gs...' : 'Hubungkan & Masuk Dashboard'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface LegalViewProps {
  page: 'privacy' | 'terms';
}

export const LegalView: React.FC<LegalViewProps> = ({ page }) => {
  const isPrivacy = page === 'privacy';

  const handleBack = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('page');
    window.location.href = url.toString();
  };

  return (
    <div className="min-h-screen bg-slate-50 text-[#272422]">
      <header className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between">
        <span className="font-display text-lg font-bold text-[#0a172e]">
          People Space
        </span>
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#033367] hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Aplikasi</span>
        </button>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-12">
        <div className="rounded-lg border border-slate-200 bg-white p-8 space-y-6">
          <div className="space-y-2 border-b border-slate-200 pb-5">
            <h1 className="font-display text-2xl font-bold text-[#0a172e]">
              {isPrivacy
                ? 'Kebijakan Privasi (Privacy Policy)'
                : 'Ketentuan Layanan (Terms of Service)'}
            </h1>
            <p className="text-xs text-slate-500">
              People Space — Portal Reimbursement &amp; Overtime Internal
            </p>
          </div>

          {isPrivacy ? (
            <div className="space-y-4 text-sm leading-relaxed text-[#272422]">
              <p>
                Aplikasi <strong>People Space</strong> digunakan secara
                internal untuk pengelolaan pengajuan dan persetujuan reimbursement
                serta overtime karyawan.
              </p>
              <p>
                <strong>Data yang Dikumpulkan:</strong> Aplikasi hanya meminta
                informasi identitas dasar Google Sign-In (alamat email dan nama tampilan)
                untuk memverifikasi hak akses Anda terhadap daftar pengguna perusahaan.
              </p>
              <p>
                <strong>Penyimpanan &amp; Isolasi Data:</strong> Seluruh data pengajuan
                disimpan di database terenkripsi (Supabase PostgreSQL dengan Row-Level
                Security) dan file bukti pengeluaran disimpan di Google Drive milik
                internal perusahaan melalui backend server resmi. Setiap karyawan hanya
                dapat mengakses riwayat pengajuan miliknya sendiri.
              </p>
              <p>
                <strong>Keamanan:</strong> Aplikasi tidak menjual, membagikan, atau
                memanfaatkan data pengguna untuk kepentingan pihak ketiga di luar
                operasional persetujuan reimbursement internal.
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-sm leading-relaxed text-[#272422]">
              <p>
                Portal <strong>People Space</strong> ditujukan khusus bagi
                karyawan dan admin yang terdaftar secara resmi pada daftar whitelist
                perusahaan.
              </p>
              <p>
                <strong>Pengajuan & Bukti:</strong> Karyawan wajib melampirkan alasan
                reimbursement, nominal yang akurat, serta bukti pengeluaran yang sah.
              </p>
              <p>
                <strong>Persetujuan Ganda:</strong> Setiap pengajuan memerlukan
                persetujuan dari dua admin yang ditunjuk sebelum dinyatakan disetujui
                penuh. Admin berhak meminta revisi apabila bukti belum sesuai.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

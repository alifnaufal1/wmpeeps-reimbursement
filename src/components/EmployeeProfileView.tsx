import React, { useEffect, useState } from 'react';
import { Loader2, Save, UserRound } from 'lucide-react';
import { WhitelistUser } from '../types/reimbursement';

interface EmployeeProfileViewProps {
  profile: WhitelistUser;
  isSaving: boolean;
  isReadOnly: boolean;
  onSave: (bankName: string, bankAccountNumber: string) => Promise<void>;
}

export const EmployeeProfileView: React.FC<EmployeeProfileViewProps> = ({
  profile,
  isSaving,
  isReadOnly,
  onSave,
}) => {
  const readOnlyTitle = isReadOnly
    ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
    : undefined;
  const [bankName, setBankName] = useState(profile.bankName || '');
  const [bankAccountNumber, setBankAccountNumber] = useState(
    profile.bankAccountNumber || ''
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setBankName(profile.bankName || '');
    setBankAccountNumber(profile.bankAccountNumber || '');
  }, [profile]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (Boolean(bankName.trim()) !== Boolean(bankAccountNumber.trim())) {
      setFormError('Nama bank dan nomor rekening harus diisi bersama-sama.');
      return;
    }
    setFormError(null);
    await onSave(bankName, bankAccountNumber);
  };

  return (
    <section className="max-w-3xl space-y-5">
      <div className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-md bg-[#fde7c2] p-2 text-[#033367]">
            <UserRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#0a172e]">
              Profil Karyawan
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Simpan rekening pencairan untuk disertakan otomatis pada pengajuan overtime baru.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 rounded-md bg-slate-50 p-4 text-xs sm:grid-cols-2">
          <div>
            <p className="text-slate-500">Nama</p>
            <p className="mt-1 font-semibold text-[#0a172e]">{profile.fullName}</p>
          </div>
          <div>
            <p className="text-slate-500">Email</p>
            <p className="mt-1 font-semibold text-[#0a172e]">{profile.email}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {formError && (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-bank-name" className="mb-1.5 block text-xs font-semibold text-[#0a172e]">
                Nama Bank
              </label>
              <input
                id="profile-bank-name"
                value={bankName}
                onChange={(event) => setBankName(event.target.value)}
                placeholder="Contoh: BCA"
                autoComplete="off"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#272422] focus:border-[#ef8423] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="profile-bank-account" className="mb-1.5 block text-xs font-semibold text-[#0a172e]">
                Nomor Rekening
              </label>
              <input
                id="profile-bank-account"
                value={bankAccountNumber}
                onChange={(event) => setBankAccountNumber(event.target.value)}
                placeholder="Contoh: 1234567890"
                autoComplete="off"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-[#0a172e] focus:border-[#ef8423] focus:outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={isSaving || isReadOnly}
            title={readOnlyTitle}
            className="inline-flex items-center gap-2 rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Simpan Profil
          </button>
        </form>
      </div>
    </section>
  );
};

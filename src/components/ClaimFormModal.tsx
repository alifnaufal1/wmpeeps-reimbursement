import React, { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import {
  ClaimFormPayload,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  ReimbursementClaim,
  WhitelistUser,
} from '../types/reimbursement';
import { formatRupiah, MAX_REIMBURSEMENT_AMOUNT } from '../utils/formatters';
import {
  formatFileSizeLabel,
  prepareUploadFile,
} from '../utils/fileCompression';
import { ConfirmModal } from './ConfirmModal';

interface ClaimFormModalProps {
  open: boolean;
  editingClaim: ReimbursementClaim | null;
  currentUserProfile: WhitelistUser | null;
  isSubmitting: boolean;
  isReadOnly: boolean;
  onClose: () => void;
  onSubmit: (payload: ClaimFormPayload, editingClaim: ReimbursementClaim | null) => Promise<void>;
}

export const ClaimFormModal: React.FC<ClaimFormModalProps> = ({
  open,
  editingClaim,
  currentUserProfile,
  isSubmitting,
  isReadOnly,
  onClose,
  onSubmit,
}) => {
  const readOnlyTitle = isReadOnly
    ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
    : undefined;
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [category, setCategory] = useState<ExpenseCategory>(EXPENSE_CATEGORIES[0]);
  const [amountInput, setAmountInput] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileSizeHint, setFileSizeHint] = useState<string | null>(null);
  const [isCompressingFile, setIsCompressingFile] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingClaim) {
      setExpenseDate(
        editingClaim.expenseDate || new Date().toISOString().slice(0, 10)
      );
      const matchedCategory = EXPENSE_CATEGORIES.includes(
        editingClaim.category as ExpenseCategory
      )
        ? (editingClaim.category as ExpenseCategory)
        : EXPENSE_CATEGORIES[0];
      setCategory(matchedCategory);
      setAmountInput(String(editingClaim.amount || ''));
      setBankName(editingClaim.bankName || currentUserProfile?.bankName || '');
      setBankAccountNumber(
        editingClaim.bankAccountNumber ||
        currentUserProfile?.bankAccountNumber ||
        ''
      );
      setReason(editingClaim.reason || '');
      setFile(null);
      setFileSizeHint(null);
      setIsCompressingFile(false);
      setLocalPreviewUrl(null);
      setFormError(null);
    } else {
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setCategory(EXPENSE_CATEGORIES[0]);
      setAmountInput('');
      setBankName(currentUserProfile?.bankName || '');
      setBankAccountNumber(currentUserProfile?.bankAccountNumber || '');
      setReason('');
      setFile(null);
      setFileSizeHint(null);
      setIsCompressingFile(false);
      setLocalPreviewUrl(null);
      setFormError(null);
    }
  }, [
    open,
    editingClaim,
    currentUserProfile?.bankName,
    currentUserProfile?.bankAccountNumber,
  ]);

  useEffect(() => {
    if (!file) {
      setLocalPreviewUrl(null);
      return;
    }
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setLocalPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setLocalPreviewUrl(null);
  }, [file]);

  if (!open) return null;

  const parsedAmount = Number(amountInput.replace(/[^\d]/g, '')) || 0;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    e.target.value = '';
    if (!selected) return;

    setFormError(null);
    setFileSizeHint(null);
    setIsCompressingFile(true);
    try {
      const prepared = await prepareUploadFile(selected);
      setFile(prepared.file);
      setFileSizeHint(
        prepared.compressed
          ? `Dikompres otomatis: ${formatFileSizeLabel(prepared.originalSize)} → ${formatFileSizeLabel(prepared.finalSize)}`
          : formatFileSizeLabel(prepared.finalSize)
      );
    } catch (err) {
      setFile(null);
      setFileSizeHint(null);
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses file bukti pengeluaran.'
      );
    } finally {
      setIsCompressingFile(false);
    }
  };

  const handleValidateAndAskConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseDate) {
      setFormError('Tanggal pengeluaran wajib diisi.');
      return;
    }
    if (parsedAmount <= 0) {
      setFormError('Nominal reimbursement harus lebih besar dari Rp 0.');
      return;
    }
    if (parsedAmount > MAX_REIMBURSEMENT_AMOUNT) {
      setFormError(
        `Nominal reimbursement maksimal ${formatRupiah(MAX_REIMBURSEMENT_AMOUNT)} per pengajuan.`
      );
      return;
    }
    if (!bankName.trim()) {
      setFormError('Nama bank wajib diisi.');
      return;
    }
    if (!bankAccountNumber.trim()) {
      setFormError('Nomor rekening wajib diisi.');
      return;
    }
    if (!reason.trim() || reason.trim().length < 5) {
      setFormError('Tuliskan detail reimbursement minimal 5 karakter.');
      return;
    }
    if (!editingClaim && !file) {
      setFormError('Bukti pengeluaran (gambar atau dokumen PDF) wajib diunggah.');
      return;
    }
    setFormError(null);
    setConfirmOpen(true);
  };

  const handleConfirmedSubmit = async () => {
    setConfirmOpen(false);
    await onSubmit(
      {
        expenseDate,
        category,
        amount: parsedAmount,
        bankName: bankName.trim(),
        bankAccountNumber: bankAccountNumber.trim(),
        reason: reason.trim(),
        file,
      },
      editingClaim
    );
  };

  const exceedsMaxAmount = parsedAmount > MAX_REIMBURSEMENT_AMOUNT;

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a172e]/55 p-2 sm:p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="claim-form-title"
      >
        <div className="w-full max-w-xl max-h-[95vh] sm:max-h-[92vh] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 sm:py-4 gap-3">
            <div>
              <h2
                id="claim-form-title"
                className="font-display text-base sm:text-lg font-bold text-[#0a172e]"
              >
                {editingClaim ? 'Edit Reimbursement' : 'Ajukan Reimbursement Baru'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {editingClaim
                  ? 'Perubahan hanya dapat disimpan selama pengajuan belum diproses oleh admin.'
                  : 'Lengkapi rincian pengeluaran, rekening tujuan, dan lampirkan bukti transaksi.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#272422] shrink-0"
              aria-label="Tutup form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleValidateAndAskConfirm} className="p-4 sm:p-6 space-y-5">
            {editingClaim && (
              <div className="rounded-md bg-[#fde7c2] px-4 py-3 text-xs text-[#272422] space-y-1.5">
                <p className="font-bold text-[#0a172e]">Pengajuan belum diproses.</p>
                <p className="text-[11px] text-slate-700 pt-1">
                  Pastikan perubahan sudah benar. Pengajuan yang sudah disetujui atau ditolak tidak dapat diedit.
                </p>
              </div>
            )}

            {formError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="expense-date"
                  className="block text-xs font-semibold text-[#0a172e] mb-1.5"
                >
                  Tanggal Pengeluaran
                </label>
                <input
                  id="expense-date"
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#272422] tabular-nums focus:border-[#ef8423] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="expense-category"
                  className="block text-xs font-semibold text-[#0a172e] mb-1.5"
                >
                  Kategori Pengeluaran
                </label>
                <select
                  id="expense-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#272422] focus:border-[#ef8423] focus:outline-none"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="expense-amount"
                  className="block text-xs font-semibold text-[#0a172e]"
                >
                  Nominal Reimbursement (IDR)
                </label>
                <span className="text-[11px] font-medium text-slate-500">
                  Maks. {formatRupiah(MAX_REIMBURSEMENT_AMOUNT)}
                </span>
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-500">
                  Rp
                </span>
                <input
                  id="expense-amount"
                  type="text"
                  inputMode="numeric"
                  required
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value.replace(/[^\d]/g, ''));
                    if (formError) setFormError(null);
                  }}
                  placeholder="150000"
                  className={`w-full rounded-md border pl-10 pr-3 py-2 text-sm font-mono tabular-nums focus:outline-none ${exceedsMaxAmount
                      ? 'border-[#DC2626] bg-red-50/40 text-[#DC2626] focus:border-[#DC2626]'
                      : 'border-slate-300 text-[#0a172e] focus:border-[#ef8423]'
                    }`}
                />
              </div>
              {exceedsMaxAmount ? (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                  Nominal melebihi batas maksimal{' '}
                  {formatRupiah(MAX_REIMBURSEMENT_AMOUNT)} per pengajuan.
                </p>
              ) : (
                parsedAmount > 0 && (
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Terbaca: {formatRupiah(parsedAmount)}
                  </p>
                )
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="bank-name"
                  className="block text-xs font-semibold text-[#0a172e] mb-1.5"
                >
                  Nama Bank
                </label>
                <input
                  id="bank-name"
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Contoh: BCA / Mandiri / BRI"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#272422] focus:border-[#ef8423] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="bank-account-number"
                  className="block text-xs font-semibold text-[#0a172e] mb-1.5"
                >
                  No. Rekening
                </label>
                <input
                  id="bank-account-number"
                  type="text"
                  inputMode="numeric"
                  required
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="Contoh: 1234567890"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-[#0a172e] focus:border-[#ef8423] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="expense-reason"
                className="block text-xs font-semibold text-[#0a172e] mb-1.5"
              >
                Detail Reimbursement
              </label>
              <textarea
                id="expense-reason"
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Biaya transportasi Grab & tol kunjungan klien PT Nusantara di Jakarta Selatan"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#272422] focus:border-[#ef8423] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1.5">
                Upload Bukti (Gambar / Dokumen PDF)
              </label>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-[#ef8423] hover:bg-[#fde7c2]/20">
                <Upload className="h-5 w-5 text-[#033367] mb-2" />
                <span className="text-xs font-semibold text-[#0a172e]">
                  {file
                    ? file.name
                    : editingClaim
                      ? `Ganti bukti (saat ini: ${editingClaim.receiptName})`
                      : 'Pilih foto struk atau dokumen PDF'}
                </span>
                <span className="text-[11px] text-slate-500 mt-1">
                  JPG, PNG, WebP, GIF, atau PDF — Maks. 4,5 MB (gambar &gt; 4,2 MB otomatis dikompres)
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,.pdf"
                  onChange={(e) => {
                    void handleFileChange(e);
                  }}
                  disabled={isCompressingFile || isSubmitting}
                  className="sr-only"
                />
              </label>

              {isCompressingFile && (
                <div className="mt-3 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-[#033367]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  <span>Mengompres gambar agar sesuai batas maksimal 4,5 MB...</span>
                </div>
              )}

              {file && (
                <div className="mt-3 flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {file.type.startsWith('image/') ? (
                      <ImageIcon className="h-4 w-4 shrink-0 text-[#033367]" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-[#ef8423]" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[#272422]">
                        {file.name}
                      </p>
                      {fileSizeHint && (
                        <p className="text-[11px] text-slate-500">{fileSizeHint}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      setFileSizeHint(null);
                    }}
                    className="text-xs font-medium text-[#DC2626] hover:underline shrink-0 ml-3"
                  >
                    Hapus
                  </button>
                </div>
              )}

              {localPreviewUrl && (
                <div className="mt-3 overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                  <img
                    src={localPreviewUrl}
                    alt="Pratinjau bukti pengeluaran"
                    className="max-h-52 w-full object-contain"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting || isCompressingFile}
                className="w-full sm:w-auto rounded-md border border-slate-300 bg-white px-4 py-2.5 sm:py-2 text-xs font-semibold text-[#272422] hover:bg-slate-50 whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="submit"
<<<<<<< HEAD
                disabled={isSubmitting || isCompressingFile || exceedsMaxAmount}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md bg-[#ef8423] px-5 py-2.5 sm:py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:opacity-60 whitespace-nowrap"
=======
                disabled={isSubmitting || exceedsMaxAmount || isReadOnly}
                title={readOnlyTitle}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md bg-[#ef8423] px-5 py-2.5 sm:py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
>>>>>>> 8a10923 (feat: maintenance mode)
              >
                {(isSubmitting || isCompressingFile) && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : editingClaim
                      ? 'Simpan Perubahan'
                      : 'Kirim Pengajuan'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title={editingClaim ? 'Konfirmasi Perubahan Reimbursement' : 'Konfirmasi Pengajuan Reimbursement'}
        description={editingClaim
          ? 'Pastikan perubahan rincian pengeluaran dan rekening sudah benar sebelum disimpan.'
          : 'Pastikan rincian pengeluaran, rekening pencairan, dan bukti pembayaran sudah benar sebelum dikirim.'}
        details={[
          { label: 'Tanggal Pengeluaran', value: expenseDate },
          { label: 'Kategori', value: category },
          { label: 'Nominal', value: formatRupiah(parsedAmount) },
          {
            label: 'Rekening Pencairan',
            value: `${bankName.trim()} · ${bankAccountNumber.trim()}`,
          },
          {
            label: 'File Bukti',
            value: file ? file.name : editingClaim?.receiptName || '-',
          },
        ]}
        confirmLabel={editingClaim ? 'Ya, Simpan Perubahan' : 'Ya, Kirim Pengajuan'}
        isLoading={isSubmitting}
        isConfirmDisabled={isReadOnly}
        confirmTitle={readOnlyTitle}
        onConfirm={handleConfirmedSubmit}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};

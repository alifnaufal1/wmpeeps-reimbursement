import React, { useEffect, useMemo, useState } from 'react';
import { Clock, FileText, Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import {
  OvertimeFormPayload,
  OvertimeRecord,
  WhitelistUser,
} from '../types/reimbursement';
import {
  calculateOvertimeDuration,
  formatDurationId,
  formatHoursDecimal,
} from '../utils/formatters';
import {
  formatFileSizeLabel,
  prepareUploadFile,
} from '../utils/fileCompression';
import { ConfirmModal } from './ConfirmModal';

interface OvertimeFormModalProps {
  open: boolean;
  currentUserProfile: WhitelistUser | null;
  editingOvertime: OvertimeRecord | null;
  hasOvertimeApprover?: boolean;
  isSubmitting: boolean;
  isReadOnly: boolean;
  onClose: () => void;
  onSubmit: (
    payload: OvertimeFormPayload,
    editingOvertime: OvertimeRecord | null
  ) => Promise<void>;
}

export const OvertimeFormModal: React.FC<OvertimeFormModalProps> = ({
  open,
  currentUserProfile,
  editingOvertime,
  hasOvertimeApprover = false,
  isSubmitting,
  isReadOnly,
  onClose,
  onSubmit,
}) => {
  const readOnlyTitle = isReadOnly
    ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
    : undefined;
  const [overtimeDate, setOvertimeDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('19:00');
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
    setOvertimeDate(
      editingOvertime?.overtimeDate || new Date().toISOString().slice(0, 10)
    );
    setStartTime(editingOvertime?.startTime || '17:00');
    setEndTime(editingOvertime?.endTime || '19:00');
    setBankName(
      editingOvertime?.bankName || currentUserProfile?.bankName || ''
    );
    setBankAccountNumber(
      editingOvertime?.bankAccountNumber ||
      currentUserProfile?.bankAccountNumber ||
      ''
    );
    setReason(editingOvertime?.reason || '');
    setFile(null);
    setFileSizeHint(null);
    setIsCompressingFile(false);
    setLocalPreviewUrl(null);
    setFormError(null);
    setConfirmOpen(false);
  }, [
    open,
    editingOvertime,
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

  const duration = useMemo(
    () => calculateOvertimeDuration(startTime, endTime),
    [startTime, endTime]
  );

  if (!open) return null;

  const supervisorEmail = (currentUserProfile?.supervisorEmail || '').trim();
  const hasSupervisor =
    hasOvertimeApprover ||
    Boolean(
      editingOvertime?.supervisorEmail &&
      editingOvertime.supervisorEmail.toLowerCase() !==
      (currentUserProfile?.email || '').toLowerCase()
    ) ||
    Boolean(
      supervisorEmail &&
      supervisorEmail.toLowerCase() !==
      (currentUserProfile?.email || '').toLowerCase()
    );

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
          : 'Gagal memproses file bukti overtime.'
      );
    } finally {
      setIsCompressingFile(false);
    }
  };

  const handleValidateAndAskConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasSupervisor) {
      setFormError(
        'Atasan langsung belum ditetapkan pada profil Anda. Hubungi Admin untuk mengatur Atasan Langsung sebelum mengajukan overtime.'
      );
      return;
    }
    if (!overtimeDate) {
      setFormError('Tanggal overtime wajib diisi.');
      return;
    }
    if (!startTime || !endTime || duration.isInvalidRange || duration.minutes <= 0) {
      setFormError(
        'Jam Selesai harus setelah Jam Mulai (tidak boleh sebelum atau sama dengan Jam Mulai).'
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
      setFormError(
        'Tuliskan alasan & detail pekerjaan lembur minimal 5 karakter.'
      );
      return;
    }
    setFormError(null);
    setConfirmOpen(true);
  };

  const handleConfirmedSubmit = async () => {
    setConfirmOpen(false);
    await onSubmit(
      {
        overtimeDate,
        startTime,
        endTime,
        bankName: bankName.trim(),
        bankAccountNumber: bankAccountNumber.trim(),
        reason: reason.trim(),
        file,
      },
      editingOvertime
    );
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a172e]/55 p-2 sm:p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="overtime-form-title"
      >
        <div className="w-full max-w-xl max-h-[95vh] sm:max-h-[92vh] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 sm:py-4 gap-3">
            <div>
              <h2
                id="overtime-form-title"
                className="font-display text-base sm:text-lg font-bold text-[#0a172e]"
              >
                {editingOvertime ? 'Edit Overtime' : 'Ajukan Overtime Harian'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {editingOvertime
                  ? 'Perubahan hanya dapat disimpan selama overtime belum diproses oleh atasan.'
                  : 'Catat tanggal, jam kerja lembur, detail pekerjaan, dan lampirkan bukti pendukung. Rekening diambil dari Profil Karyawan.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#272422] shrink-0"
              aria-label="Tutup form overtime"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleValidateAndAskConfirm} className="p-4 sm:p-6 space-y-5">
            {!hasSupervisor && (
              <div className="rounded-md border border-[#ef8423]/40 bg-[#fde7c2] px-4 py-3 text-xs text-[#272422] leading-relaxed">
                Atasan langsung Anda belum ditetapkan. Hubungi Admin untuk mengisi
                kolom <strong>Atasan (Overtime)</strong> di daftar karyawan sebelum
                mengajukan overtime.
              </div>
            )}

            {formError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="overtime-date"
                className="block text-xs font-semibold text-[#0a172e] mb-1.5"
              >
                Tanggal Overtime
              </label>
              <input
                id="overtime-date"
                type="date"
                required
                value={overtimeDate}
                onChange={(e) => setOvertimeDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#272422] tabular-nums focus:border-[#ef8423] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="overtime-start-time"
                  className="block text-xs font-semibold text-[#0a172e] mb-1.5"
                >
                  Jam Mulai
                </label>
                <input
                  id="overtime-start-time"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-[#0a172e] focus:border-[#ef8423] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="overtime-end-time"
                  className="block text-xs font-semibold text-[#0a172e] mb-1.5"
                >
                  Jam Selesai
                </label>
                <input
                  id="overtime-end-time"
                  type="time"
                  min={startTime}
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className={`w-full rounded-md border px-3 py-2 font-mono text-sm tabular-nums focus:outline-none ${duration.isInvalidRange
                    ? 'border-[#DC2626] bg-red-50/40 text-[#DC2626] focus:border-[#DC2626]'
                    : 'border-slate-300 text-[#0a172e] focus:border-[#ef8423]'
                    }`}
                />
              </div>
            </div>

            {duration.isInvalidRange && (
              <p className="text-xs font-medium text-[#DC2626] -mt-2">
                Jam Selesai tidak boleh sebelum atau sama dengan Jam Mulai.
              </p>
            )}

            <div
              className={`rounded-md border px-4 py-3 flex items-center justify-between gap-3 ${duration.isInvalidRange
                ? 'border-red-200 bg-red-50'
                : duration.minutes > 0
                  ? 'border-[#ef8423]/40 bg-[#fde7c2]/70'
                  : 'border-slate-200 bg-slate-50'
                }`}
            >
              <div className="flex items-center gap-2 text-xs text-[#272422]">
                <Clock
                  className={`h-4 w-4 shrink-0 ${duration.isInvalidRange ? 'text-[#DC2626]' : 'text-[#ef8423]'
                    }`}
                />
                <span>
                  {duration.isInvalidRange
                    ? 'Rentang jam overtime tidak valid'
                    : 'Durasi Terhitung Otomatis'}
                </span>
              </div>
              <span
                className={`font-mono text-sm font-bold tabular-nums whitespace-nowrap ${duration.isInvalidRange ? 'text-[#DC2626]' : 'text-[#0a172e]'
                  }`}
              >
                {duration.minutes > 0
                  ? `${formatDurationId(duration.minutes)} · ${formatHoursDecimal(duration.minutes)}`
                  : '0 menit'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="overtime-bank-name"
                  className="block text-xs font-semibold text-[#0a172e] mb-1.5"
                >
                  Nama Bank
                </label>
                <input
                  id="overtime-bank-name"
                  type="text"
                  required
                  value={bankName}
                  onChange={(event) => setBankName(event.target.value)}
                  placeholder="Contoh: BCA / Mandiri / BRI"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#272422] focus:border-[#ef8423] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="overtime-bank-account"
                  className="block text-xs font-semibold text-[#0a172e] mb-1.5"
                >
                  No. Rekening
                </label>
                <input
                  id="overtime-bank-account"
                  type="text"
                  inputMode="numeric"
                  required
                  value={bankAccountNumber}
                  onChange={(event) => setBankAccountNumber(event.target.value)}
                  placeholder="Contoh: 1234567890"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-[#0a172e] focus:border-[#ef8423] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="overtime-reason"
                className="block text-xs font-semibold text-[#0a172e] mb-1.5"
              >
                Alasan & Detail Pekerjaan Overtime
              </label>
              <textarea
                id="overtime-reason"
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Menyelesaikan rekap konten event & finalisasi materi kampanye cabang Bekasi"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#272422] focus:border-[#ef8423] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1.5">
                Upload Bukti Pendukung (Opsional)
              </label>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-[#ef8423] hover:bg-[#fde7c2]/20">
                <Upload className="h-5 w-5 text-[#033367] mb-2" />
                <span className="text-xs font-semibold text-[#0a172e]">
                  {file
                    ? file.name
                    : editingOvertime
                      ? `Ganti bukti (saat ini: ${editingOvertime.evidenceName || 'tidak ada lampiran'})`
                      : 'Pilih screenshot chat izin atasan atau bukti kerja (opsional)'}
                </span>
                <span className="text-[11px] text-slate-500 mt-1">
                  JPG, PNG, WebP, GIF, atau PDF — Opsional, Maks. 4,5 MB (gambar &gt; 4,2 MB otomatis dikompres)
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
                    alt="Pratinjau bukti overtime"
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
                disabled={

                  isSubmitting ||

                  isCompressingFile ||
                  duration.isInvalidRange ||

                  !hasSupervisor ||
                  isReadOnly
                }
                title={readOnlyTitle
                }
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-md bg-[#ef8423] px-5 py-2.5 sm:py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                {(isSubmitting || isCompressingFile) && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : editingOvertime
                      ? 'Simpan Perubahan'
                      : 'Kirim Overtime'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title={editingOvertime ? 'Konfirmasi Perubahan Overtime' : 'Konfirmasi Pengajuan Overtime'}
        description={editingOvertime
          ? 'Pastikan perubahan tanggal, jam, dan detail pekerjaan sudah sesuai sebelum disimpan.'
          : 'Pastikan tanggal, jam lembur, detail pekerjaan, rekening profil, dan bukti pendukung sudah sesuai sebelum dikirim.'}
        details={[
          { label: 'Tanggal Overtime', value: overtimeDate },
          { label: 'Jam Lembur', value: `${startTime} – ${endTime}` },
          {
            label: 'Total Durasi',
            value: `${formatDurationId(duration.minutes)} (${formatHoursDecimal(duration.minutes)})`,
          },
          {
            label: editingOvertime ? 'Rekening Overtime' : 'Rekening Profil',
            value:
              [bankName.trim(), bankAccountNumber.trim()]
                .filter(Boolean)
                .join(' · ') || 'Belum diisi',
          },
          { label: 'File Bukti', value: file?.name || 'Tidak ada lampiran' },
        ]}
        confirmLabel={editingOvertime ? 'Ya, Simpan Perubahan' : 'Ya, Kirim Overtime'}
        isLoading={isSubmitting}
        isConfirmDisabled={isReadOnly}
        confirmTitle={readOnlyTitle}
        onConfirm={handleConfirmedSubmit}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};

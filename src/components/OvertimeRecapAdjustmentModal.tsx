import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { OvertimeRecord } from '../types/reimbursement';
import {
  computeOvertimePay,
  formatDateId,
  formatDurationFromSeconds,
  formatOvertimeDuration,
  formatRupiah,
  getOvertimeSeconds,
  splitSecondsToHms,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';

export interface OvertimeRecapAdjustment {
  overtime: OvertimeRecord;
  approvedHours: number;
  note: string;
}

export interface OvertimeRecapAdjustmentResult {
  succeeded: number;
  failures: Array<{ overtimeId: string; message: string }>;
  notificationFailures: number;
}

interface AdjustmentDraft {
  overtime: OvertimeRecord;
  selected: boolean;
  hours: string;
  minutes: string;
  seconds: string;
  note: string;
}

function parseDurationParts(
  draft: Pick<AdjustmentDraft, 'hours' | 'minutes' | 'seconds'>
): { totalSeconds: number; hoursFloat: number } | null {
  const hours = Number(draft.hours);
  const minutes = Number(draft.minutes);
  const seconds = Number(draft.seconds);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    !Number.isInteger(seconds) ||
    hours < 0 ||
    hours > 24 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }
  const totalSeconds = hours * 3600 + minutes * 60 + seconds;
  if (totalSeconds <= 0 || totalSeconds > 24 * 3600) return null;
  return {
    totalSeconds,
    hoursFloat: Number((totalSeconds / 3600).toFixed(6)),
  };
}

interface OvertimeRecapAdjustmentModalProps {
  open: boolean;
  employeeName: string;
  records: OvertimeRecord[];
  overtimeUmpJakarta?: number;
  isReadOnly: boolean;
  onClose: () => void;
  onSubmit: (
    adjustments: OvertimeRecapAdjustment[]
  ) => Promise<OvertimeRecapAdjustmentResult>;
}

export const OvertimeRecapAdjustmentModal: React.FC<
  OvertimeRecapAdjustmentModalProps
> = ({
  open,
  employeeName,
  records,
  overtimeUmpJakarta,
  isReadOnly,
  onClose,
  onSubmit,
}) => {
  const readOnlyTitle = isReadOnly
    ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
    : undefined;
  const [drafts, setDrafts] = useState<AdjustmentDraft[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingAdjustments, setPendingAdjustments] = useState<
    OvertimeRecapAdjustment[]
  >([]);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDrafts(
      records.map((overtime) => {
        const parts = splitSecondsToHms(
          getOvertimeSeconds(overtime.durationHours, overtime.durationMinutes)
        );
        return {
          overtime,
          selected: false,
          hours: String(parts.hours),
          minutes: String(parts.minutes),
          seconds: String(parts.seconds),
          note: '',
        };
      })
    );
    setFormError(null);
    setPendingAdjustments([]);
    setIsConfirmOpen(false);
  }, [open, employeeName]);

  const currentTotalSeconds = useMemo(
    () =>
      drafts.reduce(
        (total, draft) =>
          total +
          getOvertimeSeconds(
            draft.overtime.durationHours,
            draft.overtime.durationMinutes
          ),
        0
      ),
    [drafts]
  );

  const proposedTotalSeconds = useMemo(
    () =>
      drafts.reduce((total, draft) => {
        if (!draft.selected) {
          return (
            total +
            getOvertimeSeconds(
              draft.overtime.durationHours,
              draft.overtime.durationMinutes
            )
          );
        }
        const parsed = parseDurationParts(draft);
        return total +
          (parsed
            ? parsed.totalSeconds
            : getOvertimeSeconds(
                draft.overtime.durationHours,
                draft.overtime.durationMinutes
              ));
      }, 0),
    [drafts]
  );

  const proposedPay = useMemo(
    () =>
      drafts.reduce((total, draft) => {
        const parsed = draft.selected ? parseDurationParts(draft) : null;
        const currentPay =
          typeof draft.overtime.totalBayaran === 'number' &&
          Number.isFinite(draft.overtime.totalBayaran)
            ? draft.overtime.totalBayaran
            : computeOvertimePay(
                draft.overtime.durationHours,
                overtimeUmpJakarta
              );
        return (
          total +
          (parsed
            ? computeOvertimePay(parsed.hoursFloat, overtimeUmpJakarta)
            : currentPay)
        );
      }, 0),
    [drafts, overtimeUmpJakarta]
  );

  const updateDraft = (
    overtimeId: string,
    patch: Partial<AdjustmentDraft>
  ) => {
    setDrafts((current) =>
      current.map((draft) =>
        draft.overtime.id === overtimeId ? { ...draft, ...patch } : draft
      )
    );
    setFormError(null);
  };

  const handleReview = () => {
    const selectedDrafts = drafts.filter((draft) => draft.selected);
    if (selectedDrafts.length === 0) {
      setFormError('Pilih minimal satu pengajuan yang ingin dikoreksi.');
      return;
    }

    const adjustments: OvertimeRecapAdjustment[] = [];
    for (const draft of selectedDrafts) {
      const parsed = parseDurationParts(draft);
      if (!parsed) {
        setFormError(
          `${draft.overtime.id}: isi jam, menit, dan detik dengan benar; durasi maksimal 24 jam dan minimal 1 detik.`
        );
        return;
      }
      if (
        parsed.totalSeconds >=
        getOvertimeSeconds(
          draft.overtime.durationHours,
          draft.overtime.durationMinutes
        )
      ) {
        setFormError(
          `${draft.overtime.id}: durasi koreksi harus lebih rendah dari durasi yang disetujui saat ini.`
        );
        return;
      }
      if (draft.note.trim().length < 4) {
        setFormError(
          `${draft.overtime.id}: alasan koreksi wajib diisi (minimal 4 karakter).`
        );
        return;
      }
      adjustments.push({
        overtime: draft.overtime,
        approvedHours: parsed.hoursFloat,
        note: draft.note.trim(),
      });
    }

    setPendingAdjustments(adjustments);
    setFormError(null);
    setIsConfirmOpen(true);
  };

  const handleConfirm = async () => {
    setIsSaving(true);
    setFormError(null);
    try {
      const result = await onSubmit(pendingAdjustments);
      if (result.succeeded > 0 && result.failures.length === 0) {
        onClose();
        return;
      }
      if (result.succeeded > 0) {
        const failedIds = new Set(
          result.failures.map((failure) => failure.overtimeId)
        );
        const updatesById = new Map(
          pendingAdjustments.map((adjustment) => [
            adjustment.overtime.id,
            adjustment,
          ])
        );
        setDrafts((current) =>
          current.map((draft) => {
            const adjustment = updatesById.get(draft.overtime.id);
            if (!adjustment) return draft;
            if (failedIds.has(draft.overtime.id)) {
              return { ...draft, selected: true };
            }
            const parts = splitSecondsToHms(
              Math.round(adjustment.approvedHours * 3600)
            );
            return {
              ...draft,
              selected: false,
              hours: String(parts.hours),
              minutes: String(parts.minutes),
              seconds: String(parts.seconds),
              note: '',
              overtime: {
                ...draft.overtime,
                durationHours: adjustment.approvedHours,
                durationMinutes:
                  Math.round(adjustment.approvedHours * 60 * 100) / 100,
                totalBayaran: computeOvertimePay(
                  adjustment.approvedHours,
                  overtimeUmpJakarta
                ),
              },
            };
          })
        );
        setFormError(
          result.failures
            .map(
              (failure) =>
                `${failure.overtimeId}: ${failure.message}`
            )
            .join('\n')
        );
        setPendingAdjustments([]);
        return;
      }
      const firstFailure = result.failures[0];
      setFormError(
        firstFailure
          ? `${firstFailure.overtimeId}: ${firstFailure.message}`
          : 'Tidak ada koreksi yang berhasil disimpan.'
      );
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Gagal menyimpan koreksi jam.'
      );
    } finally {
      setIsSaving(false);
      setIsConfirmOpen(false);
    }
  };

  if (!open) return null;

  const confirmationDetails = [
    {
      label: 'Total jam sebelum koreksi',
      value: formatDurationFromSeconds(currentTotalSeconds),
    },
    {
      label: 'Total jam setelah koreksi',
      value: formatDurationFromSeconds(proposedTotalSeconds),
    },
    ...pendingAdjustments.map(({ overtime, approvedHours, note }) => ({
      label: `${formatDateId(overtime.overtimeDate)} · ${overtime.id}`,
      value: `${formatOvertimeDuration(overtime.durationHours, overtime.durationMinutes)} → ${formatDurationFromSeconds(
        Math.round(approvedHours * 3600)
      )}. Alasan: ${note}`,
    })),
  ];

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a172e]/60 p-2 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="overtime-recap-adjustment-title"
      >
        <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6">
            <div>
              <h2
                id="overtime-recap-adjustment-title"
                className="text-sm font-semibold text-[#0a172e]"
              >
                Koreksi Total Jam · {employeeName}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Pilih pengajuan yang jamnya perlu dikurangi, lalu isi durasi
                final dan alasan untuk masing-masing. Total rekap dihitung ulang
                otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#272422] disabled:opacity-50"
              aria-label="Tutup koreksi total jam"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs sm:grid-cols-3 sm:px-6">
            <p>
              Total saat ini:{' '}
              <strong className="font-mono text-[#0a172e]">
                {formatDurationFromSeconds(currentTotalSeconds)}
              </strong>
            </p>
            <p>
              Total setelah koreksi:{' '}
              <strong className="font-mono text-[#033367]">
                {formatDurationFromSeconds(proposedTotalSeconds)}
              </strong>
            </p>
            <p>
              Estimasi bayaran baru:{' '}
              <strong className="font-mono text-[#033367]">
                {formatRupiah(proposedPay)}
              </strong>
            </p>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
            <p className="rounded-md border border-[#fed7aa] bg-[#fff7ed] px-3 py-2 text-[11px] leading-relaxed text-[#9a4d0b]">
              Alur rekap ini hanya untuk mengurangi jam. Setiap koreksi dicatat
              pada pengajuan terkait dan karyawan akan menerima pemberitahuan;
              durasi yang tidak dipilih tidak berubah.
            </p>

            {drafts.map((draft, index) => {
              const parsedDuration = parseDurationParts(draft);
              return (
                <section
                  key={draft.overtime.id}
                  className={`rounded-md border p-3 sm:p-4 ${
                    draft.selected
                      ? 'border-[#ef8423]/60 bg-[#fffaf4]'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <label className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={draft.selected}
                      disabled={isSaving}
                      onChange={(event) => {
                        updateDraft(draft.overtime.id, {
                          selected: event.target.checked,
                        });
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#033367]"
                      aria-label={`Pilih pengajuan ${draft.overtime.id} untuk dikoreksi`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-[#0a172e]">
                          {draft.overtime.id}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {formatDateId(draft.overtime.overtimeDate)}
                        </span>
                      </span>
                      <span className="mt-1 block text-[11px] text-slate-600">
                        Jam disetujui saat ini:{' '}
                        {formatOvertimeDuration(
                          draft.overtime.durationHours,
                          draft.overtime.durationMinutes
                        )}
                      </span>
                    </span>
                  </label>

                  {draft.selected && (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold text-[#0a172e]">
                          Durasi final
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            {
                              label: 'Jam',
                              value: draft.hours,
                              max: 24,
                              field: 'hours' as const,
                            },
                            {
                              label: 'Menit',
                              value: draft.minutes,
                              max: 59,
                              field: 'minutes' as const,
                            },
                            {
                              label: 'Detik',
                              value: draft.seconds,
                              max: 59,
                              field: 'seconds' as const,
                            },
                          ].map((part) => (
                            <div key={part.field}>
                              <label
                                htmlFor={`recap-${part.field}-${index}`}
                                className="mb-1 block text-[10px] font-medium text-slate-500"
                              >
                                {part.label}
                              </label>
                              <input
                                id={`recap-${part.field}-${index}`}
                                type="number"
                                min={0}
                                max={part.max}
                                step={1}
                                inputMode="numeric"
                                value={part.value}
                                disabled={isSaving}
                                onChange={(event) =>
                                  updateDraft(draft.overtime.id, {
                                    [part.field]: event.target.value,
                                  })
                                }
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 font-mono text-xs tabular-nums focus:border-[#ef8423] focus:outline-none"
                              />
                            </div>
                          ))}
                        </div>
                        <p className="text-[10px] text-slate-500">
                          Isi jam, menit, dan detik. Maksimal 24 jam.
                          {parsedDuration &&
                            ` Estimasi: ${formatRupiah(
                              computeOvertimePay(
                                parsedDuration.hoursFloat,
                                overtimeUmpJakarta
                              )
                            )}.`}
                        </p>
                      </div>
                      <div>
                        <label
                          htmlFor={`recap-adjustment-note-${index}`}
                          className="mb-1 block text-[11px] font-semibold text-[#0a172e]"
                        >
                          Alasan koreksi (wajib)
                        </label>
                        <textarea
                          id={`recap-adjustment-note-${index}`}
                          rows={3}
                          value={draft.note}
                          disabled={isSaving}
                          onChange={(event) =>
                            updateDraft(draft.overtime.id, {
                              note: event.target.value,
                            })
                          }
                          placeholder="Jelaskan dasar koreksi jam ini."
                          className="w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </section>
              );
            })}

            {formError && (
              <p role="alert" className="whitespace-pre-line rounded bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleReview}
              disabled={isSaving || drafts.length === 0 || isReadOnly}
              title={readOnlyTitle}
              className="rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Tinjau Koreksi
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={isConfirmOpen}
        title="Konfirmasi Koreksi Total Jam"
        description="Durasi pengajuan yang dipilih akan diperbarui satu per satu. Total dan estimasi bayaran direkap ulang, setiap karyawan terkait akan diberi tahu."
        details={confirmationDetails}
        confirmLabel={`Simpan ${pendingAdjustments.length} koreksi`}
        variant="success"
        isLoading={isSaving}
        isConfirmDisabled={isReadOnly}
        confirmTitle={readOnlyTitle}
        onConfirm={handleConfirm}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </>
  );
};

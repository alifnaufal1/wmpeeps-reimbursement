import React from 'react';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  details?: Array<{ label: string; value: string }>;
  children?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger' | 'success';
  isLoading?: boolean;
  isConfirmDisabled?: boolean;
  confirmTitle?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  details,
  children,
  confirmLabel,
  cancelLabel = 'Batal',
  variant = 'primary',
  isLoading = false,
  isConfirmDisabled = false,
  confirmTitle,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  const confirmBtnClass =
    variant === 'danger'
      ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
      : variant === 'success'
      ? 'bg-[#16A34A] hover:bg-[#15803D] text-white'
      : 'bg-[#ef8423] hover:bg-[#d97318] text-white';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a172e]/55 p-3 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-4 sm:px-6 py-3.5 sm:py-4 gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {variant === 'danger' ? (
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#DC2626]" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#033367]" />
            )}
            <h3
              id="confirm-modal-title"
              className="text-sm sm:text-base font-semibold text-[#0a172e]"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-[#272422] disabled:opacity-50 shrink-0"
            aria-label="Tutup dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 sm:px-6 py-4 sm:py-5 space-y-4">
          <p className="text-xs sm:text-sm leading-relaxed text-[#272422]">
            {description}
          </p>

          {details && details.length > 0 && (
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 sm:px-4 py-3 space-y-2">
              {details.map((item) => (
                <div
                  key={item.label}
                  className="flex items-baseline justify-between gap-4 text-xs"
                >
                  <span className="text-slate-500 shrink-0">{item.label}</span>
                  <span className="font-medium text-[#0a172e] text-right tabular-nums break-words">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {children}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 border-t border-slate-200 px-4 sm:px-6 py-3.5 sm:py-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="w-full sm:w-auto rounded-md border border-slate-300 bg-white px-4 py-2.5 sm:py-2 text-xs font-semibold text-[#272422] transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading || isConfirmDisabled}
            title={confirmTitle}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2.5 sm:py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap ${confirmBtnClass}`}
          >
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{isLoading ? 'Menyimpan...' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

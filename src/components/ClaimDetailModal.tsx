import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileDown,
  FileText,
  X,
  XCircle,
} from 'lucide-react';
import { fetchReceiptPreview } from '../services/googleWorkspace';
import { getVerifiedIdToken } from '../services/firebaseAuth';
import {
  ReimbursementClaim,
  ResolvedSessionRole,
  WhitelistUser,
} from '../types/reimbursement';
import { formatDateId, formatDateTimeId, formatRupiah } from '../utils/formatters';
import { downloadClaimPdf } from '../utils/pdfExport';
import { ConfirmModal } from './ConfirmModal';
import { AdminApprovalCell, OverallStatusText } from './StatusText';

interface ClaimDetailModalProps {
  claim: ReimbursementClaim | null;
  employeeProfile?: WhitelistUser | null;
  scriptUrl: string;
  role: ResolvedSessionRole;
  admin1Name: string;
  admin2Name: string;
  isUpdating: boolean;
  isReadOnly: boolean;
  onClose: () => void;
  onAdminDecision: (
    claim: ReimbursementClaim,
    adminSlot: 'admin_1' | 'admin_2',
    decision: 'APPROVED' | 'REJECTED',
    note: string
  ) => Promise<void>;
}

export const ClaimDetailModal: React.FC<ClaimDetailModalProps> = ({
  claim,
  employeeProfile,
  scriptUrl,
  role,
  admin1Name,
  admin2Name,
  isUpdating,
  isReadOnly,
  onClose,
  onAdminDecision,
}) => {
  const readOnlyTitle = isReadOnly
    ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
    : undefined;
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [rejectMode, setRejectMode] = useState(false);
  const [decisionNote, setDecisionNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [pendingDecision, setPendingDecision] = useState<
    'APPROVED' | 'REJECTED' | null
  >(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfDownloadError, setPdfDownloadError] = useState<string | null>(null);

  useEffect(() => {
    setRejectMode(false);
    setDecisionNote('');
    setNoteError(null);
    setPendingDecision(null);

    if (!claim?.id || !scriptUrl) {
      setPreviewUrl(null);
      return;
    }

    let revoked = false;
    let objectUrl: string | null = null;

    const loadPreview = async () => {
      const isImage = claim.receiptMime.startsWith('image/');
      const isPdf = claim.receiptMime === 'application/pdf';
      if (!isImage && !isPdf) {
        setPreviewUrl(null);
        return;
      }

      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const idToken = await getVerifiedIdToken();
        const res = await fetchReceiptPreview(scriptUrl, idToken, claim.id);
        if (!revoked) {
          if (!res.externalOnly && res.objectUrl) {
            objectUrl = res.objectUrl;
            setPreviewUrl(res.objectUrl);
          } else {
            setPreviewUrl(null);
          }
        }
      } catch (err) {
        if (!revoked) {
          setPreviewError(
            err instanceof Error
              ? err.message
              : 'Pratinjau langsung tidak tersedia.'
          );
        }
      } finally {
        if (!revoked) setPreviewLoading(false);
      }
    };

    loadPreview();

    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [claim, scriptUrl]);

  if (!claim) return null;

  const canActAsAdmin1 = role === 'admin_1';
  const canActAsAdmin2 = role === 'admin_2';
  const activeAdminSlot: 'admin_1' | 'admin_2' | null = canActAsAdmin1
    ? 'admin_1'
    : canActAsAdmin2
    ? 'admin_2'
    : null;

  const activeAdminName =
    activeAdminSlot === 'admin_1'
      ? admin1Name.toLowerCase() === 'tim finance'
        ? 'Admin Finance'
        : admin1Name
      : admin2Name;

  const myCurrentStatus =
    activeAdminSlot === 'admin_1'
      ? claim.statusAdmin1
      : activeAdminSlot === 'admin_2'
      ? claim.statusAdmin2
      : null;

  const handleTriggerApprove = () => {
    setRejectMode(false);
    setNoteError(null);
    setPendingDecision('APPROVED');
  };

  const handleTriggerReject = () => {
    if (!rejectMode) {
      setRejectMode(true);
      setNoteError(null);
      return;
    }
    if (!decisionNote.trim() || decisionNote.trim().length < 4) {
      setNoteError('Alasan penolakan wajib diisi.');
      return;
    }
    setNoteError(null);
    setPendingDecision('REJECTED');
  };

  const handleConfirmDecision = async () => {
    if (!activeAdminSlot || !pendingDecision) return;
    const dec = pendingDecision;
    setPendingDecision(null);
    await onAdminDecision(claim, activeAdminSlot, dec, decisionNote);
  };

  const isAdminViewer =
    role === 'super_admin' ||
    role === 'admin_1' ||
    role === 'admin_2' ||
    role === 'setup_owner';

  const isFinalizedByAdmin1 =
    claim.statusAdmin1 === 'APPROVED' || claim.statusAdmin1 === 'REJECTED';
  const isDecisionMadeByActiveAdmin =
    myCurrentStatus !== null && myCurrentStatus !== 'PENDING';
  const isWaitingForHrga =
    activeAdminSlot === 'admin_1' && claim.statusAdmin2 !== 'APPROVED';

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    setPdfDownloadError(null);
    try {
      await downloadClaimPdf({
        claim,
        employeeProfile: employeeProfile || null,
        scriptUrl,
      });
    } catch (error) {
      setPdfDownloadError(
        error instanceof Error
          ? error.message
          : 'Gagal mengunduh PDF reimbursement.'
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const isImage = claim.receiptMime.startsWith('image/');
  const isPdf = claim.receiptMime === 'application/pdf';

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a172e]/60 p-2 sm:p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
      >
        <div className="flex w-full max-w-4xl max-h-[95vh] sm:max-h-[92vh] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 sm:py-4 gap-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
              <span
                id="detail-modal-title"
                className="font-mono text-xs sm:text-sm font-semibold text-[#0a172e]"
              >
                {claim.id}
              </span>
              <span className="text-slate-300">/</span>
              <OverallStatusText status={claim.overallStatus} />
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {isAdminViewer && (
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isDownloadingPdf}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#033367] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {isDownloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}
                  </span>
                  <span className="sm:hidden">
                    {isDownloadingPdf ? '...' : 'PDF'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                disabled={isUpdating}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#272422]"
                aria-label="Tutup detail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {pdfDownloadError && (
            <p
              role="alert"
              className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 sm:px-6"
            >
              {pdfDownloadError}
            </p>
          )}

          {/* Body Split */}
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {/* Left Info & Approval Status */}
            <div className="lg:col-span-5 p-4 sm:p-6 space-y-5 sm:space-y-6">
              <div className="space-y-1">
                <p className="text-xs text-slate-500">Nominal Pengajuan</p>
                <p className="font-mono text-xl sm:text-2xl font-bold text-[#0a172e] tabular-nums">
                  {formatRupiah(claim.amount)}
                </p>
                <p className="text-xs text-slate-500">
                  {claim.category} · Tanggal nota {formatDateId(claim.expenseDate)}
                </p>
              </div>

              <div className="space-y-3 border-t border-slate-200 pt-4 text-xs">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Karyawan</span>
                  <span className="font-semibold text-[#0a172e] text-right">
                    {claim.employeeName}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Email</span>
                  <span className="text-[#272422] text-right break-all">
                    {claim.employeeEmail}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Diajukan</span>
                  <span className="text-[#272422] tabular-nums text-right">
                    {formatDateTimeId(claim.createdAt)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Rekening</span>
                  <span className="font-mono font-semibold text-[#0a172e] tabular-nums text-right">
                    {claim.bankName || claim.bankAccountNumber
                      ? [claim.bankName, claim.bankAccountNumber]
                          .filter(Boolean)
                          .join(' · ')
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold text-[#0a172e]">
                  Detail Reimbursement
                </p>
                <p className="text-sm leading-relaxed text-[#272422] whitespace-pre-wrap">
                  {claim.reason}
                </p>
              </div>

              {/* Dual Admin Approval Status */}
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold text-[#0a172e]">
                  Status Persetujuan
                </p>

                <div className="space-y-2.5">
                  <div className="rounded-md border border-slate-200 px-3.5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#033367]">
                        Admin Finance
                      </span>
                      <AdminApprovalCell
                        status={claim.statusAdmin1}
                        adminLabel="Admin Finance"
                      />
                    </div>
                    {claim.admin1Note && (
                      <p className="text-xs text-slate-600">
                        Catatan: {claim.admin1Note}
                      </p>
                    )}
                    {claim.admin1ActedAt && (
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeId(claim.admin1ActedAt)}
                      </p>
                    )}
                  </div>

                  <div className="rounded-md border border-slate-200 px-3.5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#033367]">
                        Admin HRGA ({admin2Name})
                      </span>
                      <AdminApprovalCell
                        status={claim.statusAdmin2}
                        adminLabel="Admin HRGA"
                      />
                    </div>
                    {claim.admin2Note && (
                      <p className="text-xs text-slate-600">
                        Catatan: {claim.admin2Note}
                      </p>
                    )}
                    {claim.admin2ActedAt && (
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeId(claim.admin2ActedAt)}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Admin Action Panel */}
              {activeAdminSlot && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <p className="text-xs font-semibold text-[#0a172e]">
                    Tindakan Anda ({activeAdminName})
                  </p>

                  {activeAdminSlot === 'admin_2' &&
                    !isFinalizedByAdmin1 &&
                    !isDecisionMadeByActiveAdmin && (
                      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
                        Admin HRGA memeriksa kelayakan klaim. Klaim yang disetujui diteruskan ke Finance; klaim yang ditolak tidak dapat diproses lebih lanjut.
                      </div>
                    )}

                  {activeAdminSlot === 'admin_2' &&
                  isFinalizedByAdmin1 ? (
                    <div className="rounded-md bg-[#fde7c2] px-3.5 py-2.5 text-xs text-[#272422] leading-relaxed">
                      Sudah diputuskan oleh Admin Finance (<strong>{claim.overallStatus}</strong>).
                    </div>
                  ) : isDecisionMadeByActiveAdmin ? (
                    <div className="rounded-md bg-[#fde7c2] px-3.5 py-2.5 text-xs text-[#272422] leading-relaxed">
                      Keputusan Admin {activeAdminSlot === 'admin_2' ? 'HRGA' : 'Finance'} sudah diberikan.
                    </div>
                  ) : isWaitingForHrga ? (
                    <div className="rounded-md bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 leading-relaxed">
                      Klaim belum dapat diproses Finance sebelum dinyatakan eligible oleh Admin HRGA.
                    </div>
                  ) : (
                    <>
                      {rejectMode && (
                        <div className="space-y-2 rounded-md bg-[#fde7c2] p-3">
                          <label
                            htmlFor="reject-note"
                            className="block text-xs font-semibold text-[#0a172e]"
                          >
                            Alasan Penolakan (wajib diisi)
                          </label>
                          <textarea
                            id="reject-note"
                            rows={2}
                            value={decisionNote}
                            onChange={(e) => setDecisionNote(e.target.value)}
                            disabled={isReadOnly}
                            title={readOnlyTitle}
                            placeholder="Contoh: Nominal tidak sesuai dengan struk terlampir."
                            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                          />
                          {noteError && (
                            <p className="text-xs text-[#DC2626]">{noteError}</p>
                          )}
                        </div>
                      )}

                      {!rejectMode && (
                        <div>
                          <label
                            htmlFor="optional-approve-note"
                            className="block text-[11px] text-slate-500 mb-1"
                          >
                            Catatan opsional
                          </label>
                          <input
                            id="optional-approve-note"
                            type="text"
                            value={decisionNote}
                            onChange={(e) => setDecisionNote(e.target.value)}
                            disabled={isReadOnly}
                            title={readOnlyTitle}
                            placeholder="Catatan persetujuan (opsional)"
                            className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                          />
                        </div>
                      )}

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleTriggerApprove}
                          disabled={isUpdating || isReadOnly}
                          title={readOnlyTitle}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleTriggerReject}
                          disabled={isUpdating || isReadOnly}
                          title={readOnlyTitle}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#DC2626] bg-white px-3 py-2 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>{rejectMode ? 'Kirim Penolakan' : 'Reject'}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right Receipt Preview */}
            <div className="lg:col-span-7 bg-slate-50 p-4 sm:p-6 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0a172e]">
                    Lampiran Bukti Pengeluaran
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {claim.receiptName}
                  </p>
                </div>
                {claim.receiptUrl && (
                  <a
                    href={claim.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#033367] hover:bg-slate-50 shrink-0 whitespace-nowrap"
                  >
                    <span>Buka di Drive</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div className="flex-1 min-h-[220px] sm:min-h-[340px] flex items-center justify-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                {previewLoading ? (
                  <div className="text-xs text-slate-500 p-6 text-center">
                    Memuat pratinjau dari Google Drive...
                  </div>
                ) : previewUrl && isImage ? (
                  <img
                    src={previewUrl}
                    alt={`Bukti reimbursement ${claim.id}`}
                    referrerPolicy="no-referrer"
                    className="max-h-[320px] sm:max-h-[480px] w-full object-contain"
                  />
                ) : previewUrl && isPdf ? (
                  <iframe
                    src={previewUrl}
                    title={`Dokumen bukti ${claim.id}`}
                    className="h-[320px] sm:h-[480px] w-full border-0"
                  />
                ) : (
                  <div className="p-6 sm:p-8 text-center space-y-3">
                    <FileText className="mx-auto h-10 w-10 text-[#033367]" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[#0a172e]">
                        {claim.receiptName}
                      </p>
                      <p className="text-xs text-slate-500 max-w-xs mx-auto">
                        {previewError ||
                          'Format dokumen ini dapat dibuka langsung melalui Google Drive.'}
                      </p>
                    </div>
                    {claim.receiptUrl && (
                      <a
                        href={claim.receiptUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#033367] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a172e]"
                      >
                        <span>Buka Dokumen</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={pendingDecision !== null}
        title={
          pendingDecision === 'APPROVED'
            ? `Konfirmasi Approve (${activeAdminName})`
            : `Konfirmasi Reject (${activeAdminName})`
        }
        description={
          pendingDecision === 'APPROVED'
            ? activeAdminSlot === 'admin_1'
              ? `Anda akan menyetujui klaim ini sebagai Admin Finance. Status klaim langsung menjadi Disetujui tanpa perlu menunggu Admin HRGA.`
              : `Anda akan menandai klaim ini disetujui oleh Admin HRGA. Status akhir tetap menunggu keputusan Admin Finance.`
            : activeAdminSlot === 'admin_1'
            ? `Anda akan menolak klaim ini sebagai Admin Finance. Klaim yang ditolak tidak dapat direvisi dan tetap tercatat di riwayat karyawan.`
            : `Anda akan menandai penolakan sebagai Admin HRGA. Status akhir tetap menunggu keputusan Admin Finance.`
        }
        details={[
          { label: 'ID Klaim', value: claim.id },
          { label: 'Karyawan', value: claim.employeeName },
          { label: 'Nominal', value: formatRupiah(claim.amount) },
          ...(decisionNote.trim()
            ? [{ label: 'Catatan', value: decisionNote.trim() }]
            : []),
        ]}
        confirmLabel={
          pendingDecision === 'APPROVED' ? 'Ya, Approve Klaim' : 'Ya, Reject Klaim'
        }
        variant={pendingDecision === 'APPROVED' ? 'success' : 'danger'}
        isLoading={isUpdating}
        isConfirmDisabled={isReadOnly}
        confirmTitle={readOnlyTitle}
        onConfirm={handleConfirmDecision}
        onCancel={() => setPendingDecision(null)}
      />
    </>
  );
};

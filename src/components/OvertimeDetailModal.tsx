import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileDown,
  FileText,
  X,
  XCircle,
} from 'lucide-react';
import { getVerifiedIdToken } from '../services/firebaseAuth';
import { fetchOvertimeEvidencePreview } from '../services/googleWorkspace';
import {
  OvertimeRecord,
  ResolvedSessionRole,
  WhitelistUser,
} from '../types/reimbursement';
import {
  computeOvertimePay,
  formatDateId,
  formatDateTimeId,
  formatDurationId,
  formatHoursDecimal,
  formatRupiah,
} from '../utils/formatters';
import { downloadOvertimePdf } from '../utils/pdfExport';
import { ConfirmModal } from './ConfirmModal';
import { AdminApprovalCell, OvertimeOverallStatusText } from './StatusText';

interface OvertimeDetailModalProps {
  overtime: OvertimeRecord | null;
  employeeProfile?: WhitelistUser | null;
  supervisorName?: string;
  currentUserEmail: string;
  scriptUrl: string;
  role: ResolvedSessionRole;
  isHrOvertime: boolean;
  hrName: string;
  overtimeUmpJakarta?: number;
  overtimePayPercent?: number;
  isUpdating: boolean;
  onClose: () => void;
  onOvertimeDecision: (
    overtime: OvertimeRecord,
    actorType: 'supervisor' | 'hr',
    decision: 'APPROVED' | 'REJECTED',
    note: string,
    approvedHours?: number
  ) => Promise<void>;
}

export const OvertimeDetailModal: React.FC<OvertimeDetailModalProps> = ({
  overtime,
  employeeProfile,
  supervisorName,
  currentUserEmail,
  scriptUrl,
  role,
  isHrOvertime,
  hrName,
  overtimeUmpJakarta,
  overtimePayPercent,
  isUpdating,
  onClose,
  onOvertimeDecision,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [rejectMode, setRejectMode] = useState(false);
  const [decisionNote, setDecisionNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [approvedHoursInput, setApprovedHoursInput] = useState('');
  const [hoursError, setHoursError] = useState<string | null>(null);
  const [pendingDecision, setPendingDecision] = useState<
    'APPROVED' | 'REJECTED' | null
  >(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  useEffect(() => {
    setRejectMode(false);
    setDecisionNote('');
    setNoteError(null);
    setApprovedHoursInput(
      overtime ? String(overtime.durationHours ?? '') : ''
    );
    setHoursError(null);
    setPendingDecision(null);

    if (
      !overtime?.id ||
      !scriptUrl ||
      (!overtime.evidenceFileId && !overtime.evidenceUrl)
    ) {
      setPreviewUrl(null);
      return;
    }

    let revoked = false;
    let objectUrl: string | null = null;

    const loadPreview = async () => {
      const isImage = overtime.evidenceMime.startsWith('image/');
      const isPdf = overtime.evidenceMime === 'application/pdf';
      if (!isImage && !isPdf) {
        setPreviewUrl(null);
        return;
      }

      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const idToken = await getVerifiedIdToken();
        const res = await fetchOvertimeEvidencePreview(
          scriptUrl,
          idToken,
          overtime.id
        );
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
  }, [overtime, scriptUrl]);

  if (!overtime) return null;

  const normalizedCurrent = currentUserEmail.toLowerCase().trim();
  const effectiveSupEmail = (
    overtime.supervisorEmail ||
    employeeProfile?.supervisorEmail ||
    ''
  )
    .toLowerCase()
    .trim();
  const hasSup = Boolean(
    effectiveSupEmail &&
      effectiveSupEmail !== overtime.employeeEmail.toLowerCase().trim()
  );
  const matchesSupervisor =
    Boolean(normalizedCurrent) &&
    hasSup &&
    effectiveSupEmail === normalizedCurrent;

  const isFinalized =
    overtime.overallStatus === 'Disetujui' ||
    overtime.overallStatus === 'Ditolak Atasan' ||
    overtime.overallStatus === 'Ditolak HR';

  const canActAsSupervisor =
    !isFinalized &&
    matchesSupervisor &&
    overtime.statusSupervisor === 'PENDING';

  const canActAsHr =
    !isFinalized &&
    isHrOvertime &&
    overtime.statusHr === 'PENDING' &&
    (!hasSup || overtime.statusSupervisor === 'PENDING');

  const activeActorType: 'supervisor' | 'hr' | null = canActAsSupervisor
    ? 'supervisor'
    : canActAsHr
    ? 'hr'
    : null;

  const activeActorLabel =
    activeActorType === 'supervisor' ? 'Atasan Langsung' : `HR (${hrName})`;

  const canDownloadPdf =
    isHrOvertime ||
    matchesSupervisor ||
    role === 'super_admin' ||
    role === 'admin_1' ||
    role === 'admin_2' ||
    role === 'setup_owner';

  const requestedHours =
    typeof overtime.requestedDurationHours === 'number' &&
    Number.isFinite(overtime.requestedDurationHours)
      ? overtime.requestedDurationHours
      : overtime.durationHours;

  const parseApprovedHours = (raw: string): number | null => {
    const normalized = raw.replace(',', '.').trim();
    if (!normalized) return null;
    const num = Number(normalized);
    if (!Number.isFinite(num) || num <= 0 || num > 24) return null;
    return Number(num.toFixed(2));
  };

  const parsedApprovedHours = parseApprovedHours(approvedHoursInput);
  const effectiveApprovedHours = parsedApprovedHours ?? overtime.durationHours;
  const effectiveApprovedMinutes = Math.round(effectiveApprovedHours * 60);
  const estimatedAdjustedPay = computeOvertimePay(
    effectiveApprovedHours,
    overtimeUmpJakarta,
    overtimePayPercent
  );
  const isHoursAdjustedInForm =
    parsedApprovedHours !== null &&
    Math.abs(parsedApprovedHours - requestedHours) >= 0.01;

  const handleTriggerApprove = () => {
    setRejectMode(false);
    setNoteError(null);
    const parsed = parseApprovedHours(approvedHoursInput);
    if (parsed === null) {
      setHoursError(
        'Masukkan jumlah jam disetujui yang valid (lebih dari 0 dan maksimal 24 jam).'
      );
      return;
    }
    setHoursError(null);
    setPendingDecision('APPROVED');
  };

  const handleTriggerReject = () => {
    if (!rejectMode) {
      setRejectMode(true);
      setNoteError(null);
      setHoursError(null);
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
    if (!activeActorType || !pendingDecision) return;
    const dec = pendingDecision;
    const approvedHoursToSend =
      dec === 'APPROVED'
        ? parseApprovedHours(approvedHoursInput) ?? overtime.durationHours
        : undefined;
    setPendingDecision(null);
    await onOvertimeDecision(
      overtime,
      activeActorType,
      dec,
      decisionNote,
      approvedHoursToSend
    );
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      await downloadOvertimePdf({
        overtime,
        employeeProfile: employeeProfile || null,
        supervisorName,
        hrName,
        scriptUrl,
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const isImage = overtime.evidenceMime.startsWith('image/');
  const isPdf = overtime.evidenceMime === 'application/pdf';

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a172e]/60 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="overtime-detail-title"
      >
        <div className="flex w-full max-w-4xl max-h-[92vh] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span
                id="overtime-detail-title"
                className="font-mono text-sm font-semibold text-[#0a172e]"
              >
                {overtime.id}
              </span>
              <span className="text-slate-300">/</span>
              <OvertimeOverallStatusText status={overtime.overallStatus} />
            </div>
            <div className="flex items-center gap-2">
              {canDownloadPdf && (
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isDownloadingPdf}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#033367] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>{isDownloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                disabled={isUpdating}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#272422]"
                aria-label="Tutup detail overtime"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="lg:col-span-5 p-6 space-y-6">
              <div className="space-y-1">
                <p className="text-xs text-slate-500">Durasi Overtime</p>
                <p className="font-mono text-2xl font-bold text-[#0a172e] tabular-nums">
                  {formatDurationId(overtime.durationMinutes)}
                </p>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {formatHoursDecimal(overtime.durationMinutes)} ·{' '}
                  {formatDateId(overtime.overtimeDate)} ({overtime.startTime} –{' '}
                  {overtime.endTime})
                </p>
                {typeof overtime.requestedDurationHours === 'number' &&
                  Math.abs(
                    overtime.requestedDurationHours - overtime.durationHours
                  ) >= 0.01 && (
                    <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                      Diajukan awal: {overtime.requestedDurationHours.toFixed(2)} jam
                    </p>
                  )}
              </div>

              <div className="space-y-3 border-t border-slate-200 pt-4 text-xs">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Estimasi Bayaran</span>
                  <span className="font-mono font-bold text-[#033367] tabular-nums text-right">
                    {formatRupiah(
                      typeof overtime.totalBayaran === 'number'
                        ? overtime.totalBayaran
                        : computeOvertimePay(
                            overtime.durationHours,
                            overtimeUmpJakarta,
                            overtimePayPercent
                          )
                    )}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Karyawan</span>
                  <span className="font-semibold text-[#0a172e] text-right">
                    {employeeProfile?.fullName || overtime.employeeName}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Email</span>
                  <span className="text-[#272422] text-right break-all">
                    {overtime.employeeEmail}
                  </span>
                </div>
                {employeeProfile &&
                  (employeeProfile.organization || employeeProfile.branchName) && (
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">Divisi / Cabang</span>
                      <span className="text-[#272422] text-right">
                        {[
                          employeeProfile.jobPosition,
                          employeeProfile.organization,
                          employeeProfile.branchName,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  )}
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Atasan Langsung</span>
                  <span className="text-[#272422] text-right break-all">
                    {supervisorName || overtime.supervisorEmail || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Diajukan</span>
                  <span className="text-[#272422] tabular-nums text-right">
                    {formatDateTimeId(overtime.createdAt)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold text-[#0a172e]">
                  Detail Overtime
                </p>
                <p className="text-sm leading-relaxed text-[#272422] whitespace-pre-wrap">
                  {overtime.reason}
                </p>
              </div>

              {/* 2-Stage Approval Status */}
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold text-[#0a172e]">
                  Status Persetujuan
                </p>

                <div className="space-y-2.5">
                  <div className="rounded-md border border-slate-200 px-3.5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#033367]">
                        1. Atasan ({supervisorName || overtime.supervisorEmail || 'Tidak ditetapkan'})
                      </span>
                      <AdminApprovalCell
                        status={overtime.statusSupervisor}
                        adminLabel="Atasan Langsung"
                      />
                    </div>
                    {overtime.supervisorNote && (
                      <p className="text-xs text-slate-600">
                        Catatan: {overtime.supervisorNote}
                      </p>
                    )}
                    {overtime.supervisorActedAt && (
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeId(overtime.supervisorActedAt)}
                      </p>
                    )}
                  </div>

                  <div className="rounded-md border border-slate-200 px-3.5 py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#033367]">
                        2. HR ({hrName})
                      </span>
                      <AdminApprovalCell
                        status={overtime.statusHr}
                        adminLabel={hrName}
                      />
                    </div>
                    {overtime.hrNote && (
                      <p className="text-xs text-slate-600">
                        Catatan: {overtime.hrNote}
                      </p>
                    )}
                    {overtime.hrActedAt && (
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeId(overtime.hrActedAt)}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Panel */}
              {activeActorType && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <p className="text-xs font-semibold text-[#0a172e]">
                    Tindakan Anda ({activeActorLabel})
                  </p>

                  {rejectMode && (
                    <div className="space-y-2 rounded-md bg-[#fde7c2] p-3">
                      <label
                        htmlFor="overtime-reject-note"
                        className="block text-xs font-semibold text-[#0a172e]"
                      >
                        Alasan Penolakan (wajib diisi)
                      </label>
                      <textarea
                        id="overtime-reject-note"
                        rows={2}
                        value={decisionNote}
                        onChange={(e) => setDecisionNote(e.target.value)}
                        placeholder="Contoh: Jam lembur belum sesuai persetujuan sebelumnya."
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                      />
                      {noteError && (
                        <p className="text-xs text-[#DC2626]">{noteError}</p>
                      )}
                    </div>
                  )}

                  {!rejectMode && (
                    <div className="space-y-3">
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="overtime-approved-hours"
                            className="block text-xs font-semibold text-[#0a172e]"
                          >
                            Jumlah Jam Disetujui (Jam)
                          </label>
                          {isHoursAdjustedInForm && (
                            <button
                              type="button"
                              onClick={() => {
                                setApprovedHoursInput(String(requestedHours));
                                setHoursError(null);
                              }}
                              className="text-[11px] font-semibold text-[#033367] hover:underline whitespace-nowrap"
                            >
                              Reset ({requestedHours.toFixed(2)} jam)
                            </button>
                          )}
                        </div>
                        <input
                          id="overtime-approved-hours"
                          type="number"
                          min="0.01"
                          max="24"
                          step="any"
                          inputMode="decimal"
                          value={approvedHoursInput}
                          onChange={(e) => {
                            setApprovedHoursInput(e.target.value);
                            if (hoursError) setHoursError(null);
                          }}
                          placeholder="Contoh: 2 atau 1.5"
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="font-mono tabular-nums">
                            Diajukan: {requestedHours.toFixed(2)} jam
                          </span>
                          <span className="font-mono font-semibold text-[#033367] tabular-nums">
                            Bayaran:{' '}
                            {parsedApprovedHours !== null
                              ? formatRupiah(estimatedAdjustedPay)
                              : '-'}
                          </span>
                        </div>
                        {hoursError && (
                          <p className="text-xs text-[#DC2626]">{hoursError}</p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="overtime-approve-note"
                          className="block text-[11px] text-slate-500 mb-1"
                        >
                          Catatan opsional
                        </label>
                        <input
                          id="overtime-approve-note"
                          type="text"
                          value={decisionNote}
                          onChange={(e) => setDecisionNote(e.target.value)}
                          placeholder="Catatan persetujuan (opsional)"
                          className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleTriggerApprove}
                      disabled={isUpdating}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#15803D] disabled:opacity-50 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Approve</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleTriggerReject}
                      disabled={isUpdating}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#DC2626] bg-white px-3 py-2 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-red-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>{rejectMode ? 'Kirim Penolakan' : 'Reject'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right Evidence Preview */}
            <div className="lg:col-span-7 bg-slate-50 p-6 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0a172e]">
                    Lampiran Bukti Overtime
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {overtime.evidenceName || 'Tidak ada lampiran'}
                  </p>
                </div>
                {overtime.evidenceUrl && (
                  <a
                    href={overtime.evidenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#033367] hover:bg-slate-50 shrink-0 whitespace-nowrap"
                  >
                    <span>Buka di Drive</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div className="flex-1 min-h-[340px] flex items-center justify-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                {previewLoading ? (
                  <div className="text-xs text-slate-500">
                    Memuat pratinjau dari Google Drive...
                  </div>
                ) : previewUrl && isImage ? (
                  <img
                    src={previewUrl}
                    alt={`Bukti overtime ${overtime.id}`}
                    referrerPolicy="no-referrer"
                    className="max-h-[480px] w-full object-contain"
                  />
                ) : previewUrl && isPdf ? (
                  <iframe
                    src={previewUrl}
                    title={`Dokumen bukti overtime ${overtime.id}`}
                    className="h-[480px] w-full border-0"
                  />
                ) : (
                  <div className="p-8 text-center space-y-3">
                    <FileText className="mx-auto h-10 w-10 text-[#033367]" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[#0a172e]">
                        {overtime.evidenceName || 'Tidak ada lampiran bukti'}
                      </p>
                      <p className="text-xs text-slate-500 max-w-xs mx-auto">
                        {!overtime.evidenceFileId && !overtime.evidenceUrl
                          ? 'Pengajuan overtime ini dikirim tanpa lampiran bukti.'
                          : previewError ||
                            'Format dokumen ini dapat dibuka langsung melalui Google Drive.'}
                      </p>
                    </div>
                    {overtime.evidenceUrl && (
                      <a
                        href={overtime.evidenceUrl}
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
            ? `Konfirmasi Approve (${activeActorLabel})`
            : `Konfirmasi Reject (${activeActorLabel})`
        }
        description={
          pendingDecision === 'APPROVED'
            ? activeActorType === 'supervisor'
              ? 'Anda akan menyetujui overtime ini sebagai Atasan Langsung. Status akhir pengajuan menjadi Disetujui.'
              : hasSup
              ? `Anda akan menyetujui overtime ini lebih awal sebagai HR. Keputusan akhir tetap menunggu Atasan Langsung (${supervisorName || effectiveSupEmail}).`
              : 'Anda akan menyetujui overtime ini sebagai HR. Status akhir pengajuan menjadi Disetujui.'
            : activeActorType === 'hr' && hasSup
            ? `Anda akan mencatat penolakan HR terlebih dahulu. Keputusan akhir tetap berada di Atasan Langsung (${supervisorName || effectiveSupEmail}).`
            : `Anda akan menolak pengajuan overtime ini sebagai ${activeActorLabel}. Pengajuan yang ditolak bersifat final dan tercatat di riwayat karyawan.`
        }
        details={[
          { label: 'ID Overtime', value: overtime.id },
          { label: 'Karyawan', value: overtime.employeeName },
          ...(pendingDecision === 'APPROVED' && isHoursAdjustedInForm
            ? [
                {
                  label: 'Jam Diajukan',
                  value: `${requestedHours.toFixed(2)} jam`,
                },
              ]
            : []),
          {
            label:
              pendingDecision === 'APPROVED' ? 'Jam Disetujui' : 'Durasi',
            value:
              pendingDecision === 'APPROVED'
                ? `${formatDurationId(effectiveApprovedMinutes)} (${effectiveApprovedHours.toFixed(2)} jam)`
                : `${formatDurationId(overtime.durationMinutes)} (${formatHoursDecimal(overtime.durationMinutes)})`,
          },
          ...(pendingDecision === 'APPROVED'
            ? [
                {
                  label: 'Estimasi Bayaran',
                  value: formatRupiah(estimatedAdjustedPay),
                },
              ]
            : []),
          ...(decisionNote.trim()
            ? [{ label: 'Catatan', value: decisionNote.trim() }]
            : []),
        ]}
        confirmLabel={
          pendingDecision === 'APPROVED'
            ? 'Ya, Approve Overtime'
            : 'Ya, Reject Overtime'
        }
        variant={pendingDecision === 'APPROVED' ? 'success' : 'danger'}
        isLoading={isUpdating}
        onConfirm={handleConfirmDecision}
        onCancel={() => setPendingDecision(null)}
      />
    </>
  );
};

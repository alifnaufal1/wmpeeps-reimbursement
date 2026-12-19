import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Download,
  Eye,
  FileDown,
  FilePlus2,
  Loader2,
  Pencil,
  Search,
} from 'lucide-react';
import {
  OvertimeRecord,
  WhitelistUser,
} from '../types/reimbursement';
import {
  computeOvertimePay,
  DEFAULT_OVERTIME_UMP_JAKARTA,
  exportOvertimesToCsv,
  formatDateId,
  formatDurationFromSeconds,
  formatHoursCompact,
  formatOvertimeDuration,
  formatRupiah,
  isDateWithinRange,
  getOvertimeSeconds,
} from '../utils/formatters';
import { downloadOvertimePdf } from '../utils/pdfExport';
import { ConfirmModal } from './ConfirmModal';
import {
  OvertimeRecapAdjustment,
  OvertimeRecapAdjustmentModal,
  OvertimeRecapAdjustmentResult,
} from './OvertimeRecapAdjustmentModal';
import { PaginationBar } from './PaginationBar';
import { SegmentedTabOption } from './SegmentedTabs';
import { OvertimeOverallStatusText } from './StatusText';

interface OvertimeDashboardProps {
  mode: 'employee' | 'supervisor' | 'hr';
  overtimes: OvertimeRecord[];
  users?: WhitelistUser[];
  currentUserEmail: string;
  scriptUrl: string;
  hrName: string;
  isSoleOvertimeApprover?: boolean;
  soleOvertimeApproverName?: string;
  overtimeUmpJakarta?: number;
  overtimePayPercent?: number;
  isLoading: boolean;
  isRefreshing?: boolean;
  isReadOnly: boolean;
  onOpenNewOvertime?: () => void;
  onEditOvertime?: (overtime: OvertimeRecord) => void;
  onInspectOvertime: (overtime: OvertimeRecord) => void;
  onAdjustApprovedOvertimes?: (
    adjustments: OvertimeRecapAdjustment[]
  ) => Promise<OvertimeRecapAdjustmentResult>;
  onBulkOvertimeDecision?: (
    overtimes: OvertimeRecord[],
    decision: 'APPROVED' | 'REJECTED',
    note: string
  ) => Promise<{
    succeeded: number;
    failures: Array<{ overtimeId: string; message: string }>;
  }>;
}

type OvertimeFilter =
  | 'ALL'
  | 'NEEDS_MY_ACTION'
  | 'Menunggu Atasan'
  | 'Disetujui'
  | 'REJECTED_ANY';

type BulkOvertimeAction = 'APPROVED' | 'REJECTED';

type BulkOvertimeResult = {
  succeeded: number;
  failures: Array<{ overtimeId: string; message: string }>;
  decision?: BulkOvertimeAction;
  error?: string;
};

export const OvertimeDashboard: React.FC<OvertimeDashboardProps> = ({
  mode,
  overtimes,
  users = [],
  currentUserEmail,
  scriptUrl,
  hrName,
  isSoleOvertimeApprover = false,
  soleOvertimeApproverName = 'Mba Mia',
  overtimeUmpJakarta = DEFAULT_OVERTIME_UMP_JAKARTA,
  isLoading,
  isRefreshing = false,
  isReadOnly,
  onOpenNewOvertime,
  onEditOvertime,
  onInspectOvertime,
  onAdjustApprovedOvertimes,
  onBulkOvertimeDecision,
}) => {
  const readOnlyTitle = isReadOnly
    ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
    : undefined;
  const userByEmail = useMemo(() => {
    const map = new Map<string, WhitelistUser>();
    users.forEach((u) => map.set(u.email.toLowerCase(), u));
    return map;
  }, [users]);

  const [viewMode, setViewMode] = useState<'list' | 'recap'>('list');
  const [filter, setFilter] = useState<OvertimeFilter>(
    'ALL'
  );
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [selectedOvertimeIds, setSelectedOvertimeIds] = useState<Set<string>>(
    new Set()
  );
  const [bulkAction, setBulkAction] = useState<BulkOvertimeAction | null>(null);
  const [bulkRejectNote, setBulkRejectNote] = useState('');
  const [bulkRejectError, setBulkRejectError] = useState<string | null>(null);
  const [isBulkProcessing, setIsBulkProcessing] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkOvertimeResult | null>(null);
  const selectAllInputRef = useRef<HTMLInputElement>(null);
  const [pdfDownloadError, setPdfDownloadError] = useState<string | null>(null);
  const [recapAdjustment, setRecapAdjustment] = useState<{
    employeeName: string;
    records: OvertimeRecord[];
  } | null>(null);
  const dateRangeError =
    startDate && endDate && startDate > endDate
      ? 'Tanggal awal tidak boleh melewati tanggal akhir.'
      : null;
  const dateRangeLabel =
    startDate || endDate
      ? `${startDate || 'Awal'} – ${endDate || 'Sekarang'}`
      : 'Semua periode';
  const hasActiveFilters =
    filter !== 'ALL' ||
    Boolean(startDate || endDate || searchQuery.trim()) ||
    employeeFilter !== 'ALL';

  useEffect(() => {
    setFilter('ALL');
    setViewMode('list');
    setEmployeeFilter('ALL');
  }, [mode]);

  const normalizedCurrent = currentUserEmail.toLowerCase().trim();

  const needsMyAction = (o: OvertimeRecord): boolean => {
    if (
      o.overallStatus === 'Disetujui' ||
      o.overallStatus === 'Ditolak Atasan'
    ) {
      return false;
    }
    if (mode === 'supervisor') {
      if (isSoleOvertimeApprover) {
        return o.statusSupervisor === 'PENDING';
      }
      const profile = userByEmail.get(o.employeeEmail.toLowerCase());
      const supEmail = (
        o.supervisorEmail ||
        profile?.supervisorEmail ||
        ''
      )
        .toLowerCase()
        .trim();
      const hasSup = Boolean(
        supEmail && supEmail !== o.employeeEmail.toLowerCase().trim()
      );
      return (
        Boolean(normalizedCurrent) &&
        hasSup &&
        supEmail === normalizedCurrent &&
        o.statusSupervisor === 'PENDING'
      );
    }
    return false;
  };

  const employeeOptions = useMemo(() => {
    const map = new Map<string, string>();
    overtimes.forEach((o) => {
      const email = o.employeeEmail.toLowerCase();
      if (!email) return;
      const profile = userByEmail.get(email);
      map.set(email, profile?.fullName || o.employeeName || email);
    });
    return Array.from(map.entries())
      .map(([email, name]) => ({ email, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [overtimes, userByEmail]);

  const dateScoped = useMemo(
    () =>
      overtimes.filter(
        (overtime) =>
          isDateWithinRange(overtime.overtimeDate, startDate, endDate) &&
          !dateRangeError
      ),
    [overtimes, startDate, endDate, dateRangeError]
  );

  const dateAndEmployeeScoped = useMemo(
    () =>
      dateScoped.filter(
        (overtime) =>
          employeeFilter === 'ALL' ||
          overtime.employeeEmail.toLowerCase() === employeeFilter
      ),
    [dateScoped, employeeFilter]
  );

  const matchesOvertimeSearch = (o: OvertimeRecord, query: string): boolean => {
    if (!query) return true;
    const profile = userByEmail.get(o.employeeEmail.toLowerCase());
    return (
      o.id.toLowerCase().includes(query) ||
      o.employeeName.toLowerCase().includes(query) ||
      o.employeeEmail.toLowerCase().includes(query) ||
      o.reason.toLowerCase().includes(query) ||
      o.supervisorEmail.toLowerCase().includes(query) ||
      Boolean(profile?.organization.toLowerCase().includes(query)) ||
      Boolean(profile?.jobPosition.toLowerCase().includes(query)) ||
      Boolean(profile?.branchName.toLowerCase().includes(query))
    );
  };

  const metricScopedOvertimes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dateAndEmployeeScoped.filter((o) => matchesOvertimeSearch(o, q));
  }, [dateAndEmployeeScoped, searchQuery, userByEmail]);

    const metricsScope =
      viewMode === 'recap' ? dateScoped : metricScopedOvertimes;
    const metrics = useMemo(() => {
      const myQueue = metricsScope.filter(needsMyAction);
      const waitingNext = metricsScope.filter(
        (o) => o.statusSupervisor === 'PENDING'
      );
      const waitingAny = metricsScope.filter(
        (o) => o.overallStatus === 'Menunggu Atasan'
      );
      const approved = metricsScope.filter(
        (o) => o.overallStatus === 'Disetujui'
      );
      const approvedSeconds = approved.reduce(
        (sum, o) => sum + getOvertimeSeconds(o.durationHours, o.durationMinutes),
        0
      );
      const rejected = metricsScope.filter(
        (o) => o.overallStatus === 'Ditolak Atasan'
      );
      return {
        totalCount: metricsScope.length,
        myQueueCount: myQueue.length,
        waitingNextCount: waitingNext.length,
        waitingAnyCount: waitingAny.length,
        approvedCount: approved.length,
        approvedSeconds,
        rejectedCount: rejected.length,
      };
    }, [
      metricsScope,
      mode,
      normalizedCurrent,
      userByEmail,
      isSoleOvertimeApprover,
    ]);

    const filteredOvertimes = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      return dateAndEmployeeScoped.filter((o) => {
        if (filter === 'NEEDS_MY_ACTION' && !needsMyAction(o)) return false;
        if (
          filter === 'REJECTED_ANY' &&
          o.overallStatus !== 'Ditolak Atasan'
        ) {
          return false;
        }
        if (
          filter !== 'ALL' &&
          filter !== 'NEEDS_MY_ACTION' &&
          filter !== 'REJECTED_ANY' &&
          o.overallStatus !== filter
        ) {
          return false;
        }
        return matchesOvertimeSearch(o, q);
      });
    }, [
      dateAndEmployeeScoped,
      filter,
      searchQuery,
      userByEmail,
      mode,
      isSoleOvertimeApprover,
      normalizedCurrent,
    ]);
    const exportOvertimes =
      viewMode === 'recap' ? dateScoped : filteredOvertimes;

    const getOvertimePay = (o: OvertimeRecord): number =>
      o.overallStatus === 'Disetujui' &&
        typeof o.totalBayaran === 'number' &&
        Number.isFinite(o.totalBayaran)
        ? o.totalBayaran
        : computeOvertimePay(o.durationHours, overtimeUmpJakarta);

    const employeeRecap = useMemo(() => {
      const map = new Map<
        string,
        {
          email: string;
          name: string;
          meta: string;
          totalSubmissions: number;
          approvedCount: number;
          pendingCount: number;
          rejectedCount: number;
          approvedSeconds: number;
          approvedPay: number;
          approvedOvertimes: OvertimeRecord[];
        }
      >();

      dateScoped.forEach((o) => {
        const email = o.employeeEmail.toLowerCase();
        const profile = userByEmail.get(email);
        const existing = map.get(email) || {
          email,
          name: profile?.fullName || o.employeeName || email,
          meta: profile
            ? [profile.jobPosition, profile.organization, profile.branchName]
              .filter(Boolean)
              .join(' · ')
            : '',
          totalSubmissions: 0,
          approvedCount: 0,
          pendingCount: 0,
          rejectedCount: 0,
          approvedSeconds: 0,
          approvedPay: 0,
          approvedOvertimes: [],
        };
        existing.totalSubmissions += 1;
        if (o.overallStatus === 'Disetujui') {
          existing.approvedCount += 1;
          existing.approvedSeconds += getOvertimeSeconds(
            o.durationHours,
            o.durationMinutes
          );
          existing.approvedPay += getOvertimePay(o);
          existing.approvedOvertimes.push(o);
        } else if (o.overallStatus === 'Ditolak Atasan') {
          existing.rejectedCount += 1;
        } else {
          existing.pendingCount += 1;
        }
        map.set(email, existing);
      });

      const q = searchQuery.trim().toLowerCase();
      return Array.from(map.values())
        .filter(
          (item) =>
            !q ||
            item.name.toLowerCase().includes(q) ||
            item.email.toLowerCase().includes(q) ||
            item.meta.toLowerCase().includes(q)
        )
        .sort((a, b) => b.approvedSeconds - a.approvedSeconds || a.name.localeCompare(b.name));
    }, [dateScoped, userByEmail, searchQuery, overtimeUmpJakarta]);

    useEffect(() => {
      setCurrentPage(1);
    }, [filter, startDate, endDate, employeeFilter, searchQuery, pageSize, viewMode]);

    useEffect(() => {
      setSelectedOvertimeIds(new Set());
      setBulkAction(null);
      setBulkRejectNote('');
      setBulkRejectError(null);
      setBulkResult(null);
    }, [mode, filter, startDate, endDate, employeeFilter, searchQuery, viewMode]);

    const totalPages = Math.max(
      1,
      Math.ceil(filteredOvertimes.length / pageSize)
    );
    const safePage = Math.min(currentPage, totalPages);
    const paginatedOvertimes = useMemo(() => {
      const start = (safePage - 1) * pageSize;
      return filteredOvertimes.slice(start, start + pageSize);
    }, [filteredOvertimes, safePage, pageSize]);
    const selectableOvertimes =
      mode === 'supervisor'
        ? filteredOvertimes.filter(needsMyAction)
        : [];
    const selectedOvertimes = selectableOvertimes.filter((overtime) =>
      selectedOvertimeIds.has(overtime.id)
    );
    const areAllSelectableSelected =
      selectableOvertimes.length > 0 &&
      selectedOvertimes.length === selectableOvertimes.length;

    useEffect(() => {
      if (selectAllInputRef.current) {
        selectAllInputRef.current.indeterminate =
          selectedOvertimes.length > 0 && !areAllSelectableSelected;
      }
    }, [selectedOvertimes.length, areAllSelectableSelected]);

    const toggleOvertimeSelection = (overtimeId: string, selected: boolean) => {
      setSelectedOvertimeIds((current) => {
        const next = new Set(current);
        if (selected) next.add(overtimeId);
        else next.delete(overtimeId);
        return next;
      });
    };

    const toggleAllSelectableOvertimes = (selected: boolean) => {
      setSelectedOvertimeIds(
        selected
          ? new Set(selectableOvertimes.map((overtime) => overtime.id))
          : new Set()
      );
    };

    const openBulkAction = (action: BulkOvertimeAction) => {
      setBulkAction(action);
      setBulkRejectNote('');
      setBulkRejectError(null);
      setBulkResult(null);
    };

    const handleConfirmBulkAction = async () => {
      if (!bulkAction || selectedOvertimes.length === 0) return;
      if (!onBulkOvertimeDecision) {
        setBulkResult({
          succeeded: 0,
          failures: [],
          error: 'Aksi massal tidak tersedia untuk akun ini.',
        });
        setBulkAction(null);
        return;
      }

      const note = bulkRejectNote.trim();
      if (bulkAction === 'REJECTED' && note.length < 4) {
        setBulkRejectError('Alasan penolakan minimal 4 karakter.');
        return;
      }

      setIsBulkProcessing(true);
      setBulkRejectError(null);
      try {
        const result = await onBulkOvertimeDecision(
          selectedOvertimes,
          bulkAction,
          note
        );
        setBulkResult({ ...result, decision: bulkAction });
      } catch (error) {
        setBulkResult({
          succeeded: 0,
          failures: [],
          decision: bulkAction,
          error:
            error instanceof Error
              ? error.message
              : 'Gagal memproses keputusan overtime massal.',
        });
      } finally {
        setIsBulkProcessing(false);
        setBulkAction(null);
        setBulkRejectNote('');
        setSelectedOvertimeIds(new Set());
      }
    };

    const handleDownloadPdf = async (
      overtime: OvertimeRecord,
      profile?: WhitelistUser
    ) => {
      setDownloadingPdfId(overtime.id);
      setPdfDownloadError(null);
      try {
        const supProfile = overtime.supervisorEmail
          ? userByEmail.get(overtime.supervisorEmail.toLowerCase())
          : undefined;
        await downloadOvertimePdf({
          overtime,
          employeeProfile: profile || null,
          supervisorName: supProfile?.fullName || overtime.supervisorEmail,
          hrName,
          overtimeUmpJakarta,
          scriptUrl,
        });
      } catch (error) {
        setPdfDownloadError(
          error instanceof Error
            ? error.message
            : 'Gagal mengunduh PDF overtime.'
        );
      } finally {
        setDownloadingPdfId(null);
      }
    };

    const filterButtons: Array<SegmentedTabOption<OvertimeFilter>> = [
      {
        value: mode === 'supervisor' ? 'NEEDS_MY_ACTION' : 'Menunggu Atasan',
        label: `Menunggu · ${mode === 'supervisor' ? metrics.myQueueCount : metrics.waitingAnyCount
          }`,
        title:
          mode === 'supervisor'
            ? 'Menunggu persetujuan Anda sebagai Atasan / Approver Overtime'
            : `Menunggu keputusan ${soleOvertimeApproverName}`,
      },
      {
        value: 'Disetujui',
        label: `Disetujui · ${metrics.approvedCount}`,
      },
      {
        value: 'REJECTED_ANY',
        label: `Ditolak · ${metrics.rejectedCount}`,
      },
      {
        value: 'ALL',
        label: `Semua · ${metrics.totalCount}`,
      },
    ];

    const viewModeOptions: Array<SegmentedTabOption<'list' | 'recap'>> = [
      { value: 'list', label: 'Daftar Pengajuan' },
      { value: 'recap', label: 'Rekap Jam Karyawan' },
    ];

    const showEmployeeCol = mode === 'supervisor' || mode === 'hr';
    const canViewRecap = mode === 'supervisor';
    const selectedEmployeeName =
      employeeOptions.find((employee) => employee.email === employeeFilter)?.name;
    const metricsScopeLabel =
      mode === 'employee'
        ? `${dateRangeLabel}${searchQuery.trim() ? ' · Pencarian aktif' : ''}`
        : `${dateRangeLabel} · ${selectedEmployeeName || 'Semua karyawan'}${searchQuery.trim() ? ' · Pencarian aktif' : ''
        }`;

    const showEmployeeOvertimes = (email: string) => {
      setEmployeeFilter(email.toLowerCase());
      setSearchQuery('');
      setFilter('ALL');
      setViewMode('list');
      setCurrentPage(1);
    };

    return (
      <div className="space-y-5 sm:space-y-6">
        {dateRangeError && (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700"
          >
            {dateRangeError}
          </p>
        )}
        {pdfDownloadError && (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700"
          >
            {pdfDownloadError}
          </p>
        )}

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {mode === 'employee' ? (
            <>
              <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-xs font-medium text-slate-500">
                  Total Pengajuan Saya
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-[#0a172e] tabular-nums sm:text-2xl">
                  {metrics.totalCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">{metricsScopeLabel}</p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-xs font-medium text-slate-500">
                  Menunggu Persetujuan
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-[#ef8423] tabular-nums sm:text-2xl">
                  {metrics.waitingAnyCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Menunggu keputusan Atasan · {metricsScopeLabel}
                </p>
              </div>
            </>
          ) : mode === 'supervisor' ? (
            <>
              <div
                className={`rounded-lg border px-4 py-3.5 text-left sm:px-5 sm:py-4 ${metrics.myQueueCount > 0
                  ? 'border-[#ef8423]/45 bg-[#fde7c2]/55'
                  : 'border-slate-200 bg-white'
                  }`}
              >
                <p className="text-xs font-medium text-[#272422]">
                  Menunggu keputusan Anda
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-[#ef8423] tabular-nums sm:text-2xl">
                  {metrics.myQueueCount}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-xs font-medium text-slate-500">
                  Total pengajuan tim
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-[#033367] tabular-nums sm:text-2xl">
                  {metrics.totalCount}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-xs font-medium text-slate-500">
                  Total Pengajuan Overtime
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-[#0a172e] tabular-nums sm:text-2xl">
                  {metrics.totalCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">{metricsScopeLabel}</p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-xs font-medium text-slate-500">
                  Menunggu Atasan
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold text-[#033367] tabular-nums sm:text-2xl">
                  {metrics.waitingAnyCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Menunggu keputusan Atasan · {metricsScopeLabel}
                </p>
              </div>
            </>
          )}

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
            <p className="text-xs font-medium text-slate-500">
              {mode === 'supervisor' ? 'Jam disetujui' : 'Total Jam Disetujui'}
            </p>
            <p className="mt-1.5 font-mono text-xl font-bold text-[#16A34A] tabular-nums sm:text-2xl">
              {formatDurationFromSeconds(metrics.approvedSeconds)}
            </p>
            {mode !== 'supervisor' && (
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {formatHoursCompact(metrics.approvedSeconds / 3600)} · {metrics.approvedCount}{' '}
                pengajuan selesai · {metricsScopeLabel}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
            <p className="text-xs font-medium text-slate-500">Ditolak</p>
            <p className="mt-1.5 font-mono text-xl font-bold text-[#DC2626] tabular-nums sm:text-2xl">
              {metrics.rejectedCount}
            </p>
            {mode !== 'supervisor' && (
              <p className="mt-1 text-xs text-slate-500">
                {metrics.rejectedCount > 0
                  ? 'Tercatat di riwayat pengajuan'
                  : 'Tidak ada pengajuan ditolak'} · {metricsScopeLabel}
              </p>
            )}
          </div>
        </div>

        {bulkResult && (
          <div
            role={bulkResult.failures.length > 0 || bulkResult.error ? 'alert' : 'status'}
            className={`rounded-md border px-4 py-3 text-xs ${bulkResult.failures.length > 0 || bulkResult.error
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-green-200 bg-green-50 text-green-800'
              }`}
          >
            {bulkResult.error ? (
              <p>{bulkResult.error}</p>
            ) : (
              <>
                <p>
                  {bulkResult.decision === 'APPROVED'
                    ? 'Persetujuan massal'
                    : 'Penolakan massal'}{' '}
                  selesai: {bulkResult.succeeded} berhasil,{' '}
                  {bulkResult.failures.length} gagal.
                </p>
                {bulkResult.failures.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {bulkResult.failures.slice(0, 5).map((failure) => (
                      <li key={failure.overtimeId}>
                        {failure.overtimeId}: {failure.message}
                      </li>
                    ))}
                    {bulkResult.failures.length > 5 && (
                      <li>
                        dan {bulkResult.failures.length - 5} kegagalan lainnya.
                      </li>
                    )}
                  </ul>
                )}
              </>
            )}
          </div>
        )}

        {/* Main Card */}
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          {isRefreshing && (
            <div
              className="h-1 w-full overflow-hidden bg-[#fde7c2]"
              role="progressbar"
              aria-label="Memperbarui daftar overtime"
            >
              <div className="h-full w-1/3 rounded-full bg-[#ef8423] animate-loading-bar" />
            </div>
          )}
          <div className="border-b border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 sm:px-5">
              {canViewRecap ? (
                <div
                  role="tablist"
                  aria-label="Mode tampilan overtime"
                  className="flex w-full min-w-0 items-center gap-5 sm:w-auto"
                >
                  {viewModeOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="tab"
                      aria-selected={viewMode === option.value}
                      onClick={() => setViewMode(option.value)}
                      className={`whitespace-nowrap border-b-2 py-3.5 text-xs font-semibold transition-colors ${
                        viewMode === option.value
                          ? 'border-[#ef8423] text-[#033367]'
                          : 'border-transparent text-slate-500 hover:text-[#033367]'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : (
                <h3 className="py-3.5 text-xs font-semibold text-[#033367]">
                  Daftar Pengajuan
                </h3>
              )}

              {showEmployeeCol && (
                <button
                  type="button"
                  onClick={() =>
                    exportOvertimesToCsv(
                      exportOvertimes,
                      hrName,
                      users,
                      overtimeUmpJakarta,
                      { startDate, endDate }
                    )
                  }
                  disabled={exportOvertimes.length === 0}
                  className="ml-auto inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#033367] hover:bg-slate-50 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Ekspor CSV</span>
                </button>
              )}
            </div>

            {viewMode === 'list' && (
              <div className="border-t border-slate-100 px-4 py-3 sm:px-5">
                <div
                  role="group"
                  aria-label="Filter status overtime"
                  className="flex flex-wrap gap-2"
                >
                  {filterButtons.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={filter === option.value}
                      title={option.title}
                      onClick={() => setFilter(option.value)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        filter === option.value
                          ? 'bg-[#033367] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={
                      showEmployeeCol
                        ? 'Cari nama, divisi, ID, atau detail...'
                        : 'Cari ID atau detail overtime...'
                    }
                    className="w-full rounded-md border border-slate-300 py-1.5 pl-9 pr-3 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                  />
                </div>

                {showEmployeeCol &&
                  employeeOptions.length > 1 &&
                  viewMode === 'list' && (
                    <select
                      value={employeeFilter}
                      onChange={(event) => setEmployeeFilter(event.target.value)}
                      aria-label="Filter karyawan"
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#272422] focus:border-[#ef8423] focus:outline-none sm:w-auto sm:max-w-[200px]"
                    >
                      <option value="ALL">Semua Karyawan</option>
                      {employeeOptions.map((employee) => (
                        <option key={employee.email} value={employee.email}>
                          {employee.name}
                        </option>
                      ))}
                    </select>
                  )}
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                <span className="text-xs font-semibold text-slate-600">
                  Tanggal lembur
                </span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  aria-label="Tanggal overtime mulai"
                  className="min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                />
                <span className="text-xs text-slate-400" aria-hidden="true">
                  -
                </span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  aria-label="Tanggal overtime akhir"
                  className="min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                  }}
                  className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

        {isRefreshing && (
                <div
                  role="status"
                  className="flex items-center gap-2.5 border-b border-[#ef8423]/25 bg-[#fde7c2]/45 px-5 py-2.5 text-xs font-medium text-[#0a172e]"
                >
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#ef8423]" />
                  <span>Memperbarui daftar overtime terbaru...</span>
                </div>
              )}

              {isLoading ||
                (isRefreshing &&
                  (viewMode === 'recap' && showEmployeeCol
                    ? employeeRecap.length === 0
                    : filteredOvertimes.length === 0)) ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3, 4].map((row) => (
                    <div
                      key={row}
                      className="h-11 w-full animate-pulse rounded bg-slate-100"
                    />
                  ))}
                </div>
              ) : viewMode === 'recap' && canViewRecap ? (
                employeeRecap.length === 0 ? (
                  <div className="px-6 py-14 text-center space-y-2">
                    <p className="text-sm font-semibold text-[#0a172e]">
                      Belum ada data rekap overtime untuk filter ini
                    </p>
                    <p className="text-xs text-slate-500">
                      Ubah pilihan bulan atau kata kunci pencarian untuk melihat rekap karyawan.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="md:hidden divide-y divide-slate-200">
                      {employeeRecap.map((item) => (
                        <div key={item.email} className="p-4 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#0a172e] truncate">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {item.email}
                              </p>
                              {item.meta && (
                                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                  {item.meta}
                                </p>
                              )}
                            </div>
                            <span className="font-mono font-bold text-[#033367] tabular-nums shrink-0">
                              {formatRupiah(item.approvedPay)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-600 tabular-nums">
                            <span>
                              Disetujui:{' '}
                              <strong className="font-mono text-[#0a172e]">
                                {formatDurationFromSeconds(item.approvedSeconds)}
                              </strong>{' '}
                              ({formatHoursCompact(item.approvedSeconds / 3600)})
                            </span>
                            <span className="font-mono">
                              {item.approvedCount} ACC · {item.pendingCount} Pending ·{' '}
                              {item.rejectedCount} Tolak
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => showEmployeeOvertimes(item.email)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#033367] hover:bg-slate-50"
                            >
                              <Eye className="h-3 w-3" />
                              Lihat pengajuan
                            </button>
                            {onAdjustApprovedOvertimes && item.approvedCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRecapAdjustment({
                                    employeeName: item.name,
                                    records: item.approvedOvertimes,
                                  })
                                }
                                disabled={isReadOnly}
                                title={readOnlyTitle}
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#ef8423]/50 bg-[#fff7ed] px-3 py-1.5 text-[11px] font-semibold text-[#9a4d0b] hover:bg-[#ffedd5] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Pencil className="h-3 w-3" />
                                Koreksi total jam
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                            <th className="px-5 py-3 whitespace-nowrap">Karyawan</th>
                            <th className="px-4 py-3 text-right whitespace-nowrap">
                              Pengajuan
                            </th>
                            <th className="px-4 py-3 text-right whitespace-nowrap">
                              Menunggu
                            </th>
                            <th className="px-4 py-3 text-right whitespace-nowrap">
                              Disetujui
                            </th>
                            <th className="px-4 py-3 text-right whitespace-nowrap">
                              Ditolak
                            </th>
                            <th className="px-4 py-3 text-right whitespace-nowrap">
                              Jam disetujui
                            </th>
                            <th className="px-5 py-3 text-right whitespace-nowrap">
                              Estimasi
                            </th>
                            <th className="px-5 py-3 text-right whitespace-nowrap">
                              Aksi
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-xs">
                          {employeeRecap.map((item) => (
                            <tr
                              key={item.email}
                              className="transition-colors hover:bg-slate-50/80"
                            >
                              <td className="px-5 py-3">
                                <p className="font-semibold text-[#0a172e]">
                                  {item.name}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {item.email}
                                </p>
                                {item.meta && (
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    {item.meta}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0a172e]">
                                {item.totalSubmissions}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#D97706]">
                                {item.pendingCount}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">
                                {item.approvedCount}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC2626]">
                                {item.rejectedCount}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <p className="font-mono font-bold text-[#0a172e] tabular-nums">
                                  {formatDurationFromSeconds(item.approvedSeconds)}
                                </p>
                                <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                                  {formatHoursCompact(item.approvedSeconds / 3600)}
                                </p>
                              </td>
                              <td className="px-5 py-3 text-right font-mono font-semibold text-[#033367] tabular-nums whitespace-nowrap">
                                {formatRupiah(item.approvedPay)}
                              </td>
                              <td className="px-5 py-3 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => showEmployeeOvertimes(item.email)}
                                    title={`Lihat semua pengajuan overtime ${item.name}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#033367] hover:bg-slate-50 whitespace-nowrap"
                                  >
                                    <Eye className="h-3 w-3" />
                                    Lihat
                                  </button>
                                  {onAdjustApprovedOvertimes &&
                                    item.approvedCount > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setRecapAdjustment({
                                            employeeName: item.name,
                                            records: item.approvedOvertimes,
                                          })
                                        }
                                        disabled={isReadOnly}
                                        title={readOnlyTitle}
                                        className="inline-flex items-center gap-1 rounded-md border border-[#ef8423]/50 bg-[#fff7ed] px-2.5 py-1.5 text-[11px] font-semibold text-[#9a4d0b] hover:bg-[#ffedd5] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        <Pencil className="h-3 w-3" />
                                        Koreksi jam
                                      </button>
                                    )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )
              ) : filteredOvertimes.length === 0 ? (
                <div className="px-6 py-14 text-center space-y-3">
                  <Clock className="mx-auto h-9 w-9 text-slate-300" />
                  <p className="text-sm font-semibold text-[#0a172e]">
                    {overtimes.length === 0
                      ? mode === 'employee'
                        ? 'Belum ada riwayat pengajuan overtime'
                        : 'Belum ada pengajuan overtime yang masuk'
                      : 'Tidak ada pengajuan overtime pada kategori ini'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {overtimes.length === 0 && mode === 'employee'
                      ? 'Catat jam lembur Anda dengan memilih tanggal, jam mulai, jam selesai, dan mengunggah bukti pendukung.'
                      : 'Coba ubah filter status, bulan, atau kata kunci pencarian.'}
                  </p>
                  {overtimes.length > 0 && hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilter('ALL');
                        setStartDate('');
                        setEndDate('');
                        setEmployeeFilter('ALL');
                        setSearchQuery('');
                      }}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#033367] hover:bg-slate-50"
                    >
                      Tampilkan semua pengajuan
                    </button>
                  )}
                  {overtimes.length === 0 &&
                    mode === 'employee' &&
                    onOpenNewOvertime && (
                      <button
                        type="button"
                        onClick={onOpenNewOvertime}
                        disabled={isReadOnly}
                        title={readOnlyTitle}
                        className="inline-flex items-center gap-2 rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <FilePlus2 className="h-3.5 w-3.5" />
                        <span>Ajukan Overtime Pertama</span>
                      </button>
                    )}
                </div>
              ) : (
                <>
                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-slate-200">
                    {paginatedOvertimes.map((overtime) => {
                      const profile = userByEmail.get(
                        overtime.employeeEmail.toLowerCase()
                      );
                      const actionNeeded = needsMyAction(overtime);
                      const hasAdjusted =
                        typeof overtime.requestedDurationHours === 'number' &&
                        Math.abs(
                          overtime.requestedDurationHours - overtime.durationHours
                        ) >= 0.0005;
                      const firstApprovedHours =
                        overtime.adjustmentHistory?.[0]?.previousDurationHours ??
                        overtime.durationHours;
                      const hasReducedAtApproval =
                        overtime.statusSupervisor === 'APPROVED' &&
                        typeof overtime.requestedDurationHours === 'number' &&
                        overtime.requestedDurationHours - firstApprovedHours >=
                        0.0005;
                      const hasPostApprovalAdjustment =
                        (overtime.adjustmentHistory?.length ?? 0) > 0;

                      return (
                        <div key={overtime.id} className="p-4 space-y-3 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {mode === 'supervisor' && actionNeeded && (
                                  <input
                                    type="checkbox"
                                    checked={selectedOvertimeIds.has(overtime.id)}
                                    onChange={(event) =>
                                      toggleOvertimeSelection(
                                        overtime.id,
                                        event.target.checked
                                      )
                                    }
                                    disabled={isBulkProcessing || isRefreshing}
                                    className="h-4 w-4 rounded border-slate-300 accent-[#033367]"
                                    aria-label={`Pilih pengajuan overtime ${overtime.id}`}
                                  />
                                )}
                                <span className="font-mono font-semibold text-[#0a172e]">
                                  {overtime.id}
                                </span>
                                <span className="text-slate-300">·</span>
                                <OvertimeOverallStatusText
                                  status={overtime.overallStatus}
                                />
                              </div>
                              {showEmployeeCol && (
                                <p className="font-semibold text-[#0a172e] mt-1 truncate">
                                  {profile?.fullName || overtime.employeeName}
                                </p>
                              )}
                              <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                                {formatDateId(overtime.overtimeDate)} ·{' '}
                                {overtime.startTime}–{overtime.endTime}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono font-bold text-[#0a172e] tabular-nums">
                                {formatOvertimeDuration(
                                  overtime.durationHours,
                                  overtime.durationMinutes
                                )}
                              </p>
                              <p className="font-mono font-semibold text-[#033367] tabular-nums mt-0.5">
                                {formatRupiah(getOvertimePay(overtime))}
                              </p>
                            </div>
                          </div>

                          {hasAdjusted && (
                            <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                              Diajukan:{' '}
                              {formatOvertimeDuration(
                                overtime.requestedDurationHours ?? overtime.durationHours
                              )}
                            </p>
                          )}
                          {hasReducedAtApproval && overtime.supervisorNote && (
                            <p className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-600">
                              Alasan pengurangan jam: {overtime.supervisorNote}
                            </p>
                          )}
                          {hasPostApprovalAdjustment && (
                            <p className="rounded border border-[#fed7aa] bg-[#fff7ed] px-2.5 py-2 text-[11px] font-medium leading-relaxed text-[#9a4d0b]">
                              Jam overtime yang disetujui telah diperbarui. Buka Detail
                              untuk melihat alasan dan riwayatnya.
                            </p>
                          )}

                          <p className="text-[#272422] line-clamp-2 leading-relaxed">
                            {overtime.reason}
                          </p>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            <div className="flex items-center gap-2">
                              {mode === 'supervisor' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDownloadPdf(overtime, profile)
                                  }
                                  disabled={downloadingPdfId === overtime.id}
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#272422] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <FileDown className="h-3.5 w-3.5 text-[#033367]" />
                                  <span>
                                    {downloadingPdfId === overtime.id ? '...' : 'PDF'}
                                  </span>
                                </button>
                              )}
                              {mode === 'employee' &&
                                onEditOvertime &&
                                overtime.statusSupervisor === 'PENDING' && (
                                  <button
                                    type="button"
                                    onClick={() => onEditOvertime(overtime)}
                                    disabled={isReadOnly}
                                    title={readOnlyTitle}
                                    className="inline-flex items-center gap-1 rounded border border-[#ef8423]/50 bg-[#fde7c2]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#9a4d0b] hover:bg-[#fde7c2] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    <span>Edit</span>
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => onInspectOvertime(overtime)}
                                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${actionNeeded
                                  ? 'bg-[#ef8423] text-white hover:bg-[#d97318]'
                                  : 'border border-slate-300 bg-white text-[#033367] hover:bg-slate-50'
                                  }`}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span>
                                  {actionNeeded ? 'Tinjau' : 'Detail'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop / Tablet Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                          {mode === 'supervisor' && (
                            <th className="w-10 px-4 py-3">
                              <input
                                ref={selectAllInputRef}
                                type="checkbox"
                                checked={areAllSelectableSelected}
                                onChange={(event) =>
                                  toggleAllSelectableOvertimes(event.target.checked)
                                }
                                disabled={
                                  selectableOvertimes.length === 0 ||
                                  isBulkProcessing ||
                                  isRefreshing
                                }
                                className="h-4 w-4 rounded border-slate-300 accent-[#033367]"
                                aria-label="Pilih semua pengajuan yang menunggu persetujuan pada semua halaman"
                              />
                            </th>
                          )}
                          <th className="px-4 py-3 whitespace-nowrap">ID & Waktu</th>
                          {showEmployeeCol && (
                            <th className="px-4 py-3 whitespace-nowrap">Karyawan</th>
                          )}
                          <th className="px-4 py-3 text-right whitespace-nowrap">
                            Durasi
                          </th>
                          <th className="px-4 py-3 whitespace-nowrap">Detail</th>
                          <th className="px-4 py-3 whitespace-nowrap">Status</th>
                          <th className="px-5 py-3 text-right whitespace-nowrap">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {isRefreshing && (
                          <tr aria-hidden="true" className="bg-[#fde7c2]/20">
                            {mode === 'supervisor' && (
                              <td className="px-4 py-3">
                                <div className="h-4 w-4 animate-pulse rounded bg-slate-200" />
                              </td>
                            )}
                            <td className="px-4 py-3">
                              <div className="h-3.5 w-20 animate-pulse rounded bg-slate-200" />
                              <div className="mt-1.5 h-3 w-24 animate-pulse rounded bg-slate-100" />
                            </td>
                            {showEmployeeCol && (
                              <td className="px-4 py-3">
                                <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
                                <div className="mt-1.5 h-3 w-36 animate-pulse rounded bg-slate-100" />
                              </td>
                            )}
                            <td className="px-4 py-3">
                              <div className="ml-auto h-3.5 w-16 animate-pulse rounded bg-slate-200" />
                            </td>
                            <td className="px-4 py-3">
                              <div className="h-3.5 w-44 animate-pulse rounded bg-slate-100" />
                            </td>
                            <td className="px-4 py-3">
                              <div className="h-3.5 w-24 animate-pulse rounded bg-slate-200" />
                            </td>
                            <td className="px-5 py-3">
                              <div className="ml-auto h-6 w-16 animate-pulse rounded bg-slate-100" />
                            </td>
                          </tr>
                        )}
                        {paginatedOvertimes.map((overtime) => {
                          const profile = userByEmail.get(
                            overtime.employeeEmail.toLowerCase()
                          );
                          const hrMeta = profile
                            ? [
                              profile.jobPosition,
                              profile.organization,
                              profile.branchName,
                            ]
                              .filter(Boolean)
                              .join(' · ')
                            : '';
                          const actionNeeded = needsMyAction(overtime);
                          const hasPostApprovalAdjustment =
                            (overtime.adjustmentHistory?.length ?? 0) > 0;
                          const firstApprovedHours =
                            overtime.adjustmentHistory?.[0]?.previousDurationHours ??
                            overtime.durationHours;
                          const hasReducedAtApproval =
                            overtime.statusSupervisor === 'APPROVED' &&
                            typeof overtime.requestedDurationHours === 'number' &&
                            overtime.requestedDurationHours -
                            firstApprovedHours >=
                            0.0005;

                          return (
                            <tr
                              key={overtime.id}
                              className="transition-colors hover:bg-slate-50/80"
                            >
                              {mode === 'supervisor' && (
                                <td className="px-4 py-3 align-top">
                                  {actionNeeded && (
                                    <input
                                      type="checkbox"
                                      checked={selectedOvertimeIds.has(overtime.id)}
                                      onChange={(event) =>
                                        toggleOvertimeSelection(
                                          overtime.id,
                                          event.target.checked
                                        )
                                      }
                                      disabled={isBulkProcessing || isRefreshing}
                                      className="h-4 w-4 rounded border-slate-300 accent-[#033367]"
                                      aria-label={`Pilih pengajuan overtime ${overtime.id}`}
                                    />
                                  )}
                                </td>
                              )}

                              <td className="px-4 py-3 align-top whitespace-nowrap">
                                <p className="font-mono font-semibold text-[#0a172e]">
                                  {overtime.id}
                                </p>
                                <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
                                  {formatDateId(overtime.overtimeDate)} ·{' '}
                                  {overtime.startTime}–{overtime.endTime}
                                </p>
                              </td>

                              {showEmployeeCol && (
                                <td className="px-4 py-3 align-top whitespace-nowrap">
                                  <p className="font-semibold text-[#0a172e]">
                                    {profile?.fullName || overtime.employeeName}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {overtime.employeeEmail}
                                  </p>
                                  {hrMeta && (
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                      {hrMeta}
                                    </p>
                                  )}
                                </td>
                              )}

                              <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                                <p className="font-mono font-semibold text-[#0a172e] tabular-nums">
                                  {formatOvertimeDuration(
                                    overtime.durationHours,
                                    overtime.durationMinutes
                                  )}
                                </p>
                                <p className="text-[11px] font-mono font-semibold text-[#033367] tabular-nums mt-0.5">
                                  {formatRupiah(getOvertimePay(overtime))}
                                </p>
                              </td>

                              <td className="px-4 py-3 align-top max-w-xs">
                                <p className="text-[#272422] line-clamp-2">
                                  {overtime.reason}
                                </p>
                                {overtime.overallStatus === 'Ditolak Atasan' &&
                                  overtime.supervisorNote && (
                                    <p className="mt-1 text-[11px] text-[#DC2626]">
                                      Alasan ditolak:{' '}
                                      {overtime.supervisorNote}
                                    </p>
                                  )}
                                {hasPostApprovalAdjustment && (
                                  <p className="mt-1 text-[11px] font-medium leading-relaxed text-[#9a4d0b]">
                                    Jam disetujui diperbarui. Buka Detail untuk alasan
                                    dan riwayat.
                                  </p>
                                )}
                                {hasReducedAtApproval && (
                                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                                    Alasan pengurangan jam:{' '}
                                    {overtime.supervisorNote ||
                                      'Tidak tersedia untuk persetujuan lama.'}
                                  </p>
                                )}
                              </td>

                              <td className="px-4 py-3 align-top">
                                <span
                                  className={`font-semibold ${overtime.overallStatus === 'Disetujui'
                                    ? 'text-green-700'
                                    : overtime.overallStatus === 'Ditolak Atasan'
                                      ? 'text-red-600'
                                      : 'text-amber-600'
                                    }`}
                                >
                                  {overtime.overallStatus === 'Ditolak Atasan'
                                    ? 'Ditolak'
                                    : overtime.overallStatus === 'Menunggu Atasan'
                                      ? 'Menunggu'
                                      : overtime.overallStatus}
                                </span>
                              </td>

                              <td className="px-5 py-3 align-top text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-2">
                                  {mode === 'supervisor' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDownloadPdf(overtime, profile)
                                      }
                                      disabled={downloadingPdfId === overtime.id}
                                      title="Unduh laporan overtime sebagai PDF"
                                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#272422] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                                    >
                                      <FileDown className="h-3.5 w-3.5 text-[#033367]" />
                                      <span>
                                        {downloadingPdfId === overtime.id
                                          ? 'PDF...'
                                          : 'PDF'}
                                      </span>
                                    </button>
                                  )}
                                  {mode === 'employee' &&
                                    onEditOvertime &&
                                    overtime.statusSupervisor === 'PENDING' && (
                                      <button
                                        type="button"
                                        onClick={() => onEditOvertime(overtime)}
                                        disabled={isReadOnly}
                                        title={readOnlyTitle}
                                        className="inline-flex items-center gap-1 rounded border border-[#ef8423]/50 bg-[#fde7c2]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#9a4d0b] hover:bg-[#fde7c2] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                        <span>Edit</span>
                                      </button>
                                    )}
                                  <button
                                    type="button"
                                    onClick={() => onInspectOvertime(overtime)}
                                    className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${actionNeeded
                                      ? 'bg-[#ef8423] text-white hover:bg-[#d97318]'
                                      : 'border border-slate-300 bg-white text-[#033367] hover:bg-slate-50'
                                      }`}
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    <span>
                                      {actionNeeded ? 'Tinjau' : 'Detail'}
                                    </span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {mode === 'supervisor' &&
                viewMode === 'list' &&
                onBulkOvertimeDecision &&
                !isLoading &&
                selectableOvertimes.length > 0 && (
                  <div className="flex flex-col gap-3 border-t border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold text-[#033367]">
                        {selectedOvertimes.length} dipilih
                      </span>{' '}
                      dari {selectableOvertimes.length} yang menunggu
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openBulkAction('REJECTED')}
                        disabled={
                          selectedOvertimes.length === 0 ||
                          isBulkProcessing ||
                          isRefreshing ||
                          isReadOnly
                        }
                        title={readOnlyTitle}
                        className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Tolak pilihan
                      </button>
                      <button
                        type="button"
                        onClick={() => openBulkAction('APPROVED')}
                        disabled={
                          selectedOvertimes.length === 0 ||
                          isBulkProcessing ||
                          isRefreshing ||
                          isReadOnly
                        }
                        title={readOnlyTitle}
                        className="rounded-md bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Setujui pilihan
                      </button>
                    </div>
                  </div>
                )}

              {!isLoading && viewMode === 'list' && filteredOvertimes.length > 0 && (
                <PaginationBar
                  totalItems={filteredOvertimes.length}
                  currentPage={safePage}
                  pageSize={pageSize}
                  onPageChange={setCurrentPage}
                  onPageSizeChange={setPageSize}
                />
              )}
            </div>

            {bulkAction && (
              <ConfirmModal
                open
                title={
                  bulkAction === 'APPROVED'
                    ? 'Konfirmasi Persetujuan Overtime'
                    : 'Konfirmasi Penolakan Overtime'
                }
                description={`Anda akan ${bulkAction === 'APPROVED' ? 'menyetujui' : 'menolak'
                  } ${selectedOvertimes.length} pengajuan pada tahap persetujuan Atasan. Tindakan ini akan diproses satu per satu dan tidak dapat dibatalkan.`}
                details={[
                  { label: 'Jumlah pengajuan', value: String(selectedOvertimes.length) },
                  { label: 'Tahap', value: 'Persetujuan Atasan' },
                ]}
                confirmLabel={`${bulkAction === 'APPROVED' ? 'Setujui' : 'Tolak'
                  } ${selectedOvertimes.length} pengajuan`}
                variant={bulkAction === 'APPROVED' ? 'success' : 'danger'}
                isLoading={isBulkProcessing}
                isConfirmDisabled={isReadOnly}
                confirmTitle={readOnlyTitle}
                onConfirm={handleConfirmBulkAction}
                onCancel={() => setBulkAction(null)}
              >
                {bulkAction === 'REJECTED' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="bulk-overtime-rejection-note"
                      className="block text-xs font-medium text-[#0a172e]"
                    >
                      Alasan penolakan
                    </label>
                    <textarea
                      id="bulk-overtime-rejection-note"
                      value={bulkRejectNote}
                      onChange={(event) => {
                        setBulkRejectNote(event.target.value);
                        setBulkRejectError(null);
                      }}
                      rows={3}
                      disabled={isBulkProcessing}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none disabled:bg-slate-50"
                      placeholder="Tuliskan alasan yang akan diterapkan ke semua pengajuan terpilih."
                    />
                    {bulkRejectError && (
                      <p role="alert" className="text-xs text-red-600">
                        {bulkRejectError}
                      </p>
                    )}
                  </div>
                )}
              </ConfirmModal>
            )}
            {recapAdjustment && onAdjustApprovedOvertimes && (
              <OvertimeRecapAdjustmentModal
                open
                employeeName={recapAdjustment.employeeName}
                records={recapAdjustment.records}
                overtimeUmpJakarta={overtimeUmpJakarta}
                isReadOnly={isReadOnly}
                onClose={() => setRecapAdjustment(null)}
                onSubmit={onAdjustApprovedOvertimes}
              />
            )}
          </div>
    );
};

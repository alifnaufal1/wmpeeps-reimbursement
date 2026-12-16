import React, { useEffect, useMemo, useState } from 'react';
import { Download, Eye, FileDown, Loader2, Search } from 'lucide-react';
import {
  OverallStatus,
  ReimbursementClaim,
  ResolvedSessionRole,
  WhitelistUser,
} from '../types/reimbursement';
import {
  exportClaimsToCsv,
  formatDateId,
  formatRupiah,
  isDateWithinRange,
} from '../utils/formatters';
import { downloadClaimPdf } from '../utils/pdfExport';
import { PaginationBar } from './PaginationBar';
import { SegmentedTabOption, SegmentedTabs } from './SegmentedTabs';
import { AdminApprovalCell, OverallStatusText } from './StatusText';

interface AdminDashboardProps {
  claims: ReimbursementClaim[];
  users?: WhitelistUser[];
  scriptUrl: string;
  role: ResolvedSessionRole;
  isLoading: boolean;
  isRefreshing?: boolean;
  onInspectClaim: (claim: ReimbursementClaim) => void;
}

type AdminFilter =
  | 'ALL'
  | 'NEEDS_MY_ACTION'
  | 'Menunggu Tim Finance'
  | 'Menunggu Admin HRGA'
  | 'Disetujui'
  | 'Ditolak';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  claims,
  users = [],
  scriptUrl,
  role,
  isLoading,
  isRefreshing = false,
  onInspectClaim,
}) => {
  const userByEmail = useMemo(() => {
    const map = new Map<string, WhitelistUser>();
    users.forEach((u) => map.set(u.email.toLowerCase(), u));
    return map;
  }, [users]);
  const getDefaultFilter = (r: ResolvedSessionRole): AdminFilter => {
    if (r === 'admin_1') return 'Menunggu Tim Finance';
    if (r === 'admin_2') return 'NEEDS_MY_ACTION';
    return 'ALL';
  };
  const [filter, setFilter] = useState<AdminFilter>(getDefaultFilter(role));
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [pdfDownloadError, setPdfDownloadError] = useState<string | null>(null);
  const dateRangeError =
    startDate && endDate && startDate > endDate
      ? 'Tanggal awal tidak boleh melewati tanggal akhir.'
      : null;

  useEffect(() => {
    setFilter(getDefaultFilter(role));
  }, [role]);

  const needsMyAction = (c: ReimbursementClaim) => {
    if (c.overallStatus === 'Ditolak' || c.overallStatus === 'Disetujui') {
      return false;
    }
    if (role === 'admin_1') {
      return c.statusAdmin1 === 'PENDING' && c.statusAdmin2 === 'APPROVED';
    }
    if (role === 'admin_2') {
      return c.statusAdmin1 === 'PENDING' && c.statusAdmin2 === 'PENDING';
    }
    return c.statusAdmin1 === 'PENDING';
  };

  const handleDownloadPdf = async (
    claim: ReimbursementClaim,
    profile?: WhitelistUser
  ) => {
    setDownloadingPdfId(claim.id);
    setPdfDownloadError(null);
    try {
      await downloadClaimPdf({
        claim,
        employeeProfile: profile || null,
        scriptUrl,
      });
    } catch (error) {
      setPdfDownloadError(
        error instanceof Error
          ? error.message
          : 'Gagal mengunduh PDF reimbursement.'
      );
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const metrics = useMemo(() => {
    const dateScopedClaims = claims.filter(
      (c) =>
        !dateRangeError &&
        isDateWithinRange(c.expenseDate, startDate, endDate)
    );
    const myQueue = dateScopedClaims.filter(needsMyAction);
    const waitingFinance = dateScopedClaims.filter(
      (c) => c.statusAdmin1 === 'PENDING' && c.statusAdmin2 === 'APPROVED'
    );
    const hrgaApproved = dateScopedClaims.filter((c) => c.statusAdmin2 === 'APPROVED');
    const approved = dateScopedClaims.filter((c) => c.overallStatus === 'Disetujui');
    const approvedNominal = approved.reduce((s, c) => s + c.amount, 0);
    const rejected = dateScopedClaims.filter((c) => c.overallStatus === 'Ditolak');
    return {
      myQueueCount: myQueue.length,
      waitingFinanceCount: waitingFinance.length,
      hrgaApprovedCount: hrgaApproved.length,
      approvedCount: approved.length,
      approvedNominal,
      rejectedCount: rejected.length,
    };
  }, [claims, role, startDate, endDate, dateRangeError]);

  const filteredClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return claims.filter((c) => {
      if (
        !isDateWithinRange(c.expenseDate, startDate, endDate) ||
        dateRangeError
      ) {
        return false;
      }
      const isPendingFinance =
        c.statusAdmin1 === 'PENDING' && c.statusAdmin2 === 'APPROVED';
      const isPendingHrga =
        c.statusAdmin1 === 'PENDING' && c.statusAdmin2 === 'PENDING';

      if (filter === 'NEEDS_MY_ACTION' && !needsMyAction(c)) return false;
      if (filter === 'Menunggu Tim Finance') {
        if (!isPendingFinance) return false;
      } else if (filter === 'Menunggu Admin HRGA') {
        if (!isPendingHrga) return false;
      } else if (
        filter !== 'ALL' &&
        filter !== 'NEEDS_MY_ACTION' &&
        c.overallStatus !== filter
      ) {
        return false;
      }
      if (!q) return true;
      const profile = userByEmail.get(c.employeeEmail.toLowerCase());
      return (
        c.id.toLowerCase().includes(q) ||
        c.employeeName.toLowerCase().includes(q) ||
        c.employeeEmail.toLowerCase().includes(q) ||
        c.reason.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.bankName.toLowerCase().includes(q) ||
        c.bankAccountNumber.toLowerCase().includes(q) ||
        Boolean(profile?.organization.toLowerCase().includes(q)) ||
        Boolean(profile?.jobPosition.toLowerCase().includes(q)) ||
        Boolean(profile?.jobLevel.toLowerCase().includes(q)) ||
        Boolean(profile?.branchName.toLowerCase().includes(q))
      );
    });
  }, [
    claims,
    filter,
    searchQuery,
    role,
    userByEmail,
    startDate,
    endDate,
    dateRangeError,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filter, searchQuery, pageSize, startDate, endDate]);

  const totalPages = Math.max(1, Math.ceil(filteredClaims.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedClaims = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredClaims.slice(start, start + pageSize);
  }, [filteredClaims, safePage, pageSize]);

  const filterButtons: Array<SegmentedTabOption<AdminFilter>> =
    role === 'admin_1'
      ? [
          {
            value: 'Menunggu Tim Finance',
            label: 'Menunggu Admin Finance',
            title: 'Klaim eligible yang disetujui HRGA dan menunggu keputusan Finance',
          },
          { value: 'ALL', label: 'Semua Klaim' },
          { value: 'Disetujui', label: 'Disetujui' },
          { value: 'Ditolak', label: 'Ditolak' },
        ]
      : role === 'admin_2'
      ? [
          {
            value: 'NEEDS_MY_ACTION',
            label: 'Menunggu Pemeriksaan HRGA',
            title: 'Klaim yang belum diperiksa kelayakannya oleh HRGA',
          },
          {
            value: 'Menunggu Tim Finance',
            label: 'Menunggu Admin Finance',
            title: 'Klaim yang sudah dinyatakan eligible HRGA dan menunggu Finance',
          },
          { value: 'ALL', label: 'Semua Klaim' },
          { value: 'Disetujui', label: 'Disetujui' },
          { value: 'Ditolak', label: 'Ditolak' },
        ]
      : [
          { value: 'ALL', label: 'Semua Klaim' },
          {
            value: 'Menunggu Admin HRGA',
            label: 'Menunggu Admin HRGA',
          },
          {
            value: 'Menunggu Tim Finance',
            label: 'Menunggu Admin Finance',
            title: 'Klaim eligible yang menunggu persetujuan Finance',
          },
          { value: 'Disetujui', label: 'Disetujui' },
          { value: 'Ditolak', label: 'Ditolak' },
        ];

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

      {/* Admin KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div
          className={`rounded-lg border px-4 sm:px-5 py-3.5 sm:py-4 ${
            metrics.myQueueCount > 0
              ? 'border-[#ef8423]/45 bg-[#fde7c2]/55'
              : 'border-slate-200 bg-white'
          }`}
        >
          <p className="text-xs font-medium text-[#272422]">
            {role === 'admin_1'
              ? 'Menunggu Admin Finance'
              : role === 'admin_2'
              ? 'Menunggu Pemeriksaan HRGA'
              : 'Menunggu Keputusan'}
          </p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#ef8423] tabular-nums">
            {metrics.myQueueCount}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {role === 'admin_1'
              ? 'Klaim eligible yang lolos pemeriksaan HRGA'
              : role === 'admin_2'
              ? 'Periksa kelayakan sebelum diteruskan ke Finance'
              : 'Klaim yang menunggu pemeriksaan HRGA'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">
            {role === 'admin_1'
              ? 'Lolos Pemeriksaan HRGA'
              : 'Menunggu Admin Finance'}
          </p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#033367] tabular-nums">
            {role === 'admin_1'
              ? metrics.hrgaApprovedCount
              : metrics.waitingFinanceCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {role === 'admin_1'
              ? 'Total klaim yang disetujui HRGA'
              : 'Klaim yang sudah dinyatakan eligible HRGA'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">
            Disetujui
          </p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-bold text-[#16A34A] tabular-nums truncate">
            {formatRupiah(metrics.approvedNominal)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.approvedCount} klaim siap cair
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">
            Ditolak
          </p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#DC2626] tabular-nums">
            {metrics.rejectedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tersimpan di riwayat karyawan
          </p>
        </div>
      </div>

      {/* Admin Table Card */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {isRefreshing && (
          <div
            className="h-1 w-full overflow-hidden bg-[#fde7c2]"
            role="progressbar"
            aria-label="Memperbarui antrean reimbursement"
          >
            <div className="h-full w-1/3 rounded-full bg-[#ef8423] animate-loading-bar" />
          </div>
        )}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 px-4 sm:px-5 py-3.5 sm:py-4">
          <SegmentedTabs
            options={filterButtons}
            value={filter}
            onChange={setFilter}
            ariaLabel="Filter status antrean reimbursement"
          />

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
              Tanggal pengeluaran
            </span>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 whitespace-nowrap">
              <span>Dari</span>
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                aria-label="Tanggal pengeluaran mulai"
                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 whitespace-nowrap">
              <span>Sampai</span>
              <input
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                aria-label="Tanggal pengeluaran akhir"
                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
              />
            </label>
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="text-xs font-semibold text-[#033367] hover:underline whitespace-nowrap"
              >
                Reset tanggal
              </button>
            )}
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, posisi, cabang, ID, atau detail..."
                className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                exportClaimsToCsv(filteredClaims, { startDate, endDate })
              }
              disabled={filteredClaims.length === 0}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#033367] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        {isRefreshing && (
          <div
            role="status"
            className="flex items-center gap-2.5 border-b border-[#ef8423]/25 bg-[#fde7c2]/45 px-5 py-2.5 text-xs font-medium text-[#0a172e]"
          >
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#ef8423]" />
            <span>Memperbarui antrean reimbursement terbaru...</span>
          </div>
        )}

        {isLoading || (isRefreshing && filteredClaims.length === 0) ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                className="h-11 w-full animate-pulse rounded bg-slate-100"
              />
            ))}
          </div>
        ) : filteredClaims.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-2">
            <p className="text-sm font-semibold text-[#0a172e]">
              Tidak ada pengajuan pada kategori ini
            </p>
            <p className="text-xs text-slate-500">
              Coba pilih tab &ldquo;Semua Klaim&rdquo; atau ubah kata kunci pencarian.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-200">
              {paginatedClaims.map((claim) => {
                const profile = userByEmail.get(
                  claim.employeeEmail.toLowerCase()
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
                const actionNeeded = needsMyAction(claim);

                return (
                  <div key={claim.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-[#0a172e]">
                            {claim.id}
                          </span>
                          <span className="text-slate-300">·</span>
                          <OverallStatusText status={claim.overallStatus} />
                        </div>
                        <p className="font-semibold text-[#0a172e] mt-1 truncate">
                          {profile?.fullName || claim.employeeName}
                        </p>
                        {hrMeta && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {hrMeta}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                          {formatDateId(claim.expenseDate)} · {claim.category}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-[#0a172e] tabular-nums shrink-0">
                        {formatRupiah(claim.amount)}
                      </span>
                    </div>

                    <p className="text-[#272422] line-clamp-2 leading-relaxed">
                      {claim.reason}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span>
                          Admin Finance:{' '}
                          <strong className="text-[#0a172e]">
                            {claim.statusAdmin1 === 'APPROVED'
                              ? 'ACC'
                              : claim.statusAdmin1 === 'REJECTED'
                              ? 'Ditolak'
                              : 'Menunggu'}
                          </strong>
                        </span>
                        <span>
                          Admin HRGA:{' '}
                          <strong className="text-[#0a172e]">
                            {claim.statusAdmin2 === 'APPROVED'
                              ? 'ACC'
                              : claim.statusAdmin2 === 'REJECTED'
                              ? 'Ditolak'
                              : 'Menunggu'}
                          </strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(claim, profile)}
                          disabled={downloadingPdfId === claim.id}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#272422] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                        >
                          <FileDown className="h-3.5 w-3.5 text-[#033367]" />
                          <span>
                            {downloadingPdfId === claim.id ? '...' : 'PDF'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onInspectClaim(claim)}
                          className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            actionNeeded
                              ? 'bg-[#ef8423] text-white hover:bg-[#d97318]'
                              : 'border border-slate-300 bg-white text-[#033367] hover:bg-slate-50'
                          }`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>
                            {actionNeeded ? 'Tinjau & Bukti' : 'Detail'}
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
                    <th className="px-5 py-3 whitespace-nowrap">ID & Tanggal</th>
                    <th className="px-4 py-3 whitespace-nowrap">Karyawan</th>
                    <th className="px-4 py-3 whitespace-nowrap">Kategori & Detail</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Nominal</th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      Status Admin Finance
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      Status Admin HRGA
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">Status Akhir</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">Tinjau</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {isRefreshing && (
                    <tr aria-hidden="true" className="bg-[#fde7c2]/20">
                      <td className="px-5 py-3">
                        <div className="h-3.5 w-20 animate-pulse rounded bg-slate-200" />
                        <div className="mt-1.5 h-3 w-24 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-3">
                        <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
                        <div className="mt-1.5 h-3 w-36 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-3">
                        <div className="h-3.5 w-24 animate-pulse rounded bg-slate-200" />
                        <div className="mt-1.5 h-3 w-40 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-3">
                        <div className="ml-auto h-3.5 w-24 animate-pulse rounded bg-slate-200" />
                      </td>
                      <td className="px-4 py-3">
                        <div className="h-3.5 w-20 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-3">
                        <div className="h-3.5 w-20 animate-pulse rounded bg-slate-100" />
                      </td>
                      <td className="px-4 py-3">
                        <div className="h-3.5 w-20 animate-pulse rounded bg-slate-200" />
                      </td>
                      <td className="px-5 py-3">
                        <div className="ml-auto h-6 w-20 animate-pulse rounded bg-slate-100" />
                      </td>
                    </tr>
                  )}
                  {paginatedClaims.map((claim) => {
                    const profile = userByEmail.get(
                      claim.employeeEmail.toLowerCase()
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

                    return (
                      <tr
                        key={claim.id}
                        className="transition-colors hover:bg-slate-50/80"
                      >
                        <td className="px-5 py-3 align-top whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#0a172e]">
                            {claim.id}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                            {formatDateId(claim.expenseDate)}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <p className="font-semibold text-[#0a172e]">
                            {profile?.fullName || claim.employeeName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {claim.employeeEmail}
                          </p>
                          {hrMeta && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {hrMeta}
                            </p>
                          )}
                        </td>
                      <td className="px-4 py-3 align-top max-w-xs">
                        <p className="font-semibold text-[#033367]">
                          {claim.category}
                        </p>
                        <p className="text-[#272422] line-clamp-2 mt-0.5">
                          {claim.reason}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        <p className="font-mono font-semibold text-[#0a172e] tabular-nums">
                          {formatRupiah(claim.amount)}
                        </p>
                        {(claim.bankName || claim.bankAccountNumber) && (
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                            {[claim.bankName, claim.bankAccountNumber]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <AdminApprovalCell
                          status={claim.statusAdmin1}
                          adminLabel="Admin Finance"
                        />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <AdminApprovalCell
                          status={claim.statusAdmin2}
                          adminLabel="Admin HRGA"
                        />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <OverallStatusText status={claim.overallStatus} />
                      </td>
                      <td className="px-5 py-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(claim, profile)}
                            disabled={downloadingPdfId === claim.id}
                            title="Unduh riwayat ini sebagai PDF"
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#272422] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                          >
                            <FileDown className="h-3.5 w-3.5 text-[#033367]" />
                            <span>
                              {downloadingPdfId === claim.id ? 'PDF...' : 'PDF'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onInspectClaim(claim)}
                            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              needsMyAction(claim)
                                ? 'bg-[#ef8423] text-white hover:bg-[#d97318]'
                                : 'border border-slate-300 bg-white text-[#033367] hover:bg-slate-50'
                            }`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>
                              {needsMyAction(claim) ? 'Tinjau & Bukti' : 'Detail'}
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

        {!isLoading && filteredClaims.length > 0 && (
          <PaginationBar
            totalItems={filteredClaims.length}
            currentPage={safePage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        )}
      </div>
    </div>
  );
};

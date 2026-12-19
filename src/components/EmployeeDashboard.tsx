import React, { useEffect, useMemo, useState } from 'react';
import { Eye, FilePlus2, Loader2, Pencil, Search } from 'lucide-react';
import { OverallStatus, ReimbursementClaim } from '../types/reimbursement';
import { formatDateId, formatRupiah } from '../utils/formatters';
import { PaginationBar } from './PaginationBar';
import { SegmentedTabOption, SegmentedTabs } from './SegmentedTabs';
import { AdminApprovalCell, OverallStatusText } from './StatusText';

interface EmployeeDashboardProps {
  claims: ReimbursementClaim[];
  isLoading: boolean;
  isRefreshing?: boolean;
  isReadOnly: boolean;
  onOpenNewClaim: () => void;
  onInspectClaim: (claim: ReimbursementClaim) => void;
  onEditClaim: (claim: ReimbursementClaim) => void;
}

type FilterOption = 'ALL' | 'Menunggu' | 'Disetujui' | 'Ditolak';

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({
  claims,
  isLoading,
  isRefreshing = false,
  isReadOnly,
  onOpenNewClaim,
  onInspectClaim,
  onEditClaim,
}) => {
  const readOnlyTitle = isReadOnly
    ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
    : undefined;
  const [statusFilter, setStatusFilter] = useState<FilterOption>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const metrics = useMemo(() => {
    const totalCount = claims.length;
    const waitingCount = claims.filter(
      (c) =>
        c.overallStatus === 'Menunggu Admin HRGA' ||
        c.overallStatus === 'Menunggu Tim Finance'
    ).length;
    const approvedClaims = claims.filter((c) => c.overallStatus === 'Disetujui');
    const approvedNominal = approvedClaims.reduce((sum, c) => sum + c.amount, 0);
    const rejectedCount = claims.filter(
      (c) => c.overallStatus === 'Ditolak'
    ).length;
    return {
      totalCount,
      waitingCount,
      approvedCount: approvedClaims.length,
      approvedNominal,
      rejectedCount,
    };
  }, [claims]);

  const filteredClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return claims.filter((c) => {
      if (statusFilter === 'Menunggu') {
        if (
          c.overallStatus !== 'Menunggu Admin HRGA' &&
          c.overallStatus !== 'Menunggu Tim Finance'
        ) {
          return false;
        }
      } else if (statusFilter !== 'ALL' && c.overallStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.reason.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.bankName.toLowerCase().includes(q) ||
        c.bankAccountNumber.toLowerCase().includes(q)
      );
    });
  }, [claims, statusFilter, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredClaims.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedClaims = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredClaims.slice(start, start + pageSize);
  }, [filteredClaims, safePage, pageSize]);

  const filterButtons: Array<SegmentedTabOption<FilterOption>> = [
    { value: 'ALL', label: 'Semua' },
    {
      value: 'Menunggu',
      label: 'Menunggu',
      title: 'Pemeriksaan kelayakan HRGA lalu persetujuan Finance',
    },
    { value: 'Disetujui', label: 'Disetujui' },
    { value: 'Ditolak', label: 'Ditolak' },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-lg border border-slate-200 bg-white px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">Total Riwayat Saya</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#0a172e] tabular-nums">
            {metrics.totalCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Hanya riwayat akun Anda</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">Menunggu Approval</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#ef8423] tabular-nums">
            {metrics.waitingCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Menunggu keputusan Admin Finance
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">Disetujui</p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-bold text-[#16A34A] tabular-nums truncate">
            {formatRupiah(metrics.approvedNominal)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.approvedCount} pengajuan selesai
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-xs font-medium text-[#272422]">Ditolak</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#DC2626] tabular-nums">
            {metrics.rejectedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.rejectedCount > 0
              ? 'Tersimpan di riwayat akun'
              : 'Tidak ada klaim ditolak'}
          </p>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {isRefreshing && (
          <div
            className="h-1 w-full overflow-hidden bg-[#fde7c2]"
            role="progressbar"
            aria-label="Memperbarui daftar reimbursement"
          >
            <div className="h-full w-1/3 rounded-full bg-[#ef8423] animate-loading-bar" />
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 px-4 sm:px-5 py-3.5 sm:py-4">
          <SegmentedTabs
            options={filterButtons}
            value={statusFilter}
            onChange={setStatusFilter}
            ariaLabel="Filter status reimbursement saya"
          />

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari ID, kategori, atau detail..."
              className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
            />
          </div>
        </div>

        {isRefreshing && (
          <div
            role="status"
            className="flex items-center gap-2.5 border-b border-[#ef8423]/25 bg-[#fde7c2]/45 px-5 py-2.5 text-xs font-medium text-[#0a172e]"
          >
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#ef8423]" />
            <span>Memperbarui daftar reimbursement terbaru...</span>
          </div>
        )}

        {/* Employee Reimbursement History Table */}
        {isLoading || (isRefreshing && filteredClaims.length === 0) ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="h-11 w-full animate-pulse rounded bg-slate-100"
              />
            ))}
          </div>
        ) : filteredClaims.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            <p className="text-sm font-semibold text-[#0a172e]">
              {claims.length === 0
                ? 'Belum ada riwayat pengajuan reimbursement'
                : 'Tidak ada klaim yang cocok dengan filter'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {claims.length === 0
                ? 'Ajukan klaim pengeluaran pertama Anda dengan melampirkan foto struk atau dokumen bukti.'
                : 'Ubah kata kunci pencarian atau pilih tab status Semua untuk melihat riwayat Anda.'}
            </p>
            {claims.length === 0 && (
              <button
                type="button"
                onClick={onOpenNewClaim}
                disabled={isReadOnly}
                title={readOnlyTitle}
                className="inline-flex items-center gap-2 rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Ajukan Reimbursement Pertama</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-200">
              {paginatedClaims.map((claim) => (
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

                  {claim.overallStatus === 'Ditolak' &&
                    (claim.admin1Note || claim.admin2Note) && (
                      <p className="text-[11px] text-[#DC2626]">
                        Alasan ditolak: {claim.admin1Note || claim.admin2Note}
                      </p>
                    )}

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

                    <button
                      type="button"
                      onClick={() => onInspectClaim(claim)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#033367] hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Eye className="h-3 w-3" />
                      <span>Detail</span>
                    </button>
                    {claim.statusAdmin1 === 'PENDING' &&
                      claim.statusAdmin2 === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => onEditClaim(claim)}
                          disabled={isReadOnly}
                          title={readOnlyTitle}
                          className="inline-flex items-center gap-1 rounded border border-[#ef8423]/50 bg-[#fde7c2]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#9a4d0b] hover:bg-[#fde7c2] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop / Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="px-5 py-3 whitespace-nowrap">ID & Tanggal</th>
                    <th className="px-4 py-3 whitespace-nowrap">Kategori & Detail</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Nominal</th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      Status Admin Finance
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      Status Admin HRGA
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">Status Akhir</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">Aksi</th>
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
                        <div className="ml-auto h-6 w-16 animate-pulse rounded bg-slate-100" />
                      </td>
                    </tr>
                  )}
                  {paginatedClaims.map((claim) => (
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
                      <td className="px-4 py-3 align-top max-w-xs">
                        <p className="font-semibold text-[#033367]">
                          {claim.category}
                        </p>
                        <p className="text-[#272422] line-clamp-2 mt-0.5">
                          {claim.reason}
                        </p>
                        {claim.overallStatus === 'Ditolak' &&
                          (claim.admin1Note || claim.admin2Note) && (
                            <p className="mt-1 text-[11px] text-[#DC2626]">
                              Alasan ditolak: {claim.admin1Note || claim.admin2Note}
                            </p>
                          )}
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
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectClaim(claim)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#033367] hover:bg-slate-50"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Detail</span>
                          </button>
                          {claim.statusAdmin1 === 'PENDING' &&
                            claim.statusAdmin2 === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => onEditClaim(claim)}
                                disabled={isReadOnly}
                                title={readOnlyTitle}
                                className="inline-flex items-center gap-1 rounded border border-[#ef8423]/50 bg-[#fde7c2]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#9a4d0b] hover:bg-[#fde7c2] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Edit</span>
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

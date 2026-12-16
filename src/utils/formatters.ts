import {
  ApprovalStatus,
  OverallStatus,
  OvertimeOverallStatus,
  OvertimeRecord,
  ReimbursementClaim,
  WhitelistUser,
} from '../types/reimbursement';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDateId(dateStr: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatDateTimeId(dateStr: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function computeOverallStatus(
  statusAdmin1: ApprovalStatus,
  statusAdmin2: ApprovalStatus
): OverallStatus {
  if (statusAdmin1 === 'REJECTED' || statusAdmin2 === 'REJECTED') {
    return 'Ditolak';
  }
  if (statusAdmin1 === 'APPROVED') {
    return 'Disetujui';
  }
  return statusAdmin2 === 'APPROVED'
    ? 'Menunggu Tim Finance'
    : 'Menunggu Admin HRGA';
}

export function computeOvertimeOverallStatus(
  statusSupervisor: ApprovalStatus
): OvertimeOverallStatus {
  if (statusSupervisor === 'REJECTED') return 'Ditolak Atasan';
  if (statusSupervisor === 'APPROVED') return 'Disetujui';
  return 'Menunggu Atasan';
}

export function calculateOvertimeDuration(
  startTime: string,
  endTime: string
): { minutes: number; hours: number; isInvalidRange: boolean } {
  const startMatch = /^(\d{1,2}):(\d{2})$/.exec(startTime.trim());
  const endMatch = /^(\d{1,2}):(\d{2})$/.exec(endTime.trim());
  if (!startMatch || !endMatch) {
    return { minutes: 0, hours: 0, isInvalidRange: false };
  }

  const startHour = Number(startMatch[1]);
  const startMin = Number(startMatch[2]);
  const endHour = Number(endMatch[1]);
  const endMin = Number(endMatch[2]);

  if (
    startHour > 23 ||
    endHour > 23 ||
    startMin > 59 ||
    endMin > 59
  ) {
    return { minutes: 0, hours: 0, isInvalidRange: true };
  }

  const startTotal = startHour * 60 + startMin;
  const endTotal = endHour * 60 + endMin;

  if (endTotal <= startTotal) {
    return { minutes: 0, hours: 0, isInvalidRange: true };
  }

  const diffMinutes = endTotal - startTotal;

  return {
    minutes: diffMinutes,
    hours: Number((diffMinutes / 60).toFixed(6)),
    isInvalidRange: false,
  };
}

export function getOvertimeSeconds(
  durationHours: number,
  durationMinutes?: number
): number {
  const safeHours = Number.isFinite(durationHours) ? Math.max(0, durationHours) : 0;
  if (
    typeof durationMinutes === 'number' &&
    Number.isFinite(durationMinutes) &&
    Math.abs(safeHours - durationMinutes / 60) >= 0.001
  ) {
    return Math.max(0, Math.round(durationMinutes * 60));
  }
  return Math.max(0, Math.round(safeHours * 3600));
}

export function splitSecondsToHms(totalSeconds: number): {
  hours: number;
  minutes: number;
  seconds: number;
} {
  const safe = Math.max(0, Math.round(totalSeconds || 0));
  return {
    hours: Math.floor(safe / 3600),
    minutes: Math.floor((safe % 3600) / 60),
    seconds: safe % 60,
  };
}

export function formatDurationFromSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds || 0));
  if (safe === 0) return '0 menit';
  const { hours, minutes, seconds } = splitSecondsToHms(safe);
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} jam`);
  if (minutes > 0) parts.push(`${minutes} menit`);
  if (seconds > 0) parts.push(`${seconds} detik`);
  return parts.join(' ');
}

export function formatOvertimeDuration(
  durationHours: number,
  durationMinutes?: number
): string {
  return formatDurationFromSeconds(
    getOvertimeSeconds(durationHours, durationMinutes)
  );
}

export function formatHoursCompact(durationHours: number): string {
  const safe = Number.isFinite(durationHours) ? Math.max(0, durationHours) : 0;
  return `${Number(safe.toFixed(4)).toString()} jam`;
}

export function formatDurationId(minutes: number): string {
  return formatDurationFromSeconds(Math.max(0, Math.round((minutes || 0) * 60)));
}

export function formatHoursDecimal(minutes: number): string {
  const hrs = (Math.max(0, minutes || 0) / 60);
  return formatHoursCompact(hrs);
}

export const MAX_REIMBURSEMENT_AMOUNT = 1_000_000;
export const DEFAULT_OVERTIME_UMP_JAKARTA = 5729876;
export const DEFAULT_OVERTIME_PAY_PERCENT = 70;
export const OVERTIME_DIVISOR_HOURS = 173;

export function computeOvertimeHourlyRate(
  umpJakarta = DEFAULT_OVERTIME_UMP_JAKARTA
): number {
  const ump =
    Number.isFinite(umpJakarta) && umpJakarta > 0
      ? umpJakarta
      : DEFAULT_OVERTIME_UMP_JAKARTA;
  return ump / OVERTIME_DIVISOR_HOURS;
}

export function computeOvertimePay(
  durationHours: number,
  umpJakarta = DEFAULT_OVERTIME_UMP_JAKARTA
): number {
  const hrs = Number.isFinite(durationHours) ? Math.max(0, durationHours) : 0;
  return Math.round(computeOvertimeHourlyRate(umpJakarta) * hrs);
}

export function approvalLabelId(status: ApprovalStatus): string {
  switch (status) {
    case 'APPROVED':
      return 'Disetujui';
    case 'REJECTED':
      return 'Ditolak';
    default:
      return 'Menunggu';
  }
}

export function generateClaimId(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `RMB-${y}${m}${d}-${rand}`;
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface CsvDateRange {
  startDate?: string;
  endDate?: string;
}

function getCsvDateSuffix(dateRange?: CsvDateRange): string {
  if (!dateRange?.startDate && !dateRange?.endDate) return '';
  return `${dateRange.startDate || 'awal'}-${dateRange.endDate || 'akhir'}`;
}

export function isDateWithinRange(
  dateValue: string,
  startDate: string,
  endDate: string
): boolean {
  if (!startDate && !endDate) return true;
  if (!dateValue) return false;
  return (!startDate || dateValue >= startDate) &&
    (!endDate || dateValue <= endDate);
}

export function exportClaimsToCsv(
  claims: ReimbursementClaim[],
  dateRange?: CsvDateRange
): void {
  const headers = [
    'ID Klaim',
    'Tanggal Pengajuan',
    'Nama Karyawan',
    'Email Karyawan',
    'Tanggal Pengeluaran',
    'Kategori',
    'Nominal (IDR)',
    'Nama Bank',
    'No. Rekening',
    'Detail Reimbursement',
    'Status Admin Finance',
    'Catatan Admin Finance',
    'Status Admin HRGA',
    'Catatan Admin HRGA',
    'Status Akhir',
    'Revisi Ke',
    'Link Bukti Drive',
  ];

  const rows = claims.map((c) => {
    const overallStatus =
      c.overallStatus === 'Menunggu Tim Finance'
        ? 'Menunggu Admin Finance'
        : c.overallStatus;

    return [
      c.id,
      c.createdAt,
      c.employeeName,
      c.employeeEmail,
      c.expenseDate,
      c.category,
      c.amount,
      c.bankName,
      c.bankAccountNumber,
      c.reason,
      c.statusAdmin1,
      c.admin1Note,
      c.statusAdmin2,
      c.admin2Note,
      overallStatus,
      c.revisionCount,
      c.receiptUrl,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const dateSuffix = getCsvDateSuffix(dateRange);
  link.setAttribute(
    'download',
    dateSuffix
      ? `people-space-reimbursement-${dateSuffix}.csv`
      : `people-space-reimbursement-${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatOvertimeClockDuration(
  durationHours: number,
  durationMinutes?: number
): string {
  const totalMinutes = Math.round(
    getOvertimeSeconds(durationHours, durationMinutes) / 60
  );
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}:${String(minutes).padStart(2, '0')}`;
}

export function exportOvertimesToCsv(
  overtimes: OvertimeRecord[],
  hrName: string,
  users: WhitelistUser[] = [],
  umpJakarta = DEFAULT_OVERTIME_UMP_JAKARTA,
  dateRange?: CsvDateRange
): void {
  const userMap = new Map<string, WhitelistUser>();
  users.forEach((u) => userMap.set(u.email.toLowerCase(), u));

  const headers = [
    'ID Overtime',
    'Tanggal Diajukan',
    'Nama Karyawan',
    'Email Karyawan',
    'Organization',
    'Job Position',
    'Branch Name',
    'Nama Bank',
    'Nomor Rekening',
    'Tanggal Overtime',
    'Jam Mulai',
    'Jam Selesai',
    'Jam Diajukan',
    'Total Jam Disetujui',
    'Durasi Diajukan',
    'Durasi Disetujui',
    'Total Bayaran (IDR)',
    'Detail Overtime',
    'Email Atasan',
    'Status Atasan',
    'Catatan Atasan',
    'Status Akhir',
    'Link Bukti Drive',
  ];

  const rows = overtimes.map((o) => {
    const profile = userMap.get(o.employeeEmail.toLowerCase());
    const requestedHours =
      typeof o.requestedDurationHours === 'number' &&
      Number.isFinite(o.requestedDurationHours)
        ? o.requestedDurationHours
        : o.durationHours;
    const requestedMinutes =
      Math.abs(requestedHours - o.durationHours) < 0.0005
        ? o.durationMinutes
        : undefined;
    const totalPay =
      o.overallStatus === 'Disetujui' &&
      typeof o.totalBayaran === 'number' &&
      Number.isFinite(o.totalBayaran)
        ? o.totalBayaran
        : computeOvertimePay(o.durationHours, umpJakarta);
    return [
      o.id,
      o.createdAt,
      profile?.fullName || o.employeeName,
      o.employeeEmail,
      profile?.organization || '',
      profile?.jobPosition || '',
      profile?.branchName || '',
      o.bankName,
      o.bankAccountNumber,
      o.overtimeDate,
      o.startTime,
      o.endTime,
      Number(requestedHours.toFixed(4)),
      Number(o.durationHours.toFixed(4)),
      formatOvertimeClockDuration(requestedHours, requestedMinutes),
      formatOvertimeClockDuration(o.durationHours, o.durationMinutes),
      totalPay,
      o.reason,
      o.supervisorEmail,
      o.statusSupervisor,
      o.supervisorNote,
      o.overallStatus,
      o.evidenceUrl,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const dateSuffix = getCsvDateSuffix(dateRange);
  link.setAttribute(
    'download',
    dateSuffix
      ? `people-space-overtime-${dateSuffix}.csv`
      : `people-space-overtime-${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

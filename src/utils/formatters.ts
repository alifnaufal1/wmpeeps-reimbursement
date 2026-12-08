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
  if (statusAdmin1 === 'REJECTED') {
    return 'Ditolak';
  }
  if (statusAdmin1 === 'APPROVED') {
    return 'Disetujui';
  }
  if (statusAdmin2 === 'APPROVED' || statusAdmin2 === 'REJECTED') {
    return 'Menunggu Admin 1';
  }
  return 'Menunggu';
}

export function computeOvertimeOverallStatus(
  statusSupervisor: ApprovalStatus,
  statusHr: ApprovalStatus,
  supervisorEmail = ''
): OvertimeOverallStatus {
  const hasSup = Boolean(supervisorEmail.trim());
  if (!hasSup) {
    if (statusHr === 'REJECTED') return 'Ditolak HR';
    if (statusHr === 'APPROVED') return 'Disetujui';
    return 'Menunggu HR';
  }
  if (statusSupervisor === 'REJECTED') return 'Ditolak Atasan';
  if (statusSupervisor === 'APPROVED') return 'Disetujui';
  if (statusHr === 'APPROVED' || statusHr === 'REJECTED') {
    return 'Menunggu Atasan';
  }
  return 'Menunggu';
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
    hours: Number((diffMinutes / 60).toFixed(2)),
    isInvalidRange: false,
  };
}

export function formatDurationId(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes || 0));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs > 0 && mins > 0) return `${hrs} jam ${mins} menit`;
  if (hrs > 0) return `${hrs} jam`;
  return `${mins} menit`;
}

export function formatHoursDecimal(minutes: number): string {
  const hrs = (Math.max(0, minutes || 0) / 60).toFixed(2);
  return `${hrs} jam`;
}

export const DEFAULT_OVERTIME_UMP_JAKARTA = 5729876;
export const DEFAULT_OVERTIME_PAY_PERCENT = 70;

export function computeOvertimePay(
  durationHours: number,
  umpJakarta = DEFAULT_OVERTIME_UMP_JAKARTA,
  payPercent = DEFAULT_OVERTIME_PAY_PERCENT
): number {
  const hrs = Number.isFinite(durationHours) ? Math.max(0, durationHours) : 0;
  const ump = Number.isFinite(umpJakarta) && umpJakarta > 0 ? umpJakarta : DEFAULT_OVERTIME_UMP_JAKARTA;
  const pct = Number.isFinite(payPercent) && payPercent >= 0 ? payPercent : DEFAULT_OVERTIME_PAY_PERCENT;
  return Math.round(hrs * ump * (pct / 100));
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

export function exportClaimsToCsv(
  claims: ReimbursementClaim[],
  admin1Name: string,
  admin2Name: string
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
    `Status Admin 1 (${admin1Name})`,
    'Catatan Admin 1',
    `Status Admin 2 (${admin2Name})`,
    'Catatan Admin 2',
    'Status Akhir',
    'Revisi Ke',
    'Link Bukti Drive',
  ];

  const rows = claims.map((c) =>
    [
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
      c.overallStatus,
      c.revisionCount,
      c.receiptUrl,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csvContent = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `people-space-reimbursement-${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportOvertimesToCsv(
  overtimes: OvertimeRecord[],
  hrName: string,
  users: WhitelistUser[] = []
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
    'Tanggal Overtime',
    'Jam Mulai',
    'Jam Selesai',
    'Durasi (Menit)',
    'Jam Diajukan',
    'Total Jam Disetujui',
    'Total Bayaran (IDR)',
    'Detail Overtime',
    'Email Atasan',
    'Status Atasan',
    'Catatan Atasan',
    `Status HR (${hrName})`,
    'Catatan HR',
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
    const totalPay =
      typeof o.totalBayaran === 'number' && Number.isFinite(o.totalBayaran)
        ? o.totalBayaran
        : computeOvertimePay(o.durationHours);
    return [
      o.id,
      o.createdAt,
      profile?.fullName || o.employeeName,
      o.employeeEmail,
      profile?.organization || '',
      profile?.jobPosition || '',
      profile?.branchName || '',
      o.overtimeDate,
      o.startTime,
      o.endTime,
      o.durationMinutes,
      requestedHours.toFixed(2),
      o.durationHours.toFixed(2),
      totalPay,
      o.reason,
      o.supervisorEmail,
      o.statusSupervisor,
      o.supervisorNote,
      o.statusHr,
      o.hrNote,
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
  link.setAttribute(
    'download',
    `people-space-overtime-${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

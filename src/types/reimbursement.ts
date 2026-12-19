export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type OverallStatus =
  | 'Menunggu Admin HRGA'
  | 'Menunggu Tim Finance'
  | 'Disetujui'
  | 'Ditolak';

export type OvertimeOverallStatus =
  | 'Menunggu Atasan'
  | 'Disetujui'
  | 'Ditolak Atasan';

export type UserRole = 'karyawan' | 'admin_1' | 'admin_2' | 'hr';

export type ResolvedSessionRole =
  | 'super_admin'
  | 'admin_1'
  | 'admin_2'
  | 'hr'
  | 'setup_owner'
  | 'karyawan'
  | 'unregistered';

export type ExpenseCategory =
  | 'Operation Bisnis'
  | 'Perjalanan Dinas'
  | 'Event'
  | 'Marketing'
  | 'Training'
  | 'Meeting';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Operation Bisnis',
  'Perjalanan Dinas',
  'Event',
  'Marketing',
  'Training',
  'Meeting',
];

export interface ReimbursementClaim {
  rowIndex: number; // 1-based row number in Google Sheet
  id: string;
  createdAt: string;
  updatedAt: string;
  employeeEmail: string;
  employeeName: string;
  expenseDate: string;
  category: ExpenseCategory | string;
  amount: number;
  reason: string;
  receiptFileId: string;
  receiptUrl: string;
  receiptName: string;
  receiptMime: string;
  statusAdmin1: ApprovalStatus; // Finance
  admin1Note: string;
  admin1ActedAt: string;
  statusAdmin2: ApprovalStatus; // HRGA
  admin2Note: string;
  admin2ActedAt: string;
  overallStatus: OverallStatus;
  revisionCount: number;
  bankName: string;
  bankAccountNumber: string;
}

export interface OvertimeRecord {
  rowIndex: number;
  id: string;
  createdAt: string;
  updatedAt: string;
  employeeEmail: string;
  employeeName: string;
  supervisorEmail: string;
  overtimeDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  durationHours: number;
  reason: string;
  evidenceFileId: string;
  evidenceUrl: string;
  evidenceName: string;
  evidenceMime: string;
  statusSupervisor: ApprovalStatus;
  supervisorNote: string;
  supervisorActedAt: string;
  overallStatus: OvertimeOverallStatus;
  totalBayaran?: number;
  requestedDurationHours?: number;
  adjustmentHistory?: OvertimeAdjustment[];
  bankName: string;
  bankAccountNumber: string;
}

export interface OvertimeAdjustment {
  previousDurationHours: number;
  newDurationHours: number;
  note: string;
  actedAt: string;
  actorEmail: string;
}

export interface WhitelistUser {
  rowIndex?: number;
  fullName: string;
  organization: string;
  jobPosition: string;
  jobLevel: string;
  email: string;
  branchName: string;
  role: UserRole;
  active: boolean;
  supervisorEmail?: string;
  bankName?: string;
  bankAccountNumber?: string;
}

export interface AppConfig {
  spreadsheetId: string;
  driveFolderId: string;
  overtimeDriveFolderId: string;
  companyName: string;
  admin1Email: string;
  admin1Name: string;
  admin2Email: string;
  admin2Name: string;
  hrOvertimeEmail: string;
  hrOvertimeName: string;
  appsScriptUrl: string;
  ownerEmail: string;
  superAdminEmail?: string;
  overtimeUmpJakarta?: number;
  overtimePayPercent?: number;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
}

export interface WorkspaceBundle {
  config: AppConfig;
  users: WhitelistUser[];
  claims: ReimbursementClaim[];
  overtimes: OvertimeRecord[];
  resolvedRole: ResolvedSessionRole;
  isSupervisor: boolean;
  hasOvertimeApprover?: boolean;
  currentUserProfile: WhitelistUser | null;
}

export interface ClaimFormPayload {
  expenseDate: string;
  category: ExpenseCategory;
  amount: number;
  reason: string;
  bankName: string;
  bankAccountNumber: string;
  file: File | null;
}

export interface OvertimeFormPayload {
  overtimeDate: string;
  startTime: string;
  endTime: string;
  reason: string;
  bankName: string;
  bankAccountNumber: string;
  file: File | null;
}

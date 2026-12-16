import {
  AppConfig,
  ClaimFormPayload,
  OvertimeRecord,
  OvertimeFormPayload,
  ReimbursementClaim,
  WhitelistUser,
  WorkspaceBundle,
} from '../types/reimbursement';
import { computeOverallStatus } from '../utils/formatters';
import { ACTIVE_FIREBASE_CONFIG } from './firebaseAuth';

const PROJECT_SCOPE = (ACTIVE_FIREBASE_CONFIG.projectId || 'default')
  .toLowerCase()
  .replace(/[^a-z0-9_-]/g, '_');
const STORAGE_SCRIPT_URL_KEY = `wm_peeps_script_url_${PROJECT_SCOPE}`;
const STORAGE_ENV_URL_KEY = `wm_peeps_script_env_${PROJECT_SCOPE}`;

export function getEnvScriptUrl(): string {
  const fromEnv =
    (import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined) || '';
  const trimmed = fromEnv.trim();
  return trimmed && isValidAppsScriptUrl(trimmed) ? trimmed : '';
}

export function getStoredScriptUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('scriptUrl');
  if (fromQuery && isValidAppsScriptUrl(fromQuery)) {
    const clean = fromQuery.trim();
    window.localStorage.setItem(STORAGE_SCRIPT_URL_KEY, clean);
    return clean;
  }

  const fromEnv = getEnvScriptUrl();
  const lastSyncedEnv = window.localStorage.getItem(STORAGE_ENV_URL_KEY) || '';
  if (fromEnv && fromEnv !== lastSyncedEnv) {
    window.localStorage.setItem(STORAGE_ENV_URL_KEY, fromEnv);
    window.localStorage.setItem(STORAGE_SCRIPT_URL_KEY, fromEnv);
    return fromEnv;
  }

  const fromStorage = window.localStorage.getItem(STORAGE_SCRIPT_URL_KEY) || '';
  if (fromStorage) return fromStorage;
  return fromEnv;
}

export function setStoredScriptUrl(url: string): void {
  if (typeof window === 'undefined') return;
  const clean = url.trim();
  if (clean) {
    window.localStorage.setItem(STORAGE_SCRIPT_URL_KEY, clean);
  }
}

export function clearStoredScriptUrl(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_SCRIPT_URL_KEY);
}

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://script.google.com/macros/s/') &&
    trimmed.includes('/exec')
  );
}

export function parseDriveFolderId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/folders\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

async function callAppsScript<T extends { ok: boolean; error?: string }>(
  scriptUrl: string,
  payload: Record<string, unknown>
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      // text/plain avoids CORS OPTIONS preflight which Google Apps Script does not support
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Gagal menghubungi server Kode.gs. Pastikan Web App sudah di-deploy dengan akses "Anyone" dan URL berakhiran /exec.'
    );
  }

  if (!res.ok) {
    throw new Error(`Apps Script merespons status ${res.status}.`);
  }

  const data = (await res.json()) as T;
  if (!data.ok) {
    throw new Error(data.error || 'Terjadi kesalahan pada Google Apps Script.');
  }
  return data;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file bukti.'));
    reader.readAsDataURL(file);
  });
}

function base64ToObjectUrl(base64: string, mimeType?: string): string {
  const byteChars = atob(base64);
  const byteNumbers = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  const blob = new Blob([byteArray], {
    type: mimeType || 'application/octet-stream',
  });
  return URL.createObjectURL(blob);
}

export async function pingAppsScript(
  scriptUrl: string
): Promise<{ spreadsheetId: string; spreadsheetTitle: string }> {
  const res = await callAppsScript<{
    ok: boolean;
    error?: string;
    spreadsheetId: string;
    spreadsheetTitle: string;
  }>(scriptUrl, { action: 'ping' });
  return {
    spreadsheetId: res.spreadsheetId,
    spreadsheetTitle: res.spreadsheetTitle,
  };
}

export async function loadWorkspaceBundle(
  scriptUrl: string,
  idToken: string
): Promise<WorkspaceBundle> {
  const res = await callAppsScript<{
    ok: boolean;
    error?: string;
    bundle: WorkspaceBundle;
  }>(scriptUrl, {
    action: 'getWorkspaceBundle',
    idToken,
  });
  return {
    ...res.bundle,
    claims: (res.bundle.claims || []).map((c) => ({
      ...c,
      overallStatus: computeOverallStatus(c.statusAdmin1, c.statusAdmin2),
    })),
    overtimes: res.bundle.overtimes || [],
    isSupervisor: Boolean(res.bundle.isSupervisor),
  };
}

export async function submitNewClaim(
  scriptUrl: string,
  idToken: string,
  payload: ClaimFormPayload
): Promise<string> {
  if (!payload.file) {
    throw new Error('File bukti pengeluaran wajib dilampirkan.');
  }
  const fileBase64 = await fileToBase64(payload.file);
  const res = await callAppsScript<{ ok: boolean; error?: string; id: string }>(
    scriptUrl,
    {
      action: 'submitClaim',
      idToken,
      expenseDate: payload.expenseDate,
      category: payload.category,
      amount: payload.amount,
      reason: payload.reason.trim(),
      bankName: payload.bankName.trim(),
      bankAccountNumber: payload.bankAccountNumber.trim(),
      fileBase64,
      fileName: payload.file.name,
      fileMime: payload.file.type || 'application/octet-stream',
    }
  );
  return res.id;
}

export async function submitRevisionClaim(
  scriptUrl: string,
  idToken: string,
  existingClaim: ReimbursementClaim,
  payload: ClaimFormPayload
): Promise<void> {
  const fileBase64 = payload.file ? await fileToBase64(payload.file) : '';
  await callAppsScript<{ ok: boolean; error?: string }>(scriptUrl, {
    action: 'reviseClaim',
    idToken,
    claimId: existingClaim.id,
    expenseDate: payload.expenseDate,
    category: payload.category,
    amount: payload.amount,
    reason: payload.reason.trim(),
    bankName: payload.bankName.trim(),
    bankAccountNumber: payload.bankAccountNumber.trim(),
    fileBase64,
    fileName: payload.file?.name || '',
    fileMime: payload.file?.type || '',
  });
}

export async function submitAdminDecision(
  scriptUrl: string,
  idToken: string,
  claimId: string,
  decision: 'APPROVED' | 'REJECTED',
  note: string
): Promise<void> {
  await callAppsScript<{ ok: boolean; error?: string }>(scriptUrl, {
    action: 'adminDecision',
    idToken,
    claimId,
    decision,
    note: note.trim(),
  });
}

export async function fetchReceiptPreview(
  scriptUrl: string,
  idToken: string,
  claimId: string
): Promise<{ objectUrl: string | null; externalOnly: boolean; receiptUrl: string }> {
  const res = await callAppsScript<{
    ok: boolean;
    error?: string;
    externalOnly: boolean;
    base64?: string;
    mimeType?: string;
    receiptUrl: string;
  }>(scriptUrl, {
    action: 'getReceiptPreview',
    idToken,
    claimId,
  });

  if (res.externalOnly || !res.base64) {
    return {
      objectUrl: null,
      externalOnly: true,
      receiptUrl: res.receiptUrl,
    };
  }

  return {
    objectUrl: base64ToObjectUrl(res.base64, res.mimeType),
    externalOnly: false,
    receiptUrl: res.receiptUrl,
  };
}

export async function submitNewOvertime(
  scriptUrl: string,
  idToken: string,
  payload: OvertimeFormPayload
): Promise<string> {
  const fileBase64 = payload.file ? await fileToBase64(payload.file) : '';
  const res = await callAppsScript<{ ok: boolean; error?: string; id: string }>(
    scriptUrl,
    {
      action: 'submitOvertime',
      idToken,
      overtimeDate: payload.overtimeDate,
      startTime: payload.startTime,
      endTime: payload.endTime,
      reason: payload.reason.trim(),
      bankName: payload.bankName.trim(),
      bankAccountNumber: payload.bankAccountNumber.trim(),
      fileBase64,
      fileName: payload.file ? payload.file.name : '',
      fileMime: payload.file
        ? payload.file.type || 'application/octet-stream'
        : '',
    }
  );
  return res.id;
}

export async function submitOvertimeEdit(
  scriptUrl: string,
  idToken: string,
  overtime: OvertimeRecord,
  payload: OvertimeFormPayload
): Promise<void> {
  const fileBase64 = payload.file ? await fileToBase64(payload.file) : '';
  await callAppsScript<{ ok: boolean; error?: string }>(scriptUrl, {
    action: 'editOvertime',
    idToken,
    overtimeId: overtime.id,
    overtimeDate: payload.overtimeDate,
    startTime: payload.startTime,
    endTime: payload.endTime,
    reason: payload.reason.trim(),
    bankName: payload.bankName.trim(),
    bankAccountNumber: payload.bankAccountNumber.trim(),
    fileBase64,
    fileName: payload.file?.name || '',
    fileMime: payload.file?.type || '',
  });
}

export async function saveEmployeeBankProfile(
  scriptUrl: string,
  idToken: string,
  bankName: string,
  bankAccountNumber: string
): Promise<void> {
  await callAppsScript<{ ok: boolean; error?: string }>(scriptUrl, {
    action: 'saveEmployeeBankProfile',
    idToken,
    bankName: bankName.trim(),
    bankAccountNumber: bankAccountNumber.trim(),
  });
}

export async function submitOvertimeDecision(
  scriptUrl: string,
  idToken: string,
  overtimeId: string,
  actorType: 'supervisor',
  decision: 'APPROVED' | 'REJECTED',
  note: string,
  approvedHours?: number
): Promise<void> {
  await callAppsScript<{ ok: boolean; error?: string }>(scriptUrl, {
    action: 'overtimeDecision',
    idToken,
    overtimeId,
    actorType,
    decision,
    note: note.trim(),
    ...(decision === 'APPROVED' &&
    typeof approvedHours === 'number' &&
    Number.isFinite(approvedHours)
      ? { approvedHours }
      : {}),
  });
}

export async function adjustApprovedOvertime(
  scriptUrl: string,
  idToken: string,
  overtimeId: string,
  approvedHours: number,
  note: string
): Promise<boolean> {
  const result = await callAppsScript<{
    ok: boolean;
    error?: string;
    notificationSent?: boolean;
  }>(scriptUrl, {
    action: 'adjustApprovedOvertime',
    idToken,
    overtimeId,
    approvedHours,
    note: note.trim(),
  });
  return result.notificationSent !== false;
}

export async function fetchOvertimeEvidencePreview(
  scriptUrl: string,
  idToken: string,
  overtimeId: string
): Promise<{ objectUrl: string | null; externalOnly: boolean; evidenceUrl: string }> {
  const res = await callAppsScript<{
    ok: boolean;
    error?: string;
    externalOnly: boolean;
    base64?: string;
    mimeType?: string;
    evidenceUrl: string;
  }>(scriptUrl, {
    action: 'getOvertimeEvidencePreview',
    idToken,
    overtimeId,
  });

  if (res.externalOnly || !res.base64) {
    return {
      objectUrl: null,
      externalOnly: true,
      evidenceUrl: res.evidenceUrl,
    };
  }

  return {
    objectUrl: base64ToObjectUrl(res.base64, res.mimeType),
    externalOnly: false,
    evidenceUrl: res.evidenceUrl,
  };
}

export async function saveConfigValues(
  scriptUrl: string,
  idToken: string,
  config: AppConfig
): Promise<void> {
  await callAppsScript<{ ok: boolean; error?: string }>(scriptUrl, {
    action: 'saveConfig',
    idToken,
    config,
  });
}

export async function saveWhitelistUsers(
  scriptUrl: string,
  idToken: string,
  users: WhitelistUser[]
): Promise<void> {
  await callAppsScript<{ ok: boolean; error?: string }>(scriptUrl, {
    action: 'saveUsers',
    idToken,
    users,
  });
}

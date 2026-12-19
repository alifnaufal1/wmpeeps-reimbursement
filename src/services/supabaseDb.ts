import {
    AppConfig,
    ApprovalStatus,
    ClaimFormPayload,
    OvertimeAdjustment,
    OvertimeFormPayload,
    OvertimeRecord,
    ReimbursementClaim,
    ResolvedSessionRole,
    UserRole,
    WhitelistUser,
    WorkspaceBundle,
} from '../types/reimbursement';
import {
    calculateOvertimeDuration,
    computeOverallStatus,
    computeOvertimeOverallStatus,
    computeOvertimePay,
    DEFAULT_OVERTIME_PAY_PERCENT,
    DEFAULT_OVERTIME_UMP_JAKARTA,
    formatOvertimeDuration,
    generateClaimId,
    MAX_REIMBURSEMENT_AMOUNT,
} from '../utils/formatters';
import {
    checkDriveBackendHealth,
    sendBackendEmailNotification,
    uploadFileToDriveBackend,
} from './driveApi';
import { getSupabaseClient, type SessionUser } from './supabaseAuth';

export interface LoadedSupabaseWorkspace extends WorkspaceBundle {
    driveConfigured: boolean;
}

const DEFAULT_CONFIG: AppConfig = {
    spreadsheetId: '',
    driveFolderId: '',
    overtimeDriveFolderId: '',
    companyName: 'People Space',
    admin1Email: '',
    admin1Name: 'Admin Finance',
    admin2Email: '',
    admin2Name: 'Admin HRGA',
    hrOvertimeEmail: '',
    hrOvertimeName: 'HR',
    appsScriptUrl: '',
    ownerEmail: 'reimbursement.wmpeeps@gmail.com',
    superAdminEmail: 'reimbursement.wmpeeps@gmail.com',
    overtimeUmpJakarta: DEFAULT_OVERTIME_UMP_JAKARTA,
    overtimePayPercent: DEFAULT_OVERTIME_PAY_PERCENT,
    maintenanceMessage: 'Sistem sedang dalam pemeliharaan untuk pembaruan data. Untuk sementara semua pengguna hanya dapat melihat data dan tidak dapat membuat atau mengubah pengajuan.',
    maintenanceMode: false,
};

function normalizeEmail(raw: unknown): string {
    return String(raw || '').toLowerCase().trim();
}

function isValidEmail(email: string): boolean {
    return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email);
}

function generateOvertimeId(): string {
    const now = new Date();
    const y = now.getFullYear().toString().slice(-2);
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `OVT-${y}${m}${d}-${rand}`;
}

function formatRupiahPlain(amount: number): string {
    return `Rp ${Math.round(amount || 0).toLocaleString('id-ID')}`;
}

function mapRole(raw: unknown): ResolvedSessionRole {
    const val = String(raw || '').toLowerCase().trim();
    if (
        val === 'super_admin' ||
        val === 'admin_1' ||
        val === 'admin_2' ||
        val === 'hr' ||
        val === 'karyawan' ||
        val === 'setup_owner'
    ) {
        return val;
    }
    return 'unregistered';
}

function mapUserRow(row: Record<string, unknown>): WhitelistUser {
    const roleRaw = String(row.role || 'karyawan').toLowerCase().trim();
    const role: UserRole =
        roleRaw === 'admin_1' || roleRaw === 'admin_2' || roleRaw === 'hr'
            ? roleRaw
            : 'karyawan';

    return {
        fullName: String(row.full_name || row.email || '').trim(),
        organization: String(row.organization || '').trim(),
        jobPosition: String(row.job_position || '').trim(),
        jobLevel: String(row.job_level || '').trim(),
        email: normalizeEmail(row.email),
        branchName: String(row.branch_name || '').trim(),
        role,
        active: row.active !== false,
        supervisorEmail: normalizeEmail(row.supervisor_email),
        bankName: String(row.bank_name || '').trim(),
        bankAccountNumber: String(row.bank_account_number || '').trim(),
    };
}

function mapClaimRow(row: Record<string, unknown>): ReimbursementClaim {
    const s1Raw = String(row.status_admin_1 || 'PENDING').toUpperCase().trim();
    const s2Raw = String(row.status_admin_2 || 'PENDING').toUpperCase().trim();
    const statusAdmin1: ApprovalStatus =
        s1Raw === 'APPROVED' || s1Raw === 'REJECTED' ? s1Raw : 'PENDING';
    const statusAdmin2: ApprovalStatus =
        s2Raw === 'APPROVED' || s2Raw === 'REJECTED' ? s2Raw : 'PENDING';

    const createdAt = String(row.created_at || '');
    const updatedAt = String(row.updated_at || createdAt);

    return {
        rowIndex: 0,
        id: String(row.id || ''),
        createdAt,
        updatedAt,
        employeeEmail: normalizeEmail(row.employee_email),
        employeeName: String(row.employee_name || '').trim(),
        expenseDate: String(row.expense_date || '').trim(),
        category: String(row.category || 'Operation Bisnis').trim(),
        amount: Number(row.amount) || 0,
        reason: String(row.reason || ''),
        receiptFileId: String(row.receipt_file_id || ''),
        receiptUrl: String(row.receipt_url || ''),
        receiptName: String(row.receipt_name || 'Bukti'),
        receiptMime: String(row.receipt_mime || ''),
        statusAdmin1,
        admin1Note: String(row.admin_1_note || ''),
        admin1ActedAt: String(row.admin_1_acted_at || ''),
        statusAdmin2,
        admin2Note: String(row.admin_2_note || ''),
        admin2ActedAt: String(row.admin_2_acted_at || ''),
        overallStatus: computeOverallStatus(statusAdmin1, statusAdmin2),
        revisionCount: Number(row.revision_count) || 0,
        bankName: String(row.bank_name || '').trim(),
        bankAccountNumber: String(row.bank_account_number || '').trim(),
    };
}

function mapOvertimeRow(
    row: Record<string, unknown>,
    umpJakarta: number
): OvertimeRecord {
    const sSupRaw = String(row.status_supervisor || 'PENDING')
        .toUpperCase()
        .trim();
    const statusSupervisor: ApprovalStatus =
        sSupRaw === 'APPROVED' || sSupRaw === 'REJECTED' ? sSupRaw : 'PENDING';

    const durationMinutes = Number(row.duration_minutes) || 0;
    const durationHours =
        Number(row.duration_hours) ||
        Number((durationMinutes / 60).toFixed(6)) ||
        0;
    const requestedDurationHours =
        typeof row.requested_duration_hours === 'number' &&
            Number.isFinite(row.requested_duration_hours)
            ? row.requested_duration_hours
            : Number(row.requested_duration_hours) || durationHours;

    const overallStatus = computeOvertimeOverallStatus(statusSupervisor);
    const rawPay =
        row.total_bayaran !== null && row.total_bayaran !== undefined
            ? Number(row.total_bayaran)
            : NaN;
    const totalBayaran =
        overallStatus === 'Disetujui' && Number.isFinite(rawPay)
            ? rawPay
            : computeOvertimePay(durationHours, umpJakarta);

    let rawHistory: unknown[] = [];
    if (Array.isArray(row.adjustment_history)) {
        rawHistory = row.adjustment_history;
    } else if (typeof row.adjustment_history === 'string' && row.adjustment_history.trim()) {
        try {
            const parsed = JSON.parse(row.adjustment_history);
            if (Array.isArray(parsed)) rawHistory = parsed;
        } catch {
            rawHistory = [];
        }
    }

    const adjustmentHistory: OvertimeAdjustment[] = rawHistory
        .filter(
            (item): item is Record<string, unknown> =>
                typeof item === 'object' && item !== null
        )
        .map((item) => ({
            previousDurationHours: Number(item.previousDurationHours) || 0,
            newDurationHours: Number(item.newDurationHours) || 0,
            note: String(item.note || ''),
            actedAt: String(item.actedAt || ''),
            actorEmail: normalizeEmail(item.actorEmail),
        }));

    const createdAt = String(row.created_at || '');
    const updatedAt = String(row.updated_at || createdAt);

    return {
        rowIndex: 0,
        id: String(row.id || ''),
        createdAt,
        updatedAt,
        employeeEmail: normalizeEmail(row.employee_email),
        employeeName: String(row.employee_name || '').trim(),
        supervisorEmail: normalizeEmail(row.supervisor_email),
        overtimeDate: String(row.overtime_date || '').trim(),
        startTime: String(row.start_time || '').trim(),
        endTime: String(row.end_time || '').trim(),
        durationMinutes,
        durationHours,
        requestedDurationHours,
        adjustmentHistory,
        reason: String(row.reason || ''),
        evidenceFileId: String(row.evidence_file_id || ''),
        evidenceUrl: String(row.evidence_url || ''),
        evidenceName: String(row.evidence_name || ''),
        evidenceMime: String(row.evidence_mime || ''),
        statusSupervisor,
        supervisorNote: String(row.supervisor_note || ''),
        supervisorActedAt: String(row.supervisor_acted_at || ''),
        overallStatus,
        totalBayaran,
        bankName: String(row.bank_name || '').trim(),
        bankAccountNumber: String(row.bank_account_number || '').trim(),
    };
}

function getDefaultAdmin2Email(
    config: AppConfig,
    users: WhitelistUser[]
): string {
    const cfgEmail = normalizeEmail(config.admin2Email);
    if (cfgEmail && cfgEmail.includes('@')) return cfgEmail;
    const matched = users.find(
        (u) => u.active && u.role === 'admin_2' && u.email.includes('@')
    );
    return matched ? normalizeEmail(matched.email) : '';
}

export async function loadSupabaseWorkspaceBundle(
    authUser: SessionUser,
    accessToken: string
): Promise<LoadedSupabaseWorkspace> {
    const emailLower = normalizeEmail(authUser.email);
    if (!emailLower || !isValidEmail(emailLower)) {
        throw new Error('Email akun Google tidak valid.');
    }

    const supabase = getSupabaseClient();

    // 1. Resolve caller role via SECURITY DEFINER RPC in Supabase
    const { data: roleData, error: roleError } = await supabase.rpc(
        'current_user_role'
    );
    if (roleError) {
        throw new Error(
            `Gagal memverifikasi akses akun di Supabase: ${roleError.message}`
        );
    }
    const resolvedRole = mapRole(roleData);

    if (resolvedRole === 'unregistered') {
        return {
            config: DEFAULT_CONFIG,
            users: [],
            claims: [],
            overtimes: [],
            resolvedRole: 'unregistered',
            isSupervisor: false,
            hasOvertimeApprover: false,
            currentUserProfile: null,
            driveConfigured: false,
        };
    }

    // 2. Load config rows visible to caller (RLS protects sensitive emails from non-admins)
    const { data: configRows, error: configError } = await supabase
        .from('config')
        .select('key, value');
    if (configError) {
        throw new Error(
            `Gagal memuat konfigurasi dari Supabase: ${configError.message}`
        );
    }

    const cfgMap = new Map<string, string>();
    (configRows || []).forEach((row: { key: string; value: string }) => {
        cfgMap.set(row.key, String(row.value || '').trim());
    });

    const config: AppConfig = {
        spreadsheetId: cfgMap.get('spreadsheet_id') || '',
        driveFolderId: cfgMap.get('drive_folder_id') || '',
        overtimeDriveFolderId:
            cfgMap.get('overtime_drive_folder_id') || cfgMap.get('drive_folder_id') || '',
        companyName: cfgMap.get('company_name') || DEFAULT_CONFIG.companyName,
        admin1Email: normalizeEmail(cfgMap.get('admin_1_email')),
        admin1Name: cfgMap.get('admin_1_name') || DEFAULT_CONFIG.admin1Name,
        admin2Email: normalizeEmail(cfgMap.get('admin_2_email')),
        admin2Name: cfgMap.get('admin_2_name') || DEFAULT_CONFIG.admin2Name,
        hrOvertimeEmail: normalizeEmail(cfgMap.get('hr_overtime_email')),
        hrOvertimeName: cfgMap.get('hr_overtime_name') || DEFAULT_CONFIG.hrOvertimeName,
        appsScriptUrl: '',
        ownerEmail: normalizeEmail(cfgMap.get('owner_email')),
        superAdminEmail: normalizeEmail(cfgMap.get('super_admin_email')),
        overtimeUmpJakarta:
            Number(cfgMap.get('overtime_ump_jakarta')) || DEFAULT_OVERTIME_UMP_JAKARTA,
        overtimePayPercent:
            cfgMap.has('overtime_pay_percent') &&
                Number.isFinite(Number(cfgMap.get('overtime_pay_percent')))
                ? Number(cfgMap.get('overtime_pay_percent'))
                : DEFAULT_OVERTIME_PAY_PERCENT,
        maintenanceMessage: cfgMap.get('maintenance_message') || DEFAULT_CONFIG.maintenanceMessage,
        maintenanceMode:
            cfgMap.get('maintenance_mode')?.toLowerCase() === 'true' ||
            DEFAULT_CONFIG.maintenanceMode,
    };

    // 3. Load users visible under RLS (admin/hr see all; employees see own + subordinates)
    const { data: userRows, error: usersError } = await supabase
        .from('users')
        .select('*')
        .order('full_name', { ascending: true })
        .limit(1000);
    if (usersError) {
        throw new Error(
            `Gagal memuat data karyawan dari Supabase: ${usersError.message}`
        );
    }

    const users: WhitelistUser[] = (userRows || []).map((row) =>
        mapUserRow(row as Record<string, unknown>)
    );
    const ownProfile = users.find((u) => u.email === emailLower) || null;

    const isFinanceOnly = resolvedRole === 'admin_1';
    const supervisedUsers = isFinanceOnly
        ? []
        : users.filter((u) => u.active && u.supervisorEmail === emailLower);

    const isSupervisor =
        resolvedRole !== 'hr' &&
        !isFinanceOnly &&
        (resolvedRole === 'admin_2' || supervisedUsers.length > 0);

    const defaultAdmin2Email = getDefaultAdmin2Email(config, users);
    const hasOvertimeApprover = Boolean(
        (defaultAdmin2Email && defaultAdmin2Email !== emailLower) ||
        (ownProfile?.supervisorEmail && ownProfile.supervisorEmail !== emailLower)
    );

    // 4. Load reimbursements & overtimes in parallel (RLS filters rows by role)
    const umpJakarta =
        config.overtimeUmpJakarta || DEFAULT_OVERTIME_UMP_JAKARTA;

    const claimsPromise =
        resolvedRole === 'hr'
            ? Promise.resolve({ data: [] as Record<string, unknown>[], error: null })
            : supabase
                .from('reimbursements')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(1000);

    const overtimesPromise = isFinanceOnly
        ? Promise.resolve({ data: [] as Record<string, unknown>[], error: null })
        : supabase
            .from('overtimes')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(1000);

    const healthPromise = checkDriveBackendHealth(accessToken);

    const [claimsRes, overtimesRes, healthRes] = await Promise.all([
        claimsPromise,
        overtimesPromise,
        healthPromise,
    ]);

    if (claimsRes.error) {
        throw new Error(
            `Gagal memuat data reimbursement: ${claimsRes.error.message}`
        );
    }
    if (overtimesRes.error) {
        throw new Error(
            `Gagal memuat data overtime: ${overtimesRes.error.message}`
        );
    }

    const claims = (claimsRes.data || []).map((row) =>
        mapClaimRow(row as Record<string, unknown>)
    );
    const overtimes = (overtimesRes.data || []).map((row) =>
        mapOvertimeRow(row as Record<string, unknown>, umpJakarta)
    );

    return {
        config,
        users,
        claims,
        overtimes,
        resolvedRole,
        isSupervisor,
        hasOvertimeApprover,
        currentUserProfile: ownProfile,
        driveConfigured: healthRes.driveConfigured,
    };
}

export async function submitClaimToSupabase(
    accessToken: string,
    authUser: SessionUser,
    bundle: WorkspaceBundle,
    payload: ClaimFormPayload
): Promise<string> {
    const emailLower = normalizeEmail(authUser.email);
    const amount = Number(payload.amount) || 0;
    const reason = payload.reason.trim();
    const bankName = payload.bankName.trim();
    const bankAccountNumber = payload.bankAccountNumber.trim();

    if (amount <= 0) throw new Error('Nominal harus lebih besar dari Rp 0.');
    if (amount > MAX_REIMBURSEMENT_AMOUNT) {
        throw new Error(
            'Nominal reimbursement maksimal Rp 1.000.000 per pengajuan.'
        );
    }
    if (!reason) throw new Error('Alasan reimbursement wajib diisi.');
    if (!bankName) throw new Error('Nama bank wajib diisi.');
    if (!bankAccountNumber) throw new Error('Nomor rekening wajib diisi.');
    if (!payload.file) {
        throw new Error('Bukti pengeluaran wajib dilampirkan.');
    }

    const uploaded = await uploadFileToDriveBackend(accessToken, payload.file, {
        folderId: bundle.config.driveFolderId,
        kind: 'reimbursement',
    });

    const claimId = generateClaimId();
    const profile = bundle.currentUserProfile;
    const employeeName = (
        profile?.fullName ||
        authUser.displayName ||
        emailLower
    ).slice(0, 160);
    const nowIso = new Date().toISOString();

    const supabase = getSupabaseClient();
    const { error } = await supabase.from('reimbursements').insert({
        id: claimId,
        created_at: nowIso,
        updated_at: nowIso,
        employee_email: emailLower,
        employee_name: employeeName,
        expense_date: payload.expenseDate,
        category: payload.category,
        amount,
        reason,
        receipt_file_id: uploaded.fileId,
        receipt_url: uploaded.webViewLink,
        receipt_name: uploaded.fileName,
        receipt_mime: uploaded.mimeType,
        status_admin_1: 'PENDING',
        admin_1_note: '',
        admin_1_acted_at: '',
        status_admin_2: 'PENDING',
        admin_2_note: '',
        admin_2_acted_at: '',
        overall_status: 'Menunggu Admin HRGA',
        revision_count: 0,
        bank_name: bankName,
        bank_account_number: bankAccountNumber,
    });

    if (error) {
        throw new Error(`Gagal menyimpan pengajuan klaim: ${error.message}`);
    }

    const admin2Email = getDefaultAdmin2Email(bundle.config, bundle.users);
    if (admin2Email) {
        void sendBackendEmailNotification(
            accessToken,
            admin2Email,
            `[People Space] Pengajuan Baru ${claimId} — ${employeeName}`,
            `Terdapat pengajuan reimbursement baru yang menunggu pemeriksaan kelayakan Admin HRGA:\n\n` +
            `- ID Klaim: ${claimId}\n` +
            `- Karyawan: ${employeeName} (${emailLower})\n` +
            `- Kategori: ${payload.category}\n` +
            `- Nominal: ${formatRupiahPlain(amount)}\n` +
            `- Rekening Pencairan: ${bankName} - ${bankAccountNumber}\n` +
            `- Alasan: ${reason}\n` +
            `- Link Bukti: ${uploaded.webViewLink}`
        );
    }

    return claimId;
}

export async function reviseClaimInSupabase(
    accessToken: string,
    bundle: WorkspaceBundle,
    existingClaim: ReimbursementClaim,
    payload: ClaimFormPayload
): Promise<void> {
    if (
        existingClaim.statusAdmin1 !== 'PENDING' ||
        existingClaim.statusAdmin2 !== 'PENDING'
    ) {
        throw new Error('Klaim yang sudah diproses tidak dapat diedit.');
    }

    const amount = Number(payload.amount) || 0;
    const reason = payload.reason.trim();
    const bankName = (payload.bankName || existingClaim.bankName).trim();
    const bankAccountNumber = (
        payload.bankAccountNumber || existingClaim.bankAccountNumber
    ).trim();

    if (amount <= 0) throw new Error('Nominal harus lebih besar dari Rp 0.');
    if (amount > MAX_REIMBURSEMENT_AMOUNT) {
        throw new Error(
            'Nominal reimbursement maksimal Rp 1.000.000 per pengajuan.'
        );
    }
    if (!reason) throw new Error('Alasan reimbursement wajib diisi.');
    if (!bankName) throw new Error('Nama bank wajib diisi.');
    if (!bankAccountNumber) throw new Error('Nomor rekening wajib diisi.');

    let receiptFileId = existingClaim.receiptFileId;
    let receiptUrl = existingClaim.receiptUrl;
    let receiptName = existingClaim.receiptName;
    let receiptMime = existingClaim.receiptMime;

    if (payload.file) {
        const uploaded = await uploadFileToDriveBackend(accessToken, payload.file, {
            folderId: bundle.config.driveFolderId,
            kind: 'reimbursement',
        });
        receiptFileId = uploaded.fileId;
        receiptUrl = uploaded.webViewLink;
        receiptName = uploaded.fileName;
        receiptMime = uploaded.mimeType;
    }

    const nextRevision = (existingClaim.revisionCount || 0) + 1;
    const supabase = getSupabaseClient();
    const { error } = await supabase
        .from('reimbursements')
        .update({
            updated_at: new Date().toISOString(),
            expense_date: payload.expenseDate,
            category: payload.category,
            amount,
            reason,
            receipt_file_id: receiptFileId,
            receipt_url: receiptUrl,
            receipt_name: receiptName,
            receipt_mime: receiptMime,
            revision_count: nextRevision,
            bank_name: bankName,
            bank_account_number: bankAccountNumber,
        })
        .eq('id', existingClaim.id);

    if (error) {
        throw new Error(`Gagal menyimpan perubahan klaim: ${error.message}`);
    }

    const admin2Email = getDefaultAdmin2Email(bundle.config, bundle.users);
    if (admin2Email) {
        void sendBackendEmailNotification(
            accessToken,
            admin2Email,
            `[People Space] Revisi Klaim ${existingClaim.id} (Revisi ke-${nextRevision})`,
            `Karyawan telah mengirim revisi klaim ${existingClaim.id}. Klaim menunggu pemeriksaan ulang kelayakan oleh Admin HRGA.`
        );
    }
}

export async function decideClaimInSupabase(
    resolvedRole: ResolvedSessionRole,
    bundle: WorkspaceBundle,
    claim: ReimbursementClaim,
    decision: 'APPROVED' | 'REJECTED',
    note: string,
    accessToken: string
): Promise<void> {
    const cleanNote = note.trim();
    if (decision === 'REJECTED' && cleanNote.length < 4) {
        throw new Error('Alasan penolakan wajib diisi.');
    }

    const nowIso = new Date().toISOString();
    const supabase = getSupabaseClient();

    if (resolvedRole === 'admin_2') {
        if (claim.statusAdmin1 !== 'PENDING' || claim.statusAdmin2 !== 'PENDING') {
            throw new Error('Klaim ini sudah melewati tahap pemeriksaan Admin HRGA.');
        }
        const overall = computeOverallStatus(claim.statusAdmin1, decision);
        const { error } = await supabase
            .from('reimbursements')
            .update({
                updated_at: nowIso,
                status_admin_2: decision,
                admin_2_note: cleanNote,
                admin_2_acted_at: nowIso,
                overall_status: overall,
            })
            .eq('id', claim.id);

        if (error) {
            throw new Error(`Gagal menyimpan keputusan Admin HRGA: ${error.message}`);
        }

        if (decision === 'APPROVED') {
            const admin1Email = normalizeEmail(bundle.config.admin1Email);
            if (admin1Email) {
                void sendBackendEmailNotification(
                    accessToken,
                    admin1Email,
                    `[People Space] Klaim Eligible ${claim.id}`,
                    `Admin HRGA menyetujui klaim berikut sebagai eligible. Klaim menunggu keputusan Finance:\n\n` +
                    `- ID Klaim: ${claim.id}\n` +
                    `- Karyawan: ${claim.employeeName} (${claim.employeeEmail})\n` +
                    `- Nominal: ${formatRupiahPlain(claim.amount)}`
                );
            }
        } else if (claim.employeeEmail) {
            void sendBackendEmailNotification(
                accessToken,
                claim.employeeEmail,
                `[People Space] Update Klaim ${claim.id}: ${overall}`,
                `Halo ${claim.employeeName},\n\nStatus klaim ${claim.id} (${formatRupiahPlain(claim.amount)}) kini: ${overall}.\n` +
                (cleanNote ? `Catatan admin: ${cleanNote}\n` : '')
            );
        }
        return;
    }

    if (resolvedRole === 'admin_1') {
        if (claim.statusAdmin1 !== 'PENDING' || claim.statusAdmin2 !== 'APPROVED') {
            throw new Error(
                'Finance hanya dapat memproses klaim yang telah disetujui Admin HRGA.'
            );
        }
        const overall = computeOverallStatus(decision, claim.statusAdmin2);
        const { error } = await supabase
            .from('reimbursements')
            .update({
                updated_at: nowIso,
                status_admin_1: decision,
                admin_1_note: cleanNote,
                admin_1_acted_at: nowIso,
                overall_status: overall,
            })
            .eq('id', claim.id);

        if (error) {
            throw new Error(`Gagal menyimpan keputusan Finance: ${error.message}`);
        }

        if (claim.employeeEmail) {
            void sendBackendEmailNotification(
                accessToken,
                claim.employeeEmail,
                `[People Space] Update Klaim ${claim.id}: ${overall}`,
                `Halo ${claim.employeeName},\n\nStatus klaim ${claim.id} (${formatRupiahPlain(claim.amount)}) kini: ${overall}.\n` +
                (cleanNote ? `Catatan admin: ${cleanNote}\n` : '')
            );
        }
        return;
    }

    throw new Error('Anda tidak memiliki izin untuk memutuskan klaim reimbursement.');
}

export async function submitOvertimeToSupabase(
    accessToken: string,
    authUser: SessionUser,
    bundle: WorkspaceBundle,
    payload: OvertimeFormPayload
): Promise<string> {
    if (bundle.resolvedRole === 'admin_1') {
        throw new Error(
            'Akun Finance hanya memiliki akses Reimbursement dan tidak memiliki akses Overtime.'
        );
    }
    const emailLower = normalizeEmail(authUser.email);
    const reason = payload.reason.trim();
    const bankName = payload.bankName.trim();
    const bankAccountNumber = payload.bankAccountNumber.trim();

    if (!payload.overtimeDate) throw new Error('Tanggal overtime wajib diisi.');
    if (!bankName) throw new Error('Nama bank wajib diisi.');
    if (!bankAccountNumber) throw new Error('Nomor rekening wajib diisi.');
    if (reason.length < 5) {
        throw new Error(
            'Alasan / detail pekerjaan overtime wajib diisi minimal 5 karakter.'
        );
    }

    const dur = calculateOvertimeDuration(payload.startTime, payload.endTime);
    if (dur.isInvalidRange || dur.minutes <= 0) {
        throw new Error('Jam selesai harus setelah jam mulai.');
    }

    const profile = bundle.currentUserProfile;
    const admin2Email = getDefaultAdmin2Email(bundle.config, bundle.users);
    const profileSupEmail = normalizeEmail(profile?.supervisorEmail);

    const effectiveSupEmail =
        profileSupEmail && profileSupEmail !== emailLower
            ? profileSupEmail
            : admin2Email && admin2Email !== emailLower
                ? admin2Email
                : '';

    if (!effectiveSupEmail) {
        throw new Error(
            'Approver overtime (Atasan Langsung / Admin 2) belum ditetapkan. Hubungi Admin sebelum mengajukan overtime.'
        );
    }

    let uploaded = {
        fileId: '',
        webViewLink: '',
        fileName: '',
        mimeType: '',
    };

    if (payload.file) {
        uploaded = await uploadFileToDriveBackend(accessToken, payload.file, {
            folderId:
                bundle.config.overtimeDriveFolderId || bundle.config.driveFolderId,
            kind: 'overtime',
        });
    }

    const overtimeId = generateOvertimeId();
    const employeeName = (
        profile?.fullName ||
        authUser.displayName ||
        emailLower
    ).slice(0, 160);
    const totalBayaran = computeOvertimePay(
        dur.hours,
        bundle.config.overtimeUmpJakarta
    );
    const nowIso = new Date().toISOString();

    const supabase = getSupabaseClient();
    const { error } = await supabase.from('overtimes').insert({
        id: overtimeId,
        created_at: nowIso,
        updated_at: nowIso,
        employee_email: emailLower,
        employee_name: employeeName,
        supervisor_email: effectiveSupEmail,
        overtime_date: payload.overtimeDate,
        start_time: payload.startTime,
        end_time: payload.endTime,
        duration_minutes: dur.minutes,
        duration_hours: dur.hours,
        requested_duration_hours: dur.hours,
        reason,
        evidence_file_id: uploaded.fileId,
        evidence_url: uploaded.webViewLink,
        evidence_name: uploaded.fileName,
        evidence_mime: uploaded.mimeType,
        status_supervisor: 'PENDING',
        supervisor_note: '',
        supervisor_acted_at: '',
        status_hr: 'PENDING',
        hr_note: '',
        hr_acted_at: '',
        overall_status: 'Menunggu Atasan',
        total_bayaran: totalBayaran,
        bank_name: bankName,
        bank_account_number: bankAccountNumber,
        adjustment_history: [],
    });

    if (error) {
        throw new Error(`Gagal menyimpan pengajuan overtime: ${error.message}`);
    }

    void sendBackendEmailNotification(
        accessToken,
        effectiveSupEmail,
        `[People Space] Pengajuan Overtime ${overtimeId} — ${employeeName}`,
        `Terdapat pengajuan overtime baru yang menunggu persetujuan Anda:\n\n` +
        `- ID Overtime: ${overtimeId}\n` +
        `- Karyawan: ${employeeName} (${emailLower})\n` +
        `- Tanggal: ${payload.overtimeDate}\n` +
        `- Jam: ${payload.startTime} - ${payload.endTime} (${formatOvertimeDuration(dur.hours, dur.minutes)})\n` +
        `- Alasan: ${reason}\n` +
        (uploaded.webViewLink ? `- Link Bukti: ${uploaded.webViewLink}` : '')
    );

    return overtimeId;
}

export async function editOvertimeInSupabase(
    accessToken: string,
    bundle: WorkspaceBundle,
    existingOvertime: OvertimeRecord,
    payload: OvertimeFormPayload
): Promise<void> {
    if (existingOvertime.statusSupervisor !== 'PENDING') {
        throw new Error('Overtime yang sudah diproses tidak dapat diedit.');
    }

    const reason = payload.reason.trim();
    const bankName = payload.bankName.trim();
    const bankAccountNumber = payload.bankAccountNumber.trim();
    if (!payload.overtimeDate) throw new Error('Tanggal overtime wajib diisi.');
    if (!bankName) throw new Error('Nama bank wajib diisi.');
    if (!bankAccountNumber) throw new Error('Nomor rekening wajib diisi.');
    if (reason.length < 5) {
        throw new Error(
            'Alasan / detail pekerjaan overtime wajib diisi minimal 5 karakter.'
        );
    }

    const dur = calculateOvertimeDuration(payload.startTime, payload.endTime);
    if (dur.isInvalidRange || dur.minutes <= 0) {
        throw new Error('Jam selesai harus setelah jam mulai.');
    }

    let evidenceFileId = existingOvertime.evidenceFileId;
    let evidenceUrl = existingOvertime.evidenceUrl;
    let evidenceName = existingOvertime.evidenceName;
    let evidenceMime = existingOvertime.evidenceMime;

    if (payload.file) {
        const uploaded = await uploadFileToDriveBackend(accessToken, payload.file, {
            folderId:
                bundle.config.overtimeDriveFolderId || bundle.config.driveFolderId,
            kind: 'overtime',
        });
        evidenceFileId = uploaded.fileId;
        evidenceUrl = uploaded.webViewLink;
        evidenceName = uploaded.fileName;
        evidenceMime = uploaded.mimeType;
    }

    const totalBayaran = computeOvertimePay(
        dur.hours,
        bundle.config.overtimeUmpJakarta
    );

    const supabase = getSupabaseClient();
    const { error } = await supabase
        .from('overtimes')
        .update({
            updated_at: new Date().toISOString(),
            overtime_date: payload.overtimeDate,
            start_time: payload.startTime,
            end_time: payload.endTime,
            duration_minutes: dur.minutes,
            duration_hours: dur.hours,
            requested_duration_hours: dur.hours,
            total_bayaran: totalBayaran,
            reason,
            evidence_file_id: evidenceFileId,
            evidence_url: evidenceUrl,
            evidence_name: evidenceName,
            evidence_mime: evidenceMime,
            bank_name: bankName,
            bank_account_number: bankAccountNumber,
        })
        .eq('id', existingOvertime.id);

    if (error) {
        throw new Error(`Gagal menyimpan perubahan overtime: ${error.message}`);
    }
}

export async function decideOvertimeInSupabase(
    bundle: WorkspaceBundle,
    overtime: OvertimeRecord,
    decision: 'APPROVED' | 'REJECTED',
    note: string,
    approvedHours: number | undefined,
    accessToken: string
): Promise<void> {
    if (overtime.statusSupervisor !== 'PENDING') {
        throw new Error('Pengajuan overtime ini sudah berstatus final.');
    }
    const cleanNote = note.trim();
    if (decision === 'REJECTED' && cleanNote.length < 4) {
        throw new Error('Alasan penolakan wajib diisi.');
    }

    const existingSeconds = Math.max(
        1,
        Math.round((overtime.durationHours || 0) * 3600)
    );
    const requestedHours =
        typeof overtime.requestedDurationHours === 'number' &&
            overtime.requestedDurationHours > 0
            ? overtime.requestedDurationHours
            : overtime.durationHours;
    const requestedSeconds = Math.max(1, Math.round(requestedHours * 3600));

    let finalDurationSeconds = existingSeconds;
    let finalDurationHours = overtime.durationHours;
    let finalDurationMinutes = overtime.durationMinutes;

    if (
        decision === 'APPROVED' &&
        approvedHours !== undefined &&
        Number.isFinite(approvedHours)
    ) {
        if (approvedHours <= 0 || approvedHours > 24) {
            throw new Error(
                'Jumlah jam yang disetujui harus lebih dari 0 dan maksimal 24 jam.'
            );
        }
        finalDurationSeconds = Math.max(1, Math.round(approvedHours * 3600));
        finalDurationHours = Number((finalDurationSeconds / 3600).toFixed(6));
        finalDurationMinutes = Number((finalDurationSeconds / 60).toFixed(4));
    }

    const hasReducedHours = finalDurationSeconds < requestedSeconds;
    if (decision === 'APPROVED' && hasReducedHours && cleanNote.length < 4) {
        throw new Error('Alasan pengurangan jam wajib diisi (minimal 4 karakter).');
    }

    const overallStatus = computeOvertimeOverallStatus(decision);
    const totalBayaran =
        decision === 'APPROVED'
            ? computeOvertimePay(
                finalDurationHours,
                bundle.config.overtimeUmpJakarta
            )
            : overtime.totalBayaran ?? 0;

    const nowIso = new Date().toISOString();
    const supabase = getSupabaseClient();
    const { error } = await supabase
        .from('overtimes')
        .update({
            updated_at: nowIso,
            status_supervisor: decision,
            supervisor_note: cleanNote,
            supervisor_acted_at: nowIso,
            overall_status: overallStatus,
            duration_minutes: finalDurationMinutes,
            duration_hours: finalDurationHours,
            total_bayaran: totalBayaran,
        })
        .eq('id', overtime.id);

    if (error) {
        throw new Error(`Gagal menyimpan keputusan overtime: ${error.message}`);
    }

    if (overtime.employeeEmail) {
        const hoursSummaryText =
            finalDurationSeconds !== requestedSeconds
                ? `${formatOvertimeDuration(finalDurationHours, finalDurationMinutes)} (diajukan: ${formatOvertimeDuration(requestedHours)})`
                : formatOvertimeDuration(finalDurationHours, finalDurationMinutes);
        const employeeNoteText =
            decision === 'REJECTED'
                ? `Alasan penolakan: ${cleanNote}\n`
                : hasReducedHours
                    ? `Alasan pengurangan jam: ${cleanNote}\n`
                    : cleanNote
                        ? `Catatan atasan: ${cleanNote}\n`
                        : '';

        void sendBackendEmailNotification(
            accessToken,
            overtime.employeeEmail,
            `[People Space] Update Overtime ${overtime.id}: ${overallStatus}`,
            `Halo ${overtime.employeeName},\n\n` +
            `Status pengajuan overtime ${overtime.id} (${hoursSummaryText}) kini: ${overallStatus}.\n` +
            (decision === 'APPROVED'
                ? `Durasi diajukan: ${formatOvertimeDuration(requestedHours)}\n` +
                `Durasi disetujui: ${formatOvertimeDuration(finalDurationHours, finalDurationMinutes)}\n`
                : '') +
            employeeNoteText
        );
    }
}

export async function bulkDecideOvertimesInSupabase(
    bundle: WorkspaceBundle,
    overtimes: OvertimeRecord[],
    decision: 'APPROVED' | 'REJECTED',
    note: string,
    accessToken: string
): Promise<{
    succeeded: number;
    failures: Array<{ overtimeId: string; message: string }>;
}> {
    const cleanNote = note.trim();
    if (decision === 'REJECTED' && cleanNote.length < 4) {
        throw new Error('Alasan penolakan wajib diisi.');
    }
    if (overtimes.length === 0) {
        return { succeeded: 0, failures: [] };
    }

    const failures: Array<{ overtimeId: string; message: string }> = [];
    const eligible: OvertimeRecord[] = [];

    for (const overtime of overtimes) {
        if (overtime.statusSupervisor !== 'PENDING') {
            failures.push({
                overtimeId: overtime.id,
                message: 'Pengajuan overtime ini sudah berstatus final.',
            });
        } else {
            eligible.push(overtime);
        }
    }

    if (eligible.length === 0) {
        return { succeeded: 0, failures };
    }

    const nowIso = new Date().toISOString();
    const overallStatus = computeOvertimeOverallStatus(decision);
    const supabase = getSupabaseClient();

    interface UpdateGroup {
        payload: Record<string, unknown>;
        items: OvertimeRecord[];
    }

    const groupMap = new Map<string, UpdateGroup>();
    for (const overtime of eligible) {
        if (decision === 'REJECTED') {
            const key = 'REJECTED';
            const existing = groupMap.get(key);
            if (existing) {
                existing.items.push(overtime);
            } else {
                groupMap.set(key, {
                    payload: {
                        updated_at: nowIso,
                        status_supervisor: 'REJECTED',
                        supervisor_note: cleanNote,
                        supervisor_acted_at: nowIso,
                        overall_status: overallStatus,
                    },
                    items: [overtime],
                });
            }
        } else {
            const totalBayaran = computeOvertimePay(
                overtime.durationHours,
                bundle.config.overtimeUmpJakarta
            );
            const key = `APPROVED:${totalBayaran}`;
            const existing = groupMap.get(key);
            if (existing) {
                existing.items.push(overtime);
            } else {
                groupMap.set(key, {
                    payload: {
                        updated_at: nowIso,
                        status_supervisor: 'APPROVED',
                        supervisor_note: cleanNote,
                        supervisor_acted_at: nowIso,
                        overall_status: overallStatus,
                        total_bayaran: totalBayaran,
                    },
                    items: [overtime],
                });
            }
        }
    }

    const CHUNK_SIZE = 50;
    const tasks: Array<{ payload: Record<string, unknown>; items: OvertimeRecord[] }> = [];
    for (const group of groupMap.values()) {
        for (let i = 0; i < group.items.length; i += CHUNK_SIZE) {
            tasks.push({
                payload: group.payload,
                items: group.items.slice(i, i + CHUNK_SIZE),
            });
        }
    }

    const succeededItems: OvertimeRecord[] = [];
    const CONCURRENCY = 6;
    let nextTaskIndex = 0;

    const runWorker = async () => {
        while (nextTaskIndex < tasks.length) {
            const current = tasks[nextTaskIndex++];
            const ids = current.items.map((item) => item.id);
            const { error } = await supabase
                .from('overtimes')
                .update(current.payload)
                .in('id', ids)
                .eq('status_supervisor', 'PENDING');

            if (!error) {
                succeededItems.push(...current.items);
                continue;
            }

            // Fallback per-item within failed chunk so valid items still succeed
            for (const item of current.items) {
                const { error: itemErr } = await supabase
                    .from('overtimes')
                    .update(current.payload)
                    .eq('id', item.id)
                    .eq('status_supervisor', 'PENDING');
                if (itemErr) {
                    failures.push({
                        overtimeId: item.id,
                        message: `Gagal menyimpan keputusan overtime: ${itemErr.message}`,
                    });
                } else {
                    succeededItems.push(item);
                }
            }
        }
    };

    await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, () => runWorker())
    );

    // Send at most 1 aggregated summary notification per employee
    const canSendEmail =
        (bundle as Partial<LoadedSupabaseWorkspace>).driveConfigured !== false;
    if (canSendEmail && succeededItems.length > 0) {
        const byEmployee = new Map<string, OvertimeRecord[]>();
        for (const item of succeededItems) {
            const email = normalizeEmail(item.employeeEmail);
            if (!email) continue;
            const list = byEmployee.get(email) || [];
            list.push(item);
            byEmployee.set(email, list);
        }

        for (const [email, items] of byEmployee.entries()) {
            const employeeName = items[0].employeeName || email;
            if (items.length === 1) {
                const single = items[0];
                const durationText = formatOvertimeDuration(
                    single.durationHours,
                    single.durationMinutes
                );
                void sendBackendEmailNotification(
                    accessToken,
                    email,
                    `[People Space] Update Overtime ${single.id}: ${overallStatus}`,
                    `Halo ${employeeName},\n\n` +
                    `Status pengajuan overtime ${single.id} (${durationText}) kini: ${overallStatus}.\n` +
                    (cleanNote ? `Catatan atasan: ${cleanNote}\n` : '')
                );
            } else {
                const totalMinutes = items.reduce(
                    (sum, it) => sum + (Number(it.durationMinutes) || 0),
                    0
                );
                const totalHours = items.reduce(
                    (sum, it) => sum + (Number(it.durationHours) || 0),
                    0
                );
                const previewIds = items
                    .slice(0, 15)
                    .map((it) => it.id)
                    .join(', ');
                const extraIdsText =
                    items.length > 15 ? `, dan ${items.length - 15} pengajuan lainnya` : '';
                void sendBackendEmailNotification(
                    accessToken,
                    email,
                    `[People Space] ${items.length} Pengajuan Overtime: ${overallStatus}`,
                    `Halo ${employeeName},\n\n` +
                    `Sebanyak ${items.length} pengajuan overtime Anda (${formatOvertimeDuration(totalHours, totalMinutes)}) kini berstatus: ${overallStatus}.\n` +
                    `Daftar ID: ${previewIds}${extraIdsText}\n` +
                    (cleanNote ? `Catatan atasan: ${cleanNote}\n` : '')
                );
            }
        }
    }

    return { succeeded: succeededItems.length, failures };
}

export async function adjustApprovedOvertimeInSupabase(
    actorEmail: string,
    bundle: WorkspaceBundle,
    overtime: OvertimeRecord,
    approvedHours: number,
    note: string,
    accessToken: string
): Promise<boolean> {
    if (
        overtime.statusSupervisor !== 'APPROVED' ||
        overtime.overallStatus !== 'Disetujui'
    ) {
        throw new Error(
            'Hanya overtime yang sudah berstatus Disetujui yang dapat disesuaikan jamnya.'
        );
    }

    const cleanNote = note.trim();
    if (cleanNote.length < 4) {
        throw new Error('Alasan perubahan jam wajib diisi (minimal 4 karakter).');
    }
    if (!Number.isFinite(approvedHours) || approvedHours <= 0 || approvedHours > 24) {
        throw new Error(
            'Jumlah jam yang disetujui harus lebih dari 0 dan maksimal 24 jam.'
        );
    }

    const prevSeconds = Math.max(
        1,
        Math.round((overtime.durationHours || 0) * 3600)
    );
    const newSeconds = Math.max(1, Math.round(approvedHours * 3600));
    if (newSeconds === prevSeconds) {
        throw new Error('Durasi baru harus berbeda dari durasi yang disetujui.');
    }

    const newDurationHours = Number((newSeconds / 3600).toFixed(6));
    const newDurationMinutes = Number((newSeconds / 60).toFixed(4));
    const newPay = computeOvertimePay(
        newDurationHours,
        bundle.config.overtimeUmpJakarta
    );

    const history = Array.isArray(overtime.adjustmentHistory)
        ? [...overtime.adjustmentHistory]
        : [];
    const nextEntry: OvertimeAdjustment = {
        previousDurationHours: overtime.durationHours,
        newDurationHours,
        note: cleanNote,
        actedAt: new Date().toISOString(),
        actorEmail: normalizeEmail(actorEmail),
    };
    history.push(nextEntry);

    const supabase = getSupabaseClient();
    const { error } = await supabase
        .from('overtimes')
        .update({
            updated_at: new Date().toISOString(),
            duration_minutes: newDurationMinutes,
            duration_hours: newDurationHours,
            total_bayaran: newPay,
            adjustment_history: history,
        })
        .eq('id', overtime.id);

    if (error) {
        throw new Error(`Gagal menyimpan koreksi jam overtime: ${error.message}`);
    }

    if (!overtime.employeeEmail) return true;

    return sendBackendEmailNotification(
        accessToken,
        overtime.employeeEmail,
        `[People Space] Koreksi Jam Overtime ${overtime.id}`,
        `Halo ${overtime.employeeName},\n\n` +
        `Durasi overtime ${overtime.id} yang sebelumnya disetujui (${formatOvertimeDuration(overtime.durationHours, overtime.durationMinutes)}) ` +
        `telah disesuaikan menjadi ${formatOvertimeDuration(newDurationHours, newDurationMinutes)}.\n` +
        `Estimasi bayaran terbaru: ${formatRupiahPlain(newPay)}\n` +
        `Alasan perubahan: ${cleanNote}\n`
    );
}

export async function saveEmployeeBankProfileToSupabase(
    bankName: string,
    bankAccountNumber: string
): Promise<void> {
    const cleanBank = bankName.trim();
    const cleanAccount = bankAccountNumber.trim();
    if (Boolean(cleanBank) !== Boolean(cleanAccount)) {
        throw new Error('Nama bank dan nomor rekening harus diisi bersama-sama.');
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('update_my_bank_account', {
        p_bank_name: cleanBank.slice(0, 120),
        p_bank_account_number: cleanAccount.slice(0, 64),
    });

    if (error) {
        throw new Error(`Gagal memperbarui profil rekening: ${error.message}`);
    }
}

export async function saveConfigToSupabase(
    nextConfig: AppConfig,
    resolvedRole: ResolvedSessionRole
): Promise<void> {
    const supabase = getSupabaseClient();
    const nowIso = new Date().toISOString();

    const canChangeSuperAdmin =
        resolvedRole === 'super_admin' || resolvedRole === 'setup_owner';

    const entries: Array<{ key: string; value: string; updated_at: string }> = [
        {
            key: 'company_name',
            value: String(nextConfig.companyName || 'People Space').slice(0, 120),
            updated_at: nowIso,
        },
        {
            key: 'admin_1_name',
            value: String(nextConfig.admin1Name || 'Tim Finance').slice(0, 120),
            updated_at: nowIso,
        },
        {
            key: 'admin_1_email',
            value: normalizeEmail(nextConfig.admin1Email),
            updated_at: nowIso,
        },
        {
            key: 'admin_2_name',
            value: String(nextConfig.admin2Name || 'Supervisor').slice(0, 120),
            updated_at: nowIso,
        },
        {
            key: 'admin_2_email',
            value: normalizeEmail(nextConfig.admin2Email),
            updated_at: nowIso,
        },
        {
            key: 'hr_overtime_name',
            value: String(nextConfig.hrOvertimeName || 'HR Overtime').slice(0, 120),
            updated_at: nowIso,
        },
        {
            key: 'drive_folder_id',
            value: String(nextConfig.driveFolderId || '').slice(0, 200),
            updated_at: nowIso,
        },
        {
            key: 'overtime_drive_folder_id',
            value: String(
                nextConfig.overtimeDriveFolderId || nextConfig.driveFolderId || ''
            ).slice(0, 200),
            updated_at: nowIso,
        },
        {
            key: 'overtime_ump_jakarta',
            value: String(
                Number(nextConfig.overtimeUmpJakarta) || DEFAULT_OVERTIME_UMP_JAKARTA
            ),
            updated_at: nowIso,
        },
        {
            key: 'overtime_pay_percent',
            value: String(
                typeof nextConfig.overtimePayPercent === 'number'
                    ? Math.max(0, nextConfig.overtimePayPercent)
                    : DEFAULT_OVERTIME_PAY_PERCENT
            ),
            updated_at: nowIso,
        },
    ];

    if (canChangeSuperAdmin && nextConfig.superAdminEmail) {
        entries.push({
            key: 'super_admin_email',
            value: normalizeEmail(nextConfig.superAdminEmail),
            updated_at: nowIso,
        });
    }

    const { error } = await supabase
        .from('config')
        .upsert(entries, { onConflict: 'key' });

    if (error) {
        throw new Error(`Gagal menyimpan konfigurasi: ${error.message}`);
    }
}

export async function saveUsersToSupabase(
    nextUsers: WhitelistUser[]
): Promise<void> {
    const supabase = getSupabaseClient();
    const { data: existingRows, error: fetchError } = await supabase
        .from('users')
        .select('email, bank_name, bank_account_number');

    if (fetchError) {
        throw new Error(
            `Gagal membaca daftar pengguna saat ini: ${fetchError.message}`
        );
    }

    const existingBankMap = new Map<
        string,
        { bankName: string; bankAccountNumber: string }
    >();
    const existingEmails = new Set<string>();

    (existingRows || []).forEach((r) => {
        const row = r as Record<string, unknown>;
        const email = normalizeEmail(row.email);
        if (!email) return;
        existingEmails.add(email);
        existingBankMap.set(email, {
            bankName: String(row.bank_name || '').trim(),
            bankAccountNumber: String(row.bank_account_number || '').trim(),
        });
    });

    const nextMap = new Map<string, WhitelistUser>();
    nextUsers.forEach((u) => {
        const cleanEmail = normalizeEmail(u.email);
        if (!isValidEmail(cleanEmail)) return;
        const prevBank = existingBankMap.get(cleanEmail);
        nextMap.set(cleanEmail, {
            ...u,
            email: cleanEmail,
            supervisorEmail:
                normalizeEmail(u.supervisorEmail) === cleanEmail
                    ? ''
                    : normalizeEmail(u.supervisorEmail),
            bankName: (u.bankName ?? prevBank?.bankName ?? '').trim(),
            bankAccountNumber: (
                u.bankAccountNumber ??
                prevBank?.bankAccountNumber ??
                ''
            ).trim(),
        });
    });

    const nowIso = new Date().toISOString();
    const upserts = Array.from(nextMap.values()).map((u) => {
        const role: UserRole =
            u.role === 'admin_1' || u.role === 'admin_2' || u.role === 'hr'
                ? u.role
                : 'karyawan';

        return {
            email: u.email,
            full_name: String(u.fullName || u.email).trim().slice(0, 160),
            organization: String(u.organization || '').trim().slice(0, 160),
            job_position: String(u.jobPosition || '').trim().slice(0, 160),
            job_level: String(u.jobLevel || '').trim().slice(0, 120),
            branch_name: String(u.branchName || '').trim().slice(0, 160),
            role,
            active: u.active !== false,
            supervisor_email: u.supervisorEmail || '',
            bank_name: (u.bankName || '').slice(0, 120),
            bank_account_number: (u.bankAccountNumber || '').slice(0, 64),
            updated_at: nowIso,
        };
    });

    for (let i = 0; i < upserts.length; i += 250) {
        const { error: upsertError } = await supabase
            .from('users')
            .upsert(upserts.slice(i, i + 250), { onConflict: 'email' });
        if (upsertError) {
            throw new Error(
                `Gagal menyimpan data karyawan ke Supabase: ${upsertError.message}`
            );
        }
    }

    const toDelete = Array.from(existingEmails).filter(
        (email) => !nextMap.has(email)
    );
    if (toDelete.length > 0) {
        const { error: delError } = await supabase
            .from('users')
            .delete()
            .in('email', toDelete);
        if (delError) {
            throw new Error(
                `Gagal menghapus data karyawan yang dikeluarkan: ${delError.message}`
            );
        }
    }
}

/**
 * ============================================================================
 * People Space REIMBURSEMENT & OVERTIME — GOOGLE APPS SCRIPT BACKEND (Kode.gs)
 * ============================================================================
 * Cara Pemasangan (1 Kali Setup):
 * 1. Buat Google Spreadsheet baru (atau buka Spreadsheet yang sudah ada).
 * 2. Klik menu Extensions -> Apps Script.
 * 3. Hapus isi editor bawaan, tempel seluruh isi file Kode.gs ini, lalu Save.
 * 4. Pilih fungsi "setupSpreadsheet" di toolbar atas -> klik Run (izinkan akses).
 *    Fungsi ini otomatis membuat tab Reimbursements, Overtimes, Users, Config & folder Drive.
 * 5. Klik Deploy -> New deployment -> pilih Type: Web app:
 *    - Description   : People Space Backend
 *    - Execute as    : Me (email Anda / pemilik Spreadsheet)
 *    - Who has access: Anyone (akses tetap dikunci oleh verifikasi token Google!)
 * 6. Salin Web App URL (berakhiran /exec) dan tempel ke aplikasi web People Space.
 * 7. Bulking data HR: langsung tempel tabel HR ke tab "Users" dengan kolom:
 *    Full Name | Organization | Job Position | Job Level | Email | Branch Name
 *    (kolom opsional Role, Active & Supervisor Email otomatis menyesuaikan).
 * ============================================================================
 */

const APP_DEFAULTS = {
  FIREBASE_API_KEY:
    String(
      PropertiesService.getScriptProperties().getProperty('FIREBASE_API_KEY') || ''
    ).trim(),
  SHEET_REIMBURSEMENTS: 'Reimbursements',
  SHEET_OVERTIMES: 'Overtimes',
  SHEET_USERS: 'Users',
  SHEET_CONFIG: 'Config',
  DEFAULT_FOLDER_NAME: 'People Space - Bukti Reimbursement',
  DEFAULT_OVERTIME_FOLDER_NAME: 'People Space - Bukti Overtime',
  ADMIN_1_DEFAULT_NAME: 'Tim Finance',
  ADMIN_1_DEFAULT_EMAIL:
    PropertiesService.getScriptProperties().getProperty('ADMIN_1_EMAIL'),
  ADMIN_2_DEFAULT_NAME: 'Supervisor',
  ADMIN_2_DEFAULT_EMAIL:
    PropertiesService.getScriptProperties().getProperty('ADMIN_2_EMAIL'),
  HR_OVERTIME_DEFAULT_NAME: 'HR Overtime',
  HR_OVERTIME_DEFAULT_EMAIL:
    PropertiesService.getScriptProperties().getProperty('HR_OVERTIME_EMAIL'),
  SUPER_ADMIN_DEFAULT_EMAIL:
    PropertiesService.getScriptProperties().getProperty('SUPER_ADMIN_EMAIL'),
  OVERTIME_UMP_JAKARTA: 5729876,
  OVERTIME_PAY_PERCENT: 70,
  DEFAULT_MAINTENANCE_MESSAGE:
    'Sistem sedang dalam pemeliharaan untuk pembaruan data. Untuk sementara semua pengguna hanya dapat melihat data dan tidak dapat membuat atau mengubah pengajuan.',
};

const WRITE_ACTIONS = [
  'submitClaim',
  'reviseClaim',
  'saveEmployeeBankProfile',
  'adminDecision',
  'submitOvertime',
  'editOvertime',
  'overtimeDecision',
  'adjustApprovedOvertime',
  'saveConfig',
  'saveUsers',
];

const REIMBURSEMENT_HEADERS = [
  'id',
  'created_at',
  'updated_at',
  'employee_email',
  'employee_name',
  'expense_date',
  'category',
  'amount',
  'reason',
  'receipt_file_id',
  'receipt_url',
  'receipt_name',
  'receipt_mime',
  'status_admin_1',
  'admin_1_note',
  'admin_1_acted_at',
  'status_admin_2',
  'admin_2_note',
  'admin_2_acted_at',
  'overall_status',
  'revision_count',
  'bank_name',
  'bank_account_number',
];

const OVERTIME_HEADERS = [
  'id',
  'created_at',
  'updated_at',
  'employee_email',
  'employee_name',
  'supervisor_email',
  'overtime_date',
  'start_time',
  'end_time',
  'duration_minutes',
  'duration_hours',
  'reason',
  'evidence_file_id',
  'evidence_url',
  'evidence_name',
  'evidence_mime',
  'status_supervisor',
  'supervisor_note',
  'supervisor_acted_at',
  'status_hr',
  'hr_note',
  'hr_acted_at',
  'overall_status',
  'total_bayaran',
  'requested_duration_hours',
  'bank_name',
  'bank_account_number',
  'adjustment_history',
];

// Menyesuaikan kolom HR, akses overtime, dan rekening profil karyawan
const USER_HEADERS = [
  'Full Name',
  'Organization',
  'Job Position',
  'Job Level',
  'Email',
  'Branch Name',
  'Role',
  'Active',
  'Supervisor Email',
  'Bank Name',
  'Bank Account Number',
];

const CONFIG_HEADERS = ['key', 'value'];

const COL = {
  ID: 1,
  CREATED_AT: 2,
  UPDATED_AT: 3,
  EMPLOYEE_EMAIL: 4,
  EMPLOYEE_NAME: 5,
  EXPENSE_DATE: 6,
  CATEGORY: 7,
  AMOUNT: 8,
  REASON: 9,
  RECEIPT_FILE_ID: 10,
  RECEIPT_URL: 11,
  RECEIPT_NAME: 12,
  RECEIPT_MIME: 13,
  STATUS_ADMIN_1: 14,
  ADMIN_1_NOTE: 15,
  ADMIN_1_ACTED_AT: 16,
  STATUS_ADMIN_2: 17,
  ADMIN_2_NOTE: 18,
  ADMIN_2_ACTED_AT: 19,
  OVERALL_STATUS: 20,
  REVISION_COUNT: 21,
  BANK_NAME: 22,
  BANK_ACCOUNT_NUMBER: 23,
};

const OVT_COL = {
  ID: 1,
  CREATED_AT: 2,
  UPDATED_AT: 3,
  EMPLOYEE_EMAIL: 4,
  EMPLOYEE_NAME: 5,
  SUPERVISOR_EMAIL: 6,
  OVERTIME_DATE: 7,
  START_TIME: 8,
  END_TIME: 9,
  DURATION_MINUTES: 10,
  DURATION_HOURS: 11,
  REASON: 12,
  EVIDENCE_FILE_ID: 13,
  EVIDENCE_URL: 14,
  EVIDENCE_NAME: 15,
  EVIDENCE_MIME: 16,
  STATUS_SUPERVISOR: 17,
  SUPERVISOR_NOTE: 18,
  SUPERVISOR_ACTED_AT: 19,
  STATUS_HR: 20,
  HR_NOTE: 21,
  HR_ACTED_AT: 22,
  OVERALL_STATUS: 23,
  TOTAL_BAYARAN: 24,
  REQUESTED_DURATION_HOURS: 25,
  BANK_NAME: 26,
  BANK_ACCOUNT_NUMBER: 27,
  ADJUSTMENT_HISTORY: 28,
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('People Space')
    .addItem('Inisialisasi Sheet & Folder Drive', 'setupSpreadsheet')
    .addItem('Rapikan Format Kolom Rupiah', 'formatReimbursementSheet')
    .addItem('Kirim Pengingat Harian ke Admin', 'sendDailyPendingDigest')
    .addToUi();
}

/**
 * Jalankan fungsi ini satu kali di Apps Script Editor untuk membuat 4 tab
 * (Reimbursements, Overtimes, Users, Config) beserta folder Google Drive bukti.
 */
function setupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSchema_(ss);

  const cfg = readConfigMap_(ss);
  if (!cfg.drive_folder_id) {
    const folder = DriveApp.createFolder(APP_DEFAULTS.DEFAULT_FOLDER_NAME);
    upsertConfigKey_(ss, 'drive_folder_id', folder.getId());
  }
  if (!cfg.overtime_drive_folder_id) {
    const ovtFolder = DriveApp.createFolder(APP_DEFAULTS.DEFAULT_OVERTIME_FOLDER_NAME);
    upsertConfigKey_(ss, 'overtime_drive_folder_id', ovtFolder.getId());
  }

  const ownerEmail = Session.getEffectiveUser().getEmail().toLowerCase().trim();
  if (!cfg.owner_email && ownerEmail) {
    upsertConfigKey_(ss, 'owner_email', ownerEmail);
  }
  upsertConfigKey_(
    ss,
    'super_admin_email',
    cfg.super_admin_email || APP_DEFAULTS.SUPER_ADMIN_DEFAULT_EMAIL
  );
  if (!cfg.company_name) upsertConfigKey_(ss, 'company_name', 'People Space');
  upsertConfigKey_(ss, 'admin_1_name', cfg.admin_1_name || APP_DEFAULTS.ADMIN_1_DEFAULT_NAME);
  upsertConfigKey_(ss, 'admin_1_email', cfg.admin_1_email || APP_DEFAULTS.ADMIN_1_DEFAULT_EMAIL);
  upsertConfigKey_(ss, 'admin_2_name', cfg.admin_2_name || APP_DEFAULTS.ADMIN_2_DEFAULT_NAME);
  upsertConfigKey_(ss, 'admin_2_email', cfg.admin_2_email || APP_DEFAULTS.ADMIN_2_DEFAULT_EMAIL);
  upsertConfigKey_(
    ss,
    'hr_overtime_name',
    cfg.hr_overtime_name || APP_DEFAULTS.HR_OVERTIME_DEFAULT_NAME
  );
  upsertConfigKey_(
    ss,
    'hr_overtime_email',
    cfg.hr_overtime_email || APP_DEFAULTS.HR_OVERTIME_DEFAULT_EMAIL
  );

  upsertConfigKey_(
    ss,
    'overtime_ump_jakarta',
    cfg.overtime_ump_jakarta || String(APP_DEFAULTS.OVERTIME_UMP_JAKARTA)
  );
  upsertConfigKey_(
    ss,
    'overtime_pay_percent',
    cfg.overtime_pay_percent || String(APP_DEFAULTS.OVERTIME_PAY_PERCENT)
  );
  upsertConfigKey_(ss, 'maintenance_mode', cfg.maintenance_mode || 'false');
  upsertConfigKey_(
    ss,
    'maintenance_message',
    cfg.maintenance_message || APP_DEFAULTS.DEFAULT_MAINTENANCE_MESSAGE
  );

  upsertConfigKey_(ss, 'spreadsheet_id', ss.getId());
  seedInitialUsers_(ss);
  formatReimbursementSheet();
}

function formatReimbursementSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_REIMBURSEMENTS);
  if (sheet) {
    sheet.setFrozenRows(1);
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.getRange(2, COL.AMOUNT, lastRow - 1, 1).setNumberFormat('"Rp "#,##0');
    }
  }
  const ovtSheet = ss.getSheetByName(APP_DEFAULTS.SHEET_OVERTIMES);
  if (ovtSheet) {
    ovtSheet.setFrozenRows(1);
    const lastOvtRow = ovtSheet.getLastRow();
    if (lastOvtRow > 1) {
      ovtSheet.getRange(2, OVT_COL.DURATION_HOURS, lastOvtRow - 1, 1).setNumberFormat('0.00');
      ovtSheet.getRange(2, OVT_COL.TOTAL_BAYARAN, lastOvtRow - 1, 1).setNumberFormat('"Rp "#,##0');
      ovtSheet.getRange(2, OVT_COL.REQUESTED_DURATION_HOURS, lastOvtRow - 1, 1).setNumberFormat('0.00');
    }
  }
}

function doGet() {
  return jsonOut_({
    ok: true,
    service: 'People Space Reimbursement & Overtime Apps Script Backend',
    timestamp: new Date().toISOString(),
  });
}

/**
 * Endpoint utama untuk seluruh operasi React app.
 * Menerima Content-Type: text/plain agar bebas CORS preflight di browser.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut_({ ok: false, error: 'Payload kosong.' });
    }

    const payload = JSON.parse(e.postData.contents);
    const action = String(payload.action || '').trim();

    if (action === 'ping') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      return jsonOut_({
        ok: true,
        spreadsheetId: ss.getId(),
        spreadsheetTitle: ss.getName(),
      });
    }

    // Verifikasi cryptographical Firebase ID Token di server Google
    const authUser = verifyFirebaseIdToken_(payload.idToken);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSchema_(ss);

    const cfg = readConfigMap_(ss);
    const users = readUsers_(ss);
    const resolvedRole = resolveRole_(authUser.email, ss, cfg, users);

    if (action === 'getWorkspaceBundle') {
      return jsonOut_(handleGetWorkspaceBundle_(ss, cfg, users, authUser, resolvedRole));
    }

    if (resolvedRole === 'unregistered') {
      return jsonOut_({
        ok: false,
        error: 'Email ' + authUser.email + ' belum terdaftar di tab Users Spreadsheet.',
      });
    }

    // Guard Read-Only Maintenance Mode (mengunci SEMUA role termasuk Admin & Super Admin)
    if (WRITE_ACTIONS.indexOf(action) !== -1) {
      const maintenance = getMaintenanceStateFromConfig_(cfg);
      if (maintenance.maintenanceMode) {
        return jsonOut_({
          ok: false,
          error: maintenance.maintenanceMessage,
          maintenanceMode: true,
        });
      }
    }

    if (resolvedRole === 'hr' && action !== 'getOvertimeEvidencePreview') {
      return jsonOut_({ ok: false, error: 'Role HR hanya dapat melihat data overtime.' });
    }

    if (action === 'submitClaim') {
      return jsonOut_(handleSubmitClaim_(ss, cfg, users, authUser, payload));
    }

    if (action === 'reviseClaim') {
      return jsonOut_(handleReviseClaim_(ss, cfg, authUser, payload));
    }

    if (action === 'saveEmployeeBankProfile') {
      if (resolvedRole !== 'karyawan') {
        return jsonOut_({ ok: false, error: 'Hanya karyawan yang dapat mengubah rekening profilnya.' });
      }
      return jsonOut_(handleSaveEmployeeBankProfile_(ss, users, authUser, payload));
    }

    if (action === 'getReceiptPreview') {
      return jsonOut_(handleGetReceiptPreview_(ss, authUser, resolvedRole, payload));
    }

    if (action === 'adminDecision') {
      if (resolvedRole !== 'admin_1' && resolvedRole !== 'admin_2') {
        return jsonOut_({ ok: false, error: 'Hanya Finance atau Admin 2 yang dapat memutuskan klaim.' });
      }
      return jsonOut_(handleAdminDecision_(ss, cfg, resolvedRole, payload));
    }

    if (action === 'submitOvertime') {
      return jsonOut_(handleSubmitOvertime_(ss, cfg, users, authUser, resolvedRole, payload));
    }

    if (action === 'editOvertime') {
      return jsonOut_(handleEditOvertime_(ss, cfg, authUser, resolvedRole, payload));
    }

    if (action === 'overtimeDecision') {
      return jsonOut_(handleOvertimeDecision_(ss, cfg, users, authUser, resolvedRole, payload));
    }

    if (action === 'adjustApprovedOvertime') {
      return jsonOut_(handleAdjustApprovedOvertime_(ss, cfg, users, authUser, resolvedRole, payload));
    }

    if (action === 'getOvertimeEvidencePreview') {
      return jsonOut_(handleGetOvertimeEvidencePreview_(ss, cfg, users, authUser, resolvedRole, payload));
    }

    if (action === 'saveConfig') {
      if (
        resolvedRole !== 'super_admin' &&
        resolvedRole !== 'admin_1' &&
        resolvedRole !== 'admin_2' &&
        resolvedRole !== 'setup_owner'
      ) {
        return jsonOut_({ ok: false, error: 'Akses ditolak untuk mengubah konfigurasi.' });
      }
      return jsonOut_(handleSaveConfig_(ss, payload.config || {}, resolvedRole));
    }

    if (action === 'saveUsers') {
      if (
        resolvedRole !== 'super_admin' &&
        resolvedRole !== 'admin_1' &&
        resolvedRole !== 'admin_2' &&
        resolvedRole !== 'setup_owner'
      ) {
        return jsonOut_({ ok: false, error: 'Akses ditolak untuk mengubah whitelist.' });
      }
      return jsonOut_(handleSaveUsers_(ss, payload.users || []));
    }

    return jsonOut_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonOut_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function isUserHr_(emailLower, cfg, resolvedRole) {
  if (resolvedRole === 'admin_1' || resolvedRole === 'admin_2') return false;
  const hrEmail = String(cfg.hr_overtime_email || '').toLowerCase().trim();
  return (
    resolvedRole === 'hr' ||
    (Boolean(hrEmail) && emailLower === hrEmail)
  );
}

function getDefaultAdmin2Email_(cfg, users) {
  const cfgEmail = String((cfg && cfg.admin_2_email) || '').toLowerCase().trim();
  if (cfgEmail && cfgEmail.indexOf('@') !== -1) return cfgEmail;
  const found = (users || []).find(function (u) {
    return u.active && u.role === 'admin_2' && u.email && u.email.indexOf('@') !== -1;
  });
  return found ? found.email : '';
}

function sanitizeUserBankDetails_(user) {
  const safeUser = Object.assign({}, user);
  delete safeUser.bankName;
  delete safeUser.bankAccountNumber;
  return safeUser;
}

function handleGetWorkspaceBundle_(ss, cfg, users, authUser, resolvedRole) {
  const matchedUser =
    users.find(function (u) {
      return u.email === authUser.email && u.active;
    }) || null;

  const maintenance = getMaintenanceStateFromConfig_(cfg);

  const isFinanceOnly = resolvedRole === 'admin_1';
  const isSoleOvertimeApprover = resolvedRole === 'admin_2';
  const canViewReimbursementAdmin =
    resolvedRole === 'super_admin' ||
    resolvedRole === 'admin_1' ||
    resolvedRole === 'admin_2' ||
    resolvedRole === 'setup_owner';
  const canManageAdminSettings = canViewReimbursementAdmin;

  const supervisedUsers = isFinanceOnly
    ? []
    : users.filter(function (u) {
        return u.active && u.supervisorEmail === authUser.email;
      });
  const isSupervisor =
    resolvedRole !== 'hr' &&
    !isFinanceOnly &&
    (isSoleOvertimeApprover || supervisedUsers.length > 0);
  const defaultAdmin2Email = getDefaultAdmin2Email_(cfg, users);
  const hasOvertimeApprover = Boolean(
    (defaultAdmin2Email && defaultAdmin2Email !== authUser.email) ||
      (matchedUser &&
        matchedUser.supervisorEmail &&
        matchedUser.supervisorEmail !== authUser.email)
  );

  const baseConfig = {
    spreadsheetId: ss.getId(),
    driveFolderId: cfg.drive_folder_id || '',
    overtimeDriveFolderId: cfg.overtime_drive_folder_id || cfg.drive_folder_id || '',
    companyName: cfg.company_name || 'People Space',
    admin1Email: !canManageAdminSettings ? '' : (cfg.admin_1_email || '').toLowerCase(),
    admin1Name: cfg.admin_1_name || APP_DEFAULTS.ADMIN_1_DEFAULT_NAME,
    admin2Email: !canManageAdminSettings ? '' : (cfg.admin_2_email || '').toLowerCase(),
    admin2Name: cfg.admin_2_name || APP_DEFAULTS.ADMIN_2_DEFAULT_NAME,
    hrOvertimeEmail: !canManageAdminSettings
      ? ''
      : (cfg.hr_overtime_email || '').toLowerCase(),
    hrOvertimeName:
      cfg.hr_overtime_name || APP_DEFAULTS.HR_OVERTIME_DEFAULT_NAME,
    appsScriptUrl: cfg.apps_script_url || '',
    ownerEmail: !canManageAdminSettings ? '' : (cfg.owner_email || '').toLowerCase(),
    superAdminEmail: !canManageAdminSettings
      ? ''
      : (cfg.super_admin_email || APP_DEFAULTS.SUPER_ADMIN_DEFAULT_EMAIL).toLowerCase(),
    overtimeUmpJakarta: Number(cfg.overtime_ump_jakarta || APP_DEFAULTS.OVERTIME_UMP_JAKARTA) || 5729876,
    overtimePayPercent:
      cfg.overtime_pay_percent !== undefined && cfg.overtime_pay_percent !== '' && !isNaN(Number(cfg.overtime_pay_percent))
        ? Number(cfg.overtime_pay_percent)
        : APP_DEFAULTS.OVERTIME_PAY_PERCENT,
    maintenanceMode: maintenance.maintenanceMode,
    maintenanceMessage: maintenance.maintenanceMessage,
  };

  if (resolvedRole === 'unregistered') {
    return {
      ok: true,
      bundle: {
        config: baseConfig,
        users: [],
        claims: [],
        overtimes: [],
        resolvedRole: 'unregistered',
        isSupervisor: false,
        hasOvertimeApprover: false,
        currentUserProfile: null,
      },
    };
  }

  const allClaims = readClaims_(ss);
  const allOvertimes = isFinanceOnly ? [] : readOvertimes_(ss, cfg);

  if (resolvedRole === 'hr') {
    return {
      ok: true,
      bundle: {
        config: baseConfig,
        users: users.map(sanitizeUserBankDetails_),
        claims: [],
        overtimes: allOvertimes,
        resolvedRole: 'hr',
        isSupervisor: false,
        hasOvertimeApprover: false,
        currentUserProfile: matchedUser
          ? sanitizeUserBankDetails_(matchedUser)
          : null,
      },
    };
  }

  const supervisedEmailMap = {};
  supervisedUsers.forEach(function (u) {
    supervisedEmailMap[u.email] = true;
  });

  const ownAndSupervisedOvertimes = allOvertimes.filter(function (o) {
    if (o.employeeEmail === authUser.email) return true;
    if (o.supervisorEmail === authUser.email) return true;
    if (supervisedEmailMap[o.employeeEmail]) return true;
    return false;
  });

  if (canManageAdminSettings) {
    return {
      ok: true,
      bundle: {
        config: baseConfig,
        users: users.map(sanitizeUserBankDetails_),
        claims: canViewReimbursementAdmin
          ? isFinanceOnly
            ? allClaims.filter(function (c) {
                return c.statusAdmin2 === 'APPROVED';
              })
            : allClaims
          : allClaims.filter(function (c) {
              return c.employeeEmail === authUser.email;
            }),
        overtimes: isFinanceOnly
          ? []
          : isSoleOvertimeApprover ||
            resolvedRole === 'super_admin' ||
            resolvedRole === 'setup_owner'
          ? allOvertimes
          : ownAndSupervisedOvertimes,
        resolvedRole: resolvedRole,
        isSupervisor: isSupervisor,
        hasOvertimeApprover: hasOvertimeApprover,
        currentUserProfile: matchedUser,
      },
    };
  }

  // ISOLASI KETAT KARYAWAN / ATASAN NON-ADMIN DI SERVER APPS SCRIPT:
  // - Karyawan biasa hanya melihat klaim & overtime miliknya sendiri.
  // - Atasan hanya melihat overtime milik sendiri + tim langsungnya, dan tidak melihat reimbursement orang lain.
  const ownClaims = allClaims.filter(function (c) {
    return c.employeeEmail === authUser.email;
  });

  const visibleUsers = [];
  const seenEmails = {};
  if (matchedUser) {
    visibleUsers.push(matchedUser);
    seenEmails[matchedUser.email] = true;
  }
  supervisedUsers.forEach(function (su) {
    if (!seenEmails[su.email]) {
      visibleUsers.push(sanitizeUserBankDetails_(su));
      seenEmails[su.email] = true;
    }
  });

  return {
    ok: true,
    bundle: {
      config: baseConfig,
      users: visibleUsers,
      claims: ownClaims,
      overtimes: ownAndSupervisedOvertimes,
      resolvedRole: 'karyawan',
      isSupervisor: isSupervisor,
      hasOvertimeApprover: hasOvertimeApprover,
      currentUserProfile: matchedUser,
    },
  };
}

function handleSubmitClaim_(ss, cfg, users, authUser, payload) {
  const amount = Number(payload.amount) || 0;
  const reason = String(payload.reason || '').trim();
  const expenseDate = String(payload.expenseDate || '').trim();
  const category = String(payload.category || 'Operation Bisnis').trim();
  const bankName = String(payload.bankName || '').trim();
  const bankAccountNumber = String(payload.bankAccountNumber || '').trim();

  if (amount <= 0) throw new Error('Nominal harus lebih besar dari Rp 0.');
  if (amount > 1000000) throw new Error('Nominal reimbursement maksimal Rp 1.000.000 per pengajuan.');
  if (!reason) throw new Error('Alasan reimbursement wajib diisi.');
  if (!bankName) throw new Error('Nama bank wajib diisi.');
  if (!bankAccountNumber) throw new Error('Nomor rekening wajib diisi.');
  if (!payload.fileBase64) throw new Error('Bukti pengeluaran wajib dilampirkan.');

  const uploaded = uploadBase64ToDrive_(
    cfg.drive_folder_id || '',
    payload.fileBase64,
    payload.fileName || 'bukti',
    payload.fileMime || 'application/octet-stream'
  );

  const profile = users.find(function (u) {
    return u.email === authUser.email;
  });
  const employeeName = (profile && profile.fullName) || authUser.name || authUser.email;
  const nowIso = new Date().toISOString();
  const claimId = generateClaimId_();

  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_REIMBURSEMENTS);
  const targetRow = Math.max(sheet.getLastRow() + 1, 2);
  sheet.getRange(targetRow, COL.BANK_ACCOUNT_NUMBER).setNumberFormat('@');
  sheet.getRange(targetRow, 1, 1, 23).setValues([[
    claimId,
    nowIso,
    nowIso,
    authUser.email,
    employeeName,
    expenseDate,
    category,
    amount,
    reason,
    uploaded.fileId,
    uploaded.webViewLink,
    uploaded.fileName,
    uploaded.mimeType,
    'PENDING',
    '',
    '',
    'PENDING',
    '',
    '',
    'Menunggu Admin HRGA',
    0,
    bankName,
    bankAccountNumber,
  ]]);

  notifyAdminSafe_(cfg.admin_2_email, {
    subject: '[People Space] Pengajuan Baru ' + claimId + ' — ' + employeeName,
    body:
      'Terdapat pengajuan reimbursement baru yang menunggu pemeriksaan kelayakan Admin HRGA:\n\n' +
      '- ID Klaim: ' + claimId + '\n' +
      '- Karyawan: ' + employeeName + ' (' + authUser.email + ')\n' +
      (profile && profile.organization ? '- Divisi / Cabang: ' + profile.organization + ' · ' + profile.branchName + '\n' : '') +
      '- Kategori: ' + category + '\n' +
      '- Nominal: ' + formatIdr_(amount) + '\n' +
      '- Rekening Pencairan: ' + bankName + ' - ' + bankAccountNumber + '\n' +
      '- Alasan: ' + reason + '\n' +
      '- Link Bukti: ' + uploaded.webViewLink,
  });

  return { ok: true, id: claimId };
}

function handleReviseClaim_(ss, cfg, authUser, payload) {
  const claimId = String(payload.claimId || '').trim();
  if (!claimId) throw new Error('ID klaim tidak valid.');

  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_REIMBURSEMENTS);
  const rowNum = findClaimRowById_(sheet, claimId);
  if (rowNum < 2) throw new Error('Data klaim tidak ditemukan.');

  const existing = sheet.getRange(rowNum, 1, 1, 23).getValues()[0];
  const ownerEmail = String(existing[COL.EMPLOYEE_EMAIL - 1] || '').toLowerCase().trim();
  if (ownerEmail !== authUser.email) {
    throw new Error('Anda tidak memiliki izin untuk merevisi klaim milik karyawan lain.');
  }
  const currentS1 = String(existing[COL.STATUS_ADMIN_1 - 1] || 'PENDING').toUpperCase().trim();
  const currentS2 = String(existing[COL.STATUS_ADMIN_2 - 1] || 'PENDING').toUpperCase().trim();
  if (currentS1 !== 'PENDING' || currentS2 !== 'PENDING') {
    throw new Error('Klaim yang sudah diproses tidak dapat diedit.');
  }

  let receiptFileId = String(existing[COL.RECEIPT_FILE_ID - 1] || '');
  let receiptUrl = String(existing[COL.RECEIPT_URL - 1] || '');
  let receiptName = String(existing[COL.RECEIPT_NAME - 1] || '');
  let receiptMime = String(existing[COL.RECEIPT_MIME - 1] || '');

  if (payload.fileBase64) {
    const uploaded = uploadBase64ToDrive_(
      cfg.drive_folder_id || '',
      payload.fileBase64,
      payload.fileName || 'bukti-revisi',
      payload.fileMime || 'application/octet-stream'
    );
    receiptFileId = uploaded.fileId;
    receiptUrl = uploaded.webViewLink;
    receiptName = uploaded.fileName;
    receiptMime = uploaded.mimeType;
  }

  const amount = Number(payload.amount) || 0;
  if (amount <= 0) throw new Error('Nominal harus lebih besar dari Rp 0.');
  if (amount > 1000000) throw new Error('Nominal reimbursement maksimal Rp 1.000.000 per pengajuan.');

  const bankName = String(payload.bankName || existing[COL.BANK_NAME - 1] || '').trim();
  const bankAccountNumber = String(payload.bankAccountNumber || existing[COL.BANK_ACCOUNT_NUMBER - 1] || '').trim();
  if (!bankName) throw new Error('Nama bank wajib diisi.');
  if (!bankAccountNumber) throw new Error('Nomor rekening wajib diisi.');

  const nowIso = new Date().toISOString();
  const nextRevision = (Number(existing[COL.REVISION_COUNT - 1]) || 0) + 1;

  sheet.getRange(rowNum, COL.BANK_ACCOUNT_NUMBER).setNumberFormat('@');
  sheet.getRange(rowNum, 1, 1, 23).setValues([[
    claimId,
    existing[COL.CREATED_AT - 1],
    nowIso,
    ownerEmail,
    existing[COL.EMPLOYEE_NAME - 1],
    String(payload.expenseDate || ''),
    String(payload.category || 'Operation Bisnis'),
    amount,
    String(payload.reason || '').trim(),
    receiptFileId,
    receiptUrl,
    receiptName,
    receiptMime,
    'PENDING',
    '',
    '',
    'PENDING',
    '',
    '',
    'Menunggu Admin HRGA',
    nextRevision,
    bankName,
    bankAccountNumber,
  ]]);

  notifyAdminSafe_(cfg.admin_2_email, {
    subject: '[People Space] Revisi Klaim ' + claimId + ' (Revisi ke-' + nextRevision + ')',
    body:
      'Karyawan telah mengirim revisi klaim ' + claimId + '. Klaim menunggu pemeriksaan ulang kelayakan oleh Admin HRGA.',
  });

  return { ok: true, id: claimId };
}

function handleAdminDecision_(ss, cfg, resolvedRole, payload) {
  const claimId = String(payload.claimId || '').trim();
  const decision = String(payload.decision || '').trim().toUpperCase();
  const note = String(payload.note || '').trim();

  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    throw new Error('Keputusan harus APPROVED atau REJECTED.');
  }
  if (decision === 'REJECTED' && !note) {
    throw new Error('Alasan penolakan wajib diisi.');
  }

  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_REIMBURSEMENTS);
  const rowNum = findClaimRowById_(sheet, claimId);
  if (rowNum < 2) throw new Error('Data klaim tidak ditemukan.');

  const row = sheet.getRange(rowNum, 1, 1, 23).getValues()[0];
  const nowIso = new Date().toISOString();

  let status1 = String(row[COL.STATUS_ADMIN_1 - 1] || 'PENDING').toUpperCase();
  let status2 = String(row[COL.STATUS_ADMIN_2 - 1] || 'PENDING').toUpperCase();

  if (resolvedRole === 'admin_1') {
    if (status1 !== 'PENDING' || status2 !== 'APPROVED') {
      throw new Error('Finance hanya dapat memproses klaim yang telah disetujui Admin HRGA.');
    }
    status1 = decision;
    sheet.getRange(rowNum, COL.STATUS_ADMIN_1, 1, 3).setValues([[decision, note, nowIso]]);
  } else if (resolvedRole === 'admin_2') {
    if (status1 !== 'PENDING' || status2 !== 'PENDING') {
      throw new Error('Klaim ini sudah melewati tahap pemeriksaan Admin HRGA.');
    }
    status2 = decision;
    sheet.getRange(rowNum, COL.STATUS_ADMIN_2, 1, 3).setValues([[decision, note, nowIso]]);
  } else {
    throw new Error('Anda tidak memiliki izin untuk memutuskan klaim reimbursement.');
  }

  const overall = computeOverallStatus_(status1, status2);
  sheet.getRange(rowNum, COL.UPDATED_AT).setValue(nowIso);
  sheet.getRange(rowNum, COL.OVERALL_STATUS).setValue(overall);

  const empEmail = String(row[COL.EMPLOYEE_EMAIL - 1] || '').trim();
  if (resolvedRole === 'admin_2' && decision === 'APPROVED') {
    notifyAdminSafe_(cfg.admin_1_email, {
      subject: '[People Space] Klaim Eligible ' + claimId,
      body:
        'Admin HRGA menyetujui klaim berikut sebagai eligible. Klaim menunggu keputusan Finance:\n\n' +
        '- ID Klaim: ' + claimId + '\n' +
        '- Karyawan: ' + row[COL.EMPLOYEE_NAME - 1] + ' (' + empEmail + ')\n' +
        '- Nominal: ' + formatIdr_(row[COL.AMOUNT - 1]) + '\n',
    });
  }
  if (empEmail && (overall === 'Disetujui' || overall === 'Ditolak')) {
    try {
      MailApp.sendEmail(
        empEmail,
        '[People Space] Update Klaim ' + claimId + ': ' + overall,
        'Halo ' + row[COL.EMPLOYEE_NAME - 1] + ',\n\n' +
          'Status klaim ' + claimId + ' (' + formatIdr_(row[COL.AMOUNT - 1]) + ') kini: ' + overall + '.\n' +
          (note ? 'Catatan admin: ' + note + '\n' : '')
      );
    } catch (mailErr) {
      Logger.log('MailApp skipped: ' + mailErr);
    }
  }

  return { ok: true, overallStatus: overall };
}

function handleGetReceiptPreview_(ss, authUser, resolvedRole, payload) {
  const claimId = String(payload.claimId || '').trim();
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_REIMBURSEMENTS);
  const rowNum = findClaimRowById_(sheet, claimId);
  if (rowNum < 2) throw new Error('Klaim tidak ditemukan.');

  const row = sheet.getRange(rowNum, 1, 1, 21).getValues()[0];
  const ownerEmail = String(row[COL.EMPLOYEE_EMAIL - 1] || '').toLowerCase().trim();
  const status2 = String(row[COL.STATUS_ADMIN_2 - 1] || 'PENDING').toUpperCase().trim();

  if (resolvedRole === 'admin_1' && status2 !== 'APPROVED') {
    throw new Error('Finance hanya dapat melihat bukti klaim yang telah disetujui Admin HRGA.');
  }

  const allowed =
    resolvedRole === 'super_admin' ||
    resolvedRole === 'admin_1' ||
    resolvedRole === 'admin_2' ||
    resolvedRole === 'setup_owner' ||
    ownerEmail === authUser.email;

  if (!allowed) {
    throw new Error('Anda tidak memiliki izin melihat bukti klaim karyawan lain.');
  }

  return readDrivePreviewByFileId_(
    String(row[COL.RECEIPT_FILE_ID - 1] || '').trim(),
    String(row[COL.RECEIPT_URL - 1] || '')
  );
}

function computeOvertimeDurationServer_(startTime, endTime) {
  const sMatch = /^(\d{1,2}):(\d{2})$/.exec(String(startTime || '').trim());
  const eMatch = /^(\d{1,2}):(\d{2})$/.exec(String(endTime || '').trim());
  if (!sMatch || !eMatch) {
    throw new Error('Format jam mulai dan jam selesai harus HH:mm.');
  }
  const sh = Number(sMatch[1]);
  const sm = Number(sMatch[2]);
  const eh = Number(eMatch[1]);
  const em = Number(eMatch[2]);
  if (sh > 23 || eh > 23 || sm > 59 || em > 59) {
    throw new Error('Jam mulai atau jam selesai tidak valid.');
  }
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  if (endMin <= startMin) {
    throw new Error('Jam selesai harus setelah jam mulai.');
  }
  const diffMin = endMin - startMin;
  return {
    minutes: diffMin,
    hours: Number((diffMin / 60).toFixed(6)),
  };
}

function formatOvertimeHmsServer_(durationHours) {
  const totalSeconds = Math.max(0, Math.round((Number(durationHours) || 0) * 3600));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const parts = [];
  if (h > 0) parts.push(h + ' jam');
  if (m > 0) parts.push(m + ' menit');
  if (s > 0 || parts.length === 0) parts.push(s + ' detik');
  return parts.join(' ');
}

function computeOvertimePayServer_(durationHours, cfg) {
  const ump =
    Number((cfg && cfg.overtime_ump_jakarta) || APP_DEFAULTS.OVERTIME_UMP_JAKARTA) ||
    5729876;
  const hrs = Number(durationHours) || 0;
  return Math.round((ump / 173) * hrs);
}

function handleSubmitOvertime_(ss, cfg, users, authUser, resolvedRole, payload) {
  if (resolvedRole === 'admin_1') {
    throw new Error('Akun Finance hanya memiliki akses Reimbursement dan tidak memiliki akses Overtime.');
  }

  const overtimeDate = String(payload.overtimeDate || '').trim();
  const startTime = String(payload.startTime || '').trim();
  const endTime = String(payload.endTime || '').trim();
  const reason = String(payload.reason || '').trim();
  const bankName = String(payload.bankName || '').trim();
  const bankAccountNumber = String(payload.bankAccountNumber || '').trim();

  if (!overtimeDate) throw new Error('Tanggal overtime wajib diisi.');
  if (!bankName) throw new Error('Nama bank wajib diisi.');
  if (!bankAccountNumber) throw new Error('Nomor rekening wajib diisi.');
  if (!reason || reason.length < 5) {
    throw new Error('Alasan / detail pekerjaan overtime wajib diisi minimal 5 karakter.');
  }
  const dur = computeOvertimeDurationServer_(startTime, endTime);
  const totalBayaran = computeOvertimePayServer_(dur.hours, cfg);
  var uploaded = {
    fileId: '',
    webViewLink: '',
    fileName: '',
    mimeType: '',
  };
  if (payload.fileBase64) {
    const folderId = cfg.overtime_drive_folder_id || cfg.drive_folder_id || '';
    uploaded = uploadBase64ToDrive_(
      folderId,
      payload.fileBase64,
      payload.fileName || 'bukti-overtime',
      payload.fileMime || 'application/octet-stream'
    );
  }

  const profile = users.find(function (u) {
    return u.email === authUser.email;
  });
  const employeeName = (profile && profile.fullName) || authUser.name || authUser.email;
  const profileSupervisorEmail = String((profile && profile.supervisorEmail) || '')
    .toLowerCase()
    .trim();
  const admin2Email = getDefaultAdmin2Email_(cfg, users);

  const effectiveSupEmail =
    admin2Email && admin2Email !== authUser.email
      ? admin2Email
      : profileSupervisorEmail && profileSupervisorEmail !== authUser.email
      ? profileSupervisorEmail
      : '';

  if (!effectiveSupEmail) {
    throw new Error(
      'Approver overtime (Admin 2 / Atasan Langsung) belum ditetapkan. Hubungi Admin sebelum mengajukan overtime.'
    );
  }
  const initialStatusSup = 'PENDING';
  const initialSupNote = '';
  const nowIso = new Date().toISOString();
  const initialSupActedAt = '';
  const initialOverall = computeOvertimeOverallStatus_(initialStatusSup);
  const overtimeId = generateOvertimeId_();

  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_OVERTIMES);
  const targetRow = Math.max(sheet.getLastRow() + 1, 2);
  sheet.getRange(targetRow, OVT_COL.OVERTIME_DATE).setNumberFormat('@');
  sheet.getRange(targetRow, OVT_COL.START_TIME, 1, 2).setNumberFormat('@');
  sheet.getRange(targetRow, OVT_COL.DURATION_HOURS).setNumberFormat('0.00####');
  sheet.getRange(targetRow, OVT_COL.TOTAL_BAYARAN).setNumberFormat('"Rp "#,##0');
  sheet.getRange(targetRow, OVT_COL.REQUESTED_DURATION_HOURS).setNumberFormat('0.00####');
  sheet.getRange(targetRow, OVT_COL.BANK_ACCOUNT_NUMBER).setNumberFormat('@');
  sheet.getRange(targetRow, 1, 1, 27).setValues([[
    overtimeId,
    nowIso,
    nowIso,
    authUser.email,
    employeeName,
    effectiveSupEmail,
    overtimeDate,
    startTime,
    endTime,
    dur.minutes,
    dur.hours,
    reason,
    uploaded.fileId,
    uploaded.webViewLink,
    uploaded.fileName,
    uploaded.mimeType,
    initialStatusSup,
    initialSupNote,
    initialSupActedAt,
    '',
    '',
    '',
    initialOverall,
    totalBayaran,
    dur.hours,
    bankName,
    bankAccountNumber,
  ]]);

  if (effectiveSupEmail && effectiveSupEmail.indexOf('@') !== -1) {
    try {
      MailApp.sendEmail(
        effectiveSupEmail,
        '[People Space] Pengajuan Overtime ' + overtimeId + ' — ' + employeeName,
        'Terdapat pengajuan overtime baru yang menunggu persetujuan Anda:\n\n' +
          '- ID Overtime: ' + overtimeId + '\n' +
          '- Karyawan: ' + employeeName + ' (' + authUser.email + ')\n' +
          '- Tanggal: ' + overtimeDate + '\n' +
          '- Jam: ' + startTime + ' - ' + endTime + ' (' + formatOvertimeHmsServer_(dur.hours) + ')\n' +
          '- Alasan: ' + reason + '\n' +
          '- Link Bukti: ' + uploaded.webViewLink
      );
    } catch (mailErr) {
      Logger.log('Overtime email skipped: ' + mailErr);
    }
  }

  return { ok: true, id: overtimeId };
}

function handleEditOvertime_(ss, cfg, authUser, resolvedRole, payload) {
  if (resolvedRole !== 'karyawan') {
    throw new Error('Hanya karyawan yang dapat mengedit pengajuan overtime miliknya.');
  }
  const overtimeId = String(payload.overtimeId || '').trim();
  if (!overtimeId) throw new Error('ID overtime tidak valid.');

  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_OVERTIMES);
  const rowNum = findClaimRowById_(sheet, overtimeId);
  if (rowNum < 2) throw new Error('Data overtime tidak ditemukan.');
  const row = sheet.getRange(rowNum, 1, 1, 27).getValues()[0];
  const ownerEmail = String(row[OVT_COL.EMPLOYEE_EMAIL - 1] || '').toLowerCase().trim();
  if (ownerEmail !== authUser.email) {
    throw new Error('Anda tidak memiliki izin untuk mengedit overtime milik karyawan lain.');
  }
  const statusSupervisor = String(row[OVT_COL.STATUS_SUPERVISOR - 1] || 'PENDING').toUpperCase().trim();
  if (statusSupervisor !== 'PENDING') {
    throw new Error('Overtime yang sudah diproses tidak dapat diedit.');
  }

  const overtimeDate = String(payload.overtimeDate || '').trim();
  const startTime = String(payload.startTime || '').trim();
  const endTime = String(payload.endTime || '').trim();
  const reason = String(payload.reason || '').trim();
  const bankName = String(payload.bankName || '').trim();
  const bankAccountNumber = String(payload.bankAccountNumber || '').trim();
  if (!overtimeDate) throw new Error('Tanggal overtime wajib diisi.');
  if (!bankName) throw new Error('Nama bank wajib diisi.');
  if (!bankAccountNumber) throw new Error('Nomor rekening wajib diisi.');
  if (!reason || reason.length < 5) {
    throw new Error('Alasan / detail pekerjaan overtime wajib diisi minimal 5 karakter.');
  }
  const duration = computeOvertimeDurationServer_(startTime, endTime);
  let evidence = {
    fileId: String(row[OVT_COL.EVIDENCE_FILE_ID - 1] || ''),
    webViewLink: String(row[OVT_COL.EVIDENCE_URL - 1] || ''),
    fileName: String(row[OVT_COL.EVIDENCE_NAME - 1] || ''),
    mimeType: String(row[OVT_COL.EVIDENCE_MIME - 1] || ''),
  };
  if (payload.fileBase64) {
    evidence = uploadBase64ToDrive_(
      cfg.overtime_drive_folder_id || cfg.drive_folder_id || '',
      payload.fileBase64,
      payload.fileName || 'bukti-overtime',
      payload.fileMime || 'application/octet-stream'
    );
  }

  row[OVT_COL.UPDATED_AT - 1] = new Date().toISOString();
  row[OVT_COL.OVERTIME_DATE - 1] = overtimeDate;
  row[OVT_COL.START_TIME - 1] = startTime;
  row[OVT_COL.END_TIME - 1] = endTime;
  row[OVT_COL.DURATION_MINUTES - 1] = duration.minutes;
  row[OVT_COL.DURATION_HOURS - 1] = duration.hours;
  row[OVT_COL.REASON - 1] = reason;
  row[OVT_COL.EVIDENCE_FILE_ID - 1] = evidence.fileId;
  row[OVT_COL.EVIDENCE_URL - 1] = evidence.webViewLink;
  row[OVT_COL.EVIDENCE_NAME - 1] = evidence.fileName;
  row[OVT_COL.EVIDENCE_MIME - 1] = evidence.mimeType;
  row[OVT_COL.TOTAL_BAYARAN - 1] = computeOvertimePayServer_(duration.hours, cfg);
  row[OVT_COL.REQUESTED_DURATION_HOURS - 1] = duration.hours;
  row[OVT_COL.BANK_NAME - 1] = bankName;
  row[OVT_COL.BANK_ACCOUNT_NUMBER - 1] = bankAccountNumber;

  sheet.getRange(rowNum, OVT_COL.OVERTIME_DATE).setNumberFormat('@');
  sheet.getRange(rowNum, OVT_COL.START_TIME, 1, 2).setNumberFormat('@');
  sheet.getRange(rowNum, OVT_COL.DURATION_HOURS).setNumberFormat('0.00####');
  sheet.getRange(rowNum, OVT_COL.TOTAL_BAYARAN).setNumberFormat('"Rp "#,##0');
  sheet.getRange(rowNum, OVT_COL.REQUESTED_DURATION_HOURS).setNumberFormat('0.00####');
  sheet.getRange(rowNum, OVT_COL.BANK_ACCOUNT_NUMBER).setNumberFormat('@');
  sheet.getRange(rowNum, 1, 1, 27).setValues([row]);
  return { ok: true };
}

function handleOvertimeDecision_(ss, cfg, users, authUser, resolvedRole, payload) {
  if (resolvedRole === 'admin_1') {
    throw new Error('Akun Finance hanya memiliki akses Reimbursement dan tidak memiliki akses Overtime.');
  }

  const overtimeId = String(payload.overtimeId || '').trim();
  const actorType = String(payload.actorType || '').trim().toLowerCase();
  const decision = String(payload.decision || '').trim().toUpperCase();
  const note = String(payload.note || '').trim();

  if (actorType !== 'supervisor') {
    throw new Error('Persetujuan overtime hanya dilakukan oleh Admin 2 / Atasan Langsung.');
  }
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    throw new Error('Keputusan harus APPROVED atau REJECTED.');
  }
  if (decision === 'REJECTED' && !note) {
    throw new Error('Alasan penolakan wajib diisi.');
  }

  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_OVERTIMES);
  const rowNum = findClaimRowById_(sheet, overtimeId);
  if (rowNum < 2) throw new Error('Data overtime tidak ditemukan.');

  const row = sheet.getRange(rowNum, 1, 1, 25).getValues()[0];
  const empEmail = String(row[OVT_COL.EMPLOYEE_EMAIL - 1] || '').toLowerCase().trim();
  const empName = String(row[OVT_COL.EMPLOYEE_NAME - 1] || '').trim();
  const rowSupEmail = String(row[OVT_COL.SUPERVISOR_EMAIL - 1] || '').toLowerCase().trim();
  const existingDurationHours = Number(row[OVT_COL.DURATION_HOURS - 1]) || 0;
  const rawDurationMinutes = Number(row[OVT_COL.DURATION_MINUTES - 1]);
  const existingDurationMinutes =
    Number.isFinite(rawDurationMinutes) && rawDurationMinutes > 0
      ? rawDurationMinutes
      : Math.round(existingDurationHours * 60);
  const existingDurationSeconds = Math.max(
    0,
    Math.round(existingDurationMinutes * 60)
  );
  const existingReqRaw = row[OVT_COL.REQUESTED_DURATION_HOURS - 1];
  const storedReqHours =
    existingReqRaw !== '' && existingReqRaw !== undefined && existingReqRaw !== null && !isNaN(Number(existingReqRaw))
      ? Number(existingReqRaw)
      : existingDurationHours;
  const requestMatchesStoredDuration =
    Math.abs(storedReqHours - existingDurationHours) < 0.0005;
  const existingReqSeconds = requestMatchesStoredDuration
    ? existingDurationSeconds
    : Math.max(0, Math.round(storedReqHours * 3600));
  const existingReqHours = existingReqSeconds / 3600;

  let finalDurationSeconds = existingDurationSeconds;
  let finalDurationHours = Number((finalDurationSeconds / 3600).toFixed(6));
  let finalDurationMinutes = finalDurationSeconds / 60;
  let hasAdjustedHours =
    decision === 'APPROVED' &&
    Math.abs(finalDurationHours - existingDurationHours) >= (1 / 7200);

  if (
    decision === 'APPROVED' &&
    payload.approvedHours !== undefined &&
    payload.approvedHours !== null &&
    String(payload.approvedHours).trim() !== ''
  ) {
    const parsedHours = Number(String(payload.approvedHours).replace(',', '.').trim());
    if (!isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
      throw new Error('Jumlah jam yang disetujui harus lebih dari 0 dan maksimal 24 jam.');
    }
    finalDurationSeconds = Math.round(parsedHours * 3600);
    finalDurationHours = Number((finalDurationSeconds / 3600).toFixed(6));
    finalDurationMinutes = finalDurationSeconds / 60;
    hasAdjustedHours =
      finalDurationSeconds !== existingDurationSeconds ||
      Math.abs(finalDurationHours - existingDurationHours) >= (1 / 7200);
  }

  const empProfile = users.find(function (u) {
    return u.email === empEmail;
  });
  const currentSupEmail = String((empProfile && empProfile.supervisorEmail) || '')
    .toLowerCase()
    .trim();

  let statusSup = String(row[OVT_COL.STATUS_SUPERVISOR - 1] || 'PENDING').toUpperCase().trim();
  const rawSupEmail = rowSupEmail || currentSupEmail || (resolvedRole === 'admin_2' ? authUser.email : '');
  const effectiveSupEmail =
    rawSupEmail && rawSupEmail !== empEmail ? rawSupEmail : '';
  const isAlreadyFinal = statusSup === 'APPROVED' || statusSup === 'REJECTED';

  if (isAlreadyFinal) {
    throw new Error('Pengajuan overtime ini sudah berstatus final.');
  }

  const nowIso = new Date().toISOString();

  const isAllowedSup =
    resolvedRole !== 'hr' &&
    (resolvedRole === 'admin_2' ||
      (rowSupEmail && rowSupEmail === authUser.email) ||
      (currentSupEmail && currentSupEmail === authUser.email));
  if (!isAllowedSup) {
    throw new Error('Anda bukan approver overtime yang ditunjuk untuk pengajuan ini.');
  }
  if (statusSup !== 'PENDING') {
    throw new Error('Tahap persetujuan atasan sudah selesai diputuskan.');
  }
  const hasReducedHours = finalDurationSeconds < existingReqSeconds;
  if (decision === 'APPROVED' && hasReducedHours && note.length < 4) {
    throw new Error('Alasan pengurangan jam wajib diisi (minimal 4 karakter).');
  }
  if (!rowSupEmail && effectiveSupEmail) {
    sheet.getRange(rowNum, OVT_COL.SUPERVISOR_EMAIL).setValue(effectiveSupEmail);
  }
  statusSup = decision;
  sheet.getRange(rowNum, OVT_COL.STATUS_SUPERVISOR, 1, 3).setValues([[decision, note, nowIso]]);

  if (hasAdjustedHours) {
    if (
      existingReqRaw === '' ||
      existingReqRaw === undefined ||
      existingReqRaw === null ||
      requestMatchesStoredDuration
    ) {
      sheet.getRange(rowNum, OVT_COL.REQUESTED_DURATION_HOURS).setNumberFormat('0.00####');
      sheet.getRange(rowNum, OVT_COL.REQUESTED_DURATION_HOURS).setValue(existingReqHours);
    }
    sheet.getRange(rowNum, OVT_COL.DURATION_MINUTES).setValue(finalDurationMinutes);
    sheet.getRange(rowNum, OVT_COL.DURATION_HOURS).setNumberFormat('0.00####');
    sheet.getRange(rowNum, OVT_COL.DURATION_HOURS).setValue(finalDurationHours);
  }

  if (decision === 'APPROVED') {
    const updatedPay = computeOvertimePayServer_(finalDurationHours, cfg || {});
    sheet.getRange(rowNum, OVT_COL.TOTAL_BAYARAN).setNumberFormat('"Rp "#,##0');
    sheet.getRange(rowNum, OVT_COL.TOTAL_BAYARAN).setValue(updatedPay);
  }

  const overall = computeOvertimeOverallStatus_(statusSup);
  sheet.getRange(rowNum, OVT_COL.UPDATED_AT).setValue(nowIso);
  sheet.getRange(rowNum, OVT_COL.OVERALL_STATUS).setValue(overall);

  const hoursSummaryText =
    finalDurationSeconds !== existingReqSeconds
      ? formatOvertimeHmsServer_(finalDurationHours) + ' (diajukan: ' + formatOvertimeHmsServer_(existingReqHours) + ')'
      : formatOvertimeHmsServer_(finalDurationHours);
  const employeeNoteText =
    decision === 'REJECTED'
      ? 'Alasan penolakan: ' + note + '\n'
      : hasReducedHours
        ? 'Alasan pengurangan jam: ' + note + '\n'
        : note
          ? 'Catatan atasan: ' + note + '\n'
          : '';

  if (empEmail && (overall === 'Disetujui' || overall === 'Ditolak Atasan')) {
    try {
      MailApp.sendEmail(
        empEmail,
        '[People Space] Update Overtime ' + overtimeId + ': ' + overall,
        'Halo ' + empName + ',\n\n' +
          'Status pengajuan overtime ' + overtimeId + ' (' +
          hoursSummaryText +
          ') kini: ' + overall + '.\n' +
          (decision === 'APPROVED'
            ? 'Durasi diajukan: ' + formatOvertimeHmsServer_(existingReqHours) + '\n' +
              'Durasi disetujui: ' + formatOvertimeHmsServer_(finalDurationHours) + '\n'
            : '') +
          employeeNoteText
      );
    } catch (mailErr) {
      Logger.log('Overtime employee notify skipped: ' + mailErr);
    }
  }

  return { ok: true, overallStatus: overall };
}

function handleAdjustApprovedOvertime_(ss, cfg, users, authUser, resolvedRole, payload) {
  if (resolvedRole === 'admin_1' || resolvedRole === 'hr') {
    throw new Error('Role Anda tidak memiliki akses untuk mengubah jam overtime.');
  }

  const overtimeId = String(payload.overtimeId || '').trim();
  const note = String(payload.note || '').trim();
  const approvedHours = Number(String(payload.approvedHours || '').replace(',', '.').trim());
  if (!overtimeId) throw new Error('ID overtime wajib diisi.');
  if (note.length < 4) throw new Error('Alasan perubahan wajib diisi (minimal 4 karakter).');
  if (!isFinite(approvedHours) || approvedHours <= 0 || approvedHours > 24) {
    throw new Error('Durasi baru harus lebih dari 0 dan maksimal 24 jam.');
  }

  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_OVERTIMES);
  const rowNum = findClaimRowById_(sheet, overtimeId);
  if (rowNum < 2) throw new Error('Data overtime tidak ditemukan.');
  const row = sheet.getRange(rowNum, 1, 1, OVT_COL.ADJUSTMENT_HISTORY).getValues()[0];
  const employeeEmail = String(row[OVT_COL.EMPLOYEE_EMAIL - 1] || '').toLowerCase().trim();
  const employeeName = String(row[OVT_COL.EMPLOYEE_NAME - 1] || '').trim();
  const rowSupervisorEmail = String(row[OVT_COL.SUPERVISOR_EMAIL - 1] || '').toLowerCase().trim();
  const employee = users.find(function (user) {
    return user.email === employeeEmail;
  });
  const profileSupervisorEmail = String((employee && employee.supervisorEmail) || '')
    .toLowerCase()
    .trim();
  const isAllowedSupervisor =
    resolvedRole === 'admin_2' ||
    (rowSupervisorEmail && rowSupervisorEmail === authUser.email) ||
    (profileSupervisorEmail && profileSupervisorEmail === authUser.email);
  if (!isAllowedSupervisor) {
    throw new Error('Anda bukan approver overtime yang ditunjuk untuk pengajuan ini.');
  }

  const status = String(row[OVT_COL.STATUS_SUPERVISOR - 1] || '').toUpperCase().trim();
  if (status !== 'APPROVED') {
    throw new Error('Jam hanya dapat diubah setelah overtime disetujui.');
  }
  const previousHours = Number(row[OVT_COL.DURATION_HOURS - 1]) || 0;
  if (Math.abs(previousHours - approvedHours) < (1 / 7200)) {
    throw new Error('Durasi baru sama dengan durasi yang saat ini disetujui.');
  }

  const rawHistory = String(row[OVT_COL.ADJUSTMENT_HISTORY - 1] || '').trim();
  let history = [];
  if (rawHistory) {
    try {
      history = JSON.parse(rawHistory);
    } catch (error) {
      throw new Error('Riwayat perubahan overtime tidak dapat dibaca; hubungi administrator.');
    }
    if (!Array.isArray(history)) {
      throw new Error('Riwayat perubahan overtime tidak valid; hubungi administrator.');
    }
  }

  const nowIso = new Date().toISOString();
  const finalHours = Math.round(approvedHours * 1000000) / 1000000;
  const finalMinutes = Math.round(finalHours * 60 * 100) / 100;
  history.push({
    previousDurationHours: previousHours,
    newDurationHours: finalHours,
    note: note,
    actedAt: nowIso,
    actorEmail: authUser.email,
  });

  sheet.getRange(rowNum, OVT_COL.DURATION_MINUTES).setValue(finalMinutes);
  sheet.getRange(rowNum, OVT_COL.DURATION_HOURS).setNumberFormat('0.00####');
  sheet.getRange(rowNum, OVT_COL.DURATION_HOURS).setValue(finalHours);
  sheet.getRange(rowNum, OVT_COL.TOTAL_BAYARAN).setNumberFormat('"Rp "#,##0');
  sheet.getRange(rowNum, OVT_COL.TOTAL_BAYARAN).setValue(
    computeOvertimePayServer_(finalHours, cfg || {})
  );
  sheet.getRange(rowNum, OVT_COL.ADJUSTMENT_HISTORY).setValue(JSON.stringify(history));
  sheet.getRange(rowNum, OVT_COL.UPDATED_AT).setValue(nowIso);

  let notificationSent = true;
  try {
    MailApp.sendEmail(
      employeeEmail,
      '[People Space] Perubahan jam overtime ' + overtimeId,
      'Halo ' + employeeName + ',\n\n' +
        'Jam overtime ' + overtimeId + ' yang sebelumnya sudah disetujui mengalami perubahan.\n' +
        'Durasi sebelumnya: ' + formatOvertimeHmsServer_(previousHours) + '\n' +
        'Durasi terbaru: ' + formatOvertimeHmsServer_(finalHours) + '\n' +
        'Estimasi bayaran terbaru: Rp ' +
        Math.round(computeOvertimePayServer_(finalHours, cfg || {})).toLocaleString('id-ID') + '\n' +
        'Alasan perubahan: ' + note + '\n\n' +
        'Silakan lihat detail dan riwayat perubahan pada menu Overtime. Jika ada pertanyaan, hubungi atasan langsung Anda.'
    );
  } catch (mailErr) {
    notificationSent = false;
    Logger.log('Approved overtime adjustment notify failed: ' + mailErr);
  }

  return { ok: true, notificationSent: notificationSent };
}

function handleGetOvertimeEvidencePreview_(ss, cfg, users, authUser, resolvedRole, payload) {
  if (resolvedRole === 'admin_1') {
    throw new Error('Akun Finance tidak memiliki akses melihat bukti overtime.');
  }

  const overtimeId = String(payload.overtimeId || '').trim();
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_OVERTIMES);
  const rowNum = findClaimRowById_(sheet, overtimeId);
  if (rowNum < 2) throw new Error('Data overtime tidak ditemukan.');

  const row = sheet.getRange(rowNum, 1, 1, 23).getValues()[0];
  const ownerEmail = String(row[OVT_COL.EMPLOYEE_EMAIL - 1] || '').toLowerCase().trim();
  const rowSupEmail = String(row[OVT_COL.SUPERVISOR_EMAIL - 1] || '').toLowerCase().trim();
  const empProfile = users.find(function (u) {
    return u.email === ownerEmail;
  });
  const currentSupEmail = String((empProfile && empProfile.supervisorEmail) || '')
    .toLowerCase()
    .trim();

  const allowed =
    resolvedRole === 'admin_2' ||
    isUserHr_(authUser.email, cfg, resolvedRole) ||
    resolvedRole === 'super_admin' ||
    resolvedRole === 'setup_owner' ||
    ownerEmail === authUser.email ||
    (rowSupEmail && rowSupEmail === authUser.email) ||
    (currentSupEmail && currentSupEmail === authUser.email);

  if (!allowed) {
    throw new Error('Anda tidak memiliki izin melihat bukti overtime karyawan ini.');
  }

  return readDrivePreviewByFileId_(
    String(row[OVT_COL.EVIDENCE_FILE_ID - 1] || '').trim(),
    String(row[OVT_COL.EVIDENCE_URL - 1] || '')
  );
}

function readDrivePreviewByFileId_(fileId, externalUrl) {
  if (!fileId) {
    return { ok: true, externalOnly: true, receiptUrl: externalUrl, evidenceUrl: externalUrl };
  }

  const file = DriveApp.getFileById(fileId);
  if (file.getSize() > 14 * 1024 * 1024) {
    return { ok: true, externalOnly: true, receiptUrl: externalUrl, evidenceUrl: externalUrl };
  }

  const blob = file.getBlob();
  return {
    ok: true,
    externalOnly: false,
    base64: Utilities.base64Encode(blob.getBytes()),
    mimeType: blob.getContentType(),
    fileName: file.getName(),
    receiptUrl: externalUrl,
    evidenceUrl: externalUrl,
  };
}

function handleSaveConfig_(ss, nextCfg, resolvedRole) {
  const existing = readConfigMap_(ss);
  const canEditSuperAdmin =
    resolvedRole === 'super_admin' || resolvedRole === 'setup_owner';
  const currentSuperAdmin = String(
    existing.super_admin_email || APP_DEFAULTS.SUPER_ADMIN_DEFAULT_EMAIL
  )
    .toLowerCase()
    .trim();
  const requestedSuperAdmin = String(nextCfg.superAdminEmail || '')
    .toLowerCase()
    .trim();
  const nextSuperAdminEmail =
    canEditSuperAdmin && requestedSuperAdmin
      ? requestedSuperAdmin
      : currentSuperAdmin;

  const pairs = [
    ['spreadsheet_id', ss.getId()],
    ['drive_folder_id', String(nextCfg.driveFolderId || existing.drive_folder_id || '').trim()],
    [
      'overtime_drive_folder_id',
      String(nextCfg.overtimeDriveFolderId || existing.overtime_drive_folder_id || '').trim(),
    ],
    ['company_name', String(nextCfg.companyName || 'People Space').trim()],
    ['admin_1_name', String(nextCfg.admin1Name || APP_DEFAULTS.ADMIN_1_DEFAULT_NAME).trim()],
    ['admin_1_email', String(nextCfg.admin1Email || '').toLowerCase().trim()],
    ['admin_2_name', String(nextCfg.admin2Name || APP_DEFAULTS.ADMIN_2_DEFAULT_NAME).trim()],
    ['admin_2_email', String(nextCfg.admin2Email || '').toLowerCase().trim()],
    [
      'hr_overtime_name',
      String(nextCfg.hrOvertimeName || APP_DEFAULTS.HR_OVERTIME_DEFAULT_NAME).trim(),
    ],
    [
      'hr_overtime_email',
      String(nextCfg.hrOvertimeEmail || '').toLowerCase().trim(),
    ],
    ['apps_script_url', String(nextCfg.appsScriptUrl || '').trim()],
    [
      'owner_email',
      String(nextCfg.ownerEmail || existing.owner_email || Session.getEffectiveUser().getEmail() || '')
        .toLowerCase()
        .trim(),
    ],
    ['super_admin_email', nextSuperAdminEmail],
    [
      'overtime_ump_jakarta',
      String(
        Number(nextCfg.overtimeUmpJakarta) ||
          Number(existing.overtime_ump_jakarta) ||
          APP_DEFAULTS.OVERTIME_UMP_JAKARTA
      ),
    ],
    [
      'overtime_pay_percent',
      String(
        nextCfg.overtimePayPercent !== undefined && nextCfg.overtimePayPercent !== '' && !isNaN(Number(nextCfg.overtimePayPercent))
          ? Math.max(0, Number(nextCfg.overtimePayPercent))
          : existing.overtime_pay_percent !== undefined && existing.overtime_pay_percent !== ''
          ? Number(existing.overtime_pay_percent)
          : APP_DEFAULTS.OVERTIME_PAY_PERCENT
      ),
    ],
    [
      'maintenance_mode',
      nextCfg.maintenanceMode !== undefined
        ? String(Boolean(nextCfg.maintenanceMode))
        : String(existing.maintenance_mode || 'false').toLowerCase() === 'true'
        ? 'true'
        : 'false',
    ],
    [
      'maintenance_message',
      nextCfg.maintenanceMessage !== undefined &&
      String(nextCfg.maintenanceMessage).trim() !== ''
        ? String(nextCfg.maintenanceMessage).trim()
        : existing.maintenance_message || APP_DEFAULTS.DEFAULT_MAINTENANCE_MESSAGE,
    ],
  ];

  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_CONFIG);
  sheet.clearContents();
  const rows = [CONFIG_HEADERS].concat(pairs);
  sheet.getRange(1, 1, rows.length, 2).setValues(rows);
  return { ok: true };
}

function handleSaveUsers_(ss, nextUsers) {
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_USERS);
  const existingUsers = readUsers_(ss);
  const existingByEmail = {};
  existingUsers.forEach(function (u) {
    existingByEmail[u.email] = u;
  });
  sheet.clearContents();

  const rows = [USER_HEADERS];
  (nextUsers || []).forEach(function (u) {
    const email = String(u.email || '').toLowerCase().trim();
    if (!email) return;
    const existing = existingByEmail[email] || {};
    rows.push([
      String(u.fullName || email).trim(),
      String(u.organization || '').trim(),
      String(u.jobPosition || '').trim(),
      String(u.jobLevel || '').trim(),
      email,
      String(u.branchName || '').trim(),
      String(u.role || 'karyawan').trim(),
      u.active === false ? 'FALSE' : 'TRUE',
      String(u.supervisorEmail || '').toLowerCase().trim(),
      String(u.bankName !== undefined ? u.bankName : existing.bankName || '').trim(),
      String(
        u.bankAccountNumber !== undefined
          ? u.bankAccountNumber
          : existing.bankAccountNumber || ''
      ).trim(),
    ]);
  });

  if (rows.length > 1) sheet.getRange(2, 11, rows.length - 1, 1).setNumberFormat('@');
  sheet.getRange(1, 1, rows.length, USER_HEADERS.length).setValues(rows);
  sheet.setFrozenRows(1);
  return { ok: true };
}

function handleSaveEmployeeBankProfile_(ss, users, authUser, payload) {
  const profile = users.find(function (u) {
    return u.email === authUser.email && u.active && u.role === 'karyawan';
  });
  if (!profile || !profile.rowIndex) {
    throw new Error('Profil karyawan aktif tidak ditemukan.');
  }
  const bankName = String(payload.bankName || '').trim();
  const bankAccountNumber = String(payload.bankAccountNumber || '').trim();
  if (Boolean(bankName) !== Boolean(bankAccountNumber)) {
    throw new Error('Nama bank dan nomor rekening harus diisi bersama-sama.');
  }

  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_USERS);
  sheet.getRange(profile.rowIndex, 10).setValue(bankName);
  sheet.getRange(profile.rowIndex, 11).setNumberFormat('@');
  sheet.getRange(profile.rowIndex, 11).setValue(bankAccountNumber);
  backfillOvertimeBankDetails_(ss, authUser.email, bankName, bankAccountNumber);
  return { ok: true };
}

function backfillOvertimeBankDetails_(ss, employeeEmail, bankName, bankAccountNumber) {
  if (!bankName || !bankAccountNumber) return;
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_OVERTIMES);
  const lastRow = sheet ? sheet.getLastRow() : 0;
  if (lastRow < 2) return;

  const rowCount = lastRow - 1;
  const rows = sheet.getRange(2, 1, rowCount, OVT_COL.BANK_ACCOUNT_NUMBER).getValues();
  const bankDetails = [];
  let hasChanges = false;
  rows.forEach(function (row) {
    const rowEmail = String(row[OVT_COL.EMPLOYEE_EMAIL - 1] || '').toLowerCase().trim();
    let existingBankName = row[OVT_COL.BANK_NAME - 1];
    let existingAccountNumber = row[OVT_COL.BANK_ACCOUNT_NUMBER - 1];
    if (rowEmail === employeeEmail) {
      if (!String(existingBankName || '').trim()) {
        existingBankName = bankName;
        hasChanges = true;
      }
      if (!String(existingAccountNumber || '').trim()) {
        existingAccountNumber = bankAccountNumber;
        hasChanges = true;
      }
    }
    bankDetails.push([existingBankName, existingAccountNumber]);
  });

  if (hasChanges) {
    sheet.getRange(2, OVT_COL.BANK_ACCOUNT_NUMBER, rowCount, 1).setNumberFormat('@');
    sheet.getRange(2, OVT_COL.BANK_NAME, rowCount, 2).setValues(bankDetails);
  }
}

function decodeJwtPayloadUnsafe_(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length < 2) return null;
    const bytes = Utilities.base64DecodeWebSafe(parts[1]);
    return JSON.parse(Utilities.newBlob(bytes).getDataAsString('UTF-8'));
  } catch (e) {
    return null;
  }
}

function verifyFirebaseIdToken_(idToken) {
  const token = String(idToken || '').trim();
  if (!token) {
    throw new Error('Token autentikasi Google tidak ditemukan.');
  }
  const apiKey = String(APP_DEFAULTS.FIREBASE_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('FIREBASE_API_KEY belum dikonfigurasi pada Kode.gs atau Script Properties.');
  }

  const url =
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' +
    encodeURIComponent(apiKey);

  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ idToken: token }),
    muteHttpExceptions: true,
  });

  const code = res.getResponseCode();
  const data = JSON.parse(res.getContentText() || '{}');
  if (code !== 200 || !data.users || !data.users.length || !data.users[0].email) {
    const rawErr = data && data.error && data.error.message ? String(data.error.message) : '';
    if (rawErr.indexOf('INVALID_ID_TOKEN') !== -1) {
      const claims = decodeJwtPayloadUnsafe_(token);
      if (claims && claims.exp && Number(claims.exp) * 1000 < Date.now()) {
        throw new Error('Sesi login Google telah berakhir (TOKEN_EXPIRED). Silakan klik Keluar lalu login ulang.');
      }
      if (claims && claims.aud) {
        throw new Error(
          'Token login dari project Firebase "' +
            claims.aud +
            '" tidak cocok dengan FIREBASE_API_KEY di Kode.gs atau Script Properties (INVALID_ID_TOKEN). Pastikan Salin Kode.gs dari web yang sama, cek Project Settings -> Script Properties, lalu Deploy New version.'
        );
      }
    }
    const errMsg = rawErr ? ' (' + rawErr + ')' : '';
    throw new Error('Sesi login Google tidak valid atau telah berakhir' + errMsg + '. Silakan login ulang.');
  }

  const u = data.users[0];
  return {
    email: String(u.email).toLowerCase().trim(),
    name: String(u.displayName || u.email).trim(),
  };
}

function resolveRole_(email, ss, cfg, users) {
  const emailLower = String(email || '').toLowerCase().trim();
  const superAdminEmail = String(
    cfg.super_admin_email || APP_DEFAULTS.SUPER_ADMIN_DEFAULT_EMAIL || ''
  )
    .toLowerCase()
    .trim();
  const admin1Email = String(cfg.admin_1_email || '').toLowerCase().trim();
  const admin2Email = String(cfg.admin_2_email || '').toLowerCase().trim();
  const hrOvertimeEmail = String(cfg.hr_overtime_email || '').toLowerCase().trim();
  const ownerEmail = String(
    cfg.owner_email || Session.getEffectiveUser().getEmail() || ''
  ).toLowerCase().trim();

  if (emailLower && superAdminEmail && emailLower === superAdminEmail) {
    return 'super_admin';
  }

  const matched = users.find(function (u) {
    return u.email === emailLower && u.active;
  });

  if ((admin1Email && emailLower === admin1Email) || (matched && matched.role === 'admin_1')) {
    return 'admin_1';
  }
  if ((admin2Email && emailLower === admin2Email) || (matched && matched.role === 'admin_2')) {
    return 'admin_2';
  }
  if (
    (hrOvertimeEmail && emailLower === hrOvertimeEmail) ||
    (matched && (matched.role === 'hr' || matched.role === 'hr_overtime'))
  ) {
    return 'hr';
  }
  if (matched) {
    return 'karyawan';
  }
  if (emailLower && ownerEmail && emailLower === ownerEmail) {
    return 'setup_owner';
  }
  return 'unregistered';
}

function ensureSchema_(ss) {
  ensureSheetWithHeaders_(ss, APP_DEFAULTS.SHEET_REIMBURSEMENTS, REIMBURSEMENT_HEADERS);
  ensureSheetWithHeaders_(ss, APP_DEFAULTS.SHEET_OVERTIMES, OVERTIME_HEADERS);
  ensureSheetWithHeaders_(ss, APP_DEFAULTS.SHEET_USERS, USER_HEADERS);
  ensureSheetWithHeaders_(ss, APP_DEFAULTS.SHEET_CONFIG, CONFIG_HEADERS);
}

function ensureSheetWithHeaders_(ss, title, headers) {
  let sheet = ss.getSheetByName(title);
  if (!sheet) {
    sheet = ss.insertSheet(title);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  } else if (
    (title === APP_DEFAULTS.SHEET_REIMBURSEMENTS ||
      title === APP_DEFAULTS.SHEET_OVERTIMES ||
      title === APP_DEFAULTS.SHEET_USERS) &&
    sheet.getLastColumn() < headers.length
  ) {
    const startCol = sheet.getLastColumn() + 1;
    const missing = headers.slice(startCol - 1);
    if (missing.length > 0) {
      sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
    }
  }
  return sheet;
}

function seedInitialUsers_(ss) {
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_USERS);
  if (!sheet || sheet.getLastRow() > 1) return;

  const admin1Email = APP_DEFAULTS.ADMIN_1_DEFAULT_EMAIL.toLowerCase().trim();
  const admin2Email = APP_DEFAULTS.ADMIN_2_DEFAULT_EMAIL.toLowerCase().trim();
  const hrEmail = APP_DEFAULTS.HR_OVERTIME_DEFAULT_EMAIL.toLowerCase().trim();

  const initialRows = [
    ['Tim Finance', 'Management', 'Finance', 'Lead', admin1Email, 'Head Office', 'admin_1', true, '', '', ''],
    ['Mba Mia (Admin 2 & Atasan)', 'Management', 'Supervisor / Admin 2', 'Lead', admin2Email, 'Head Office', 'admin_2', true, '', '', ''],
    ['HR (People Space)', 'People & HR', 'HR', 'Lead', hrEmail, 'Head Office', 'hr', true, '', '', ''],
    ['Alif Naufal (Tester)', 'Product / Tech', 'Intern', 'Intern', 'alifnaufal12022004@gmail.com', 'Head Office', 'karyawan', true, admin2Email, '', ''],
  ];

  sheet.getRange(2, 1, initialRows.length, USER_HEADERS.length).setValues(initialRows);
  sheet.setFrozenRows(1);
}

function readConfigMap_(ss) {
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_CONFIG);
  const map = {};
  if (sheet && sheet.getLastRow() >= 2) {
    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    rows.forEach(function (r) {
      const k = String(r[0] || '').trim();
      if (!k) return;
      const kLower = k.toLowerCase();
      if (kLower === 'maintenance_mode' || kLower === 'maintenance_message') {
        map[kLower] = String(r[1] || '').trim();
      } else {
        map[k] = String(r[1] || '').trim();
      }
    });
  }
  if (!map.admin_1_email) map.admin_1_email = APP_DEFAULTS.ADMIN_1_DEFAULT_EMAIL;
  if (!map.admin_2_email) map.admin_2_email = APP_DEFAULTS.ADMIN_2_DEFAULT_EMAIL;
  if (!map.hr_overtime_email) map.hr_overtime_email = APP_DEFAULTS.HR_OVERTIME_DEFAULT_EMAIL;
  if (!map.hr_overtime_name) map.hr_overtime_name = APP_DEFAULTS.HR_OVERTIME_DEFAULT_NAME;
  if (!map.super_admin_email) map.super_admin_email = APP_DEFAULTS.SUPER_ADMIN_DEFAULT_EMAIL;
  if (!map.overtime_ump_jakarta) map.overtime_ump_jakarta = String(APP_DEFAULTS.OVERTIME_UMP_JAKARTA);
  if (map.overtime_pay_percent === undefined || map.overtime_pay_percent === '') {
    map.overtime_pay_percent = String(APP_DEFAULTS.OVERTIME_PAY_PERCENT);
  }
  if (!map.maintenance_mode) map.maintenance_mode = 'false';
  if (!map.maintenance_message) map.maintenance_message = APP_DEFAULTS.DEFAULT_MAINTENANCE_MESSAGE;
  return map;
}

function getMaintenanceStateFromConfig_(cfg) {
  const rawMode = String((cfg && cfg.maintenance_mode) || 'false')
    .trim()
    .toLowerCase();
  const rawMessage = String((cfg && cfg.maintenance_message) || '').trim();
  return {
    maintenanceMode:
      rawMode === 'true' || rawMode === '1' || rawMode === 'ya' || rawMode === 'yes',
    maintenanceMessage: rawMessage || APP_DEFAULTS.DEFAULT_MAINTENANCE_MESSAGE,
  };
}

function getMaintenanceState_(spreadsheet) {
  return getMaintenanceStateFromConfig_(readConfigMap_(spreadsheet));
}

function upsertConfigKey_(ss, key, value) {
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_CONFIG);
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim() === key) {
        sheet.getRange(i + 2, 2).setValue(value);
        return;
      }
    }
  }
  sheet.appendRow([key, value]);
}

/**
 * Membaca daftar karyawan dari tab "Users" secara fleksibel berdasarkan header HR:
 * Full Name | Organization | Job Position | Job Level | Email | Branch Name | [Role] | [Active] | [Supervisor Email]
 */
function readUsers_(ss) {
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_USERS);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const lastCol = Math.max(sheet.getLastColumn(), 6);
  const allData = sheet.getRange(1, 1, sheet.getLastRow(), lastCol).getValues();
  const headerRow = allData[0].map(function (h) {
    return String(h || '').toLowerCase().trim();
  });

  function findColIndex(candidates, fallbackIdx) {
    for (var i = 0; i < candidates.length; i++) {
      var found = headerRow.indexOf(candidates[i]);
      if (found !== -1) return found;
    }
    return fallbackIdx;
  }

  const idxFullName = findColIndex(['full name', 'fullname', 'name', 'nama', 'nama lengkap'], 0);
  const idxOrg = findColIndex(['organization', 'organisasi', 'department', 'divisi'], 1);
  const idxJobPos = findColIndex(['job position', 'position', 'jabatan', 'posisi'], 2);
  const idxJobLevel = findColIndex(['job level', 'level'], 3);
  const idxEmail = findColIndex(['email', 'e-mail', 'email address'], 4);
  const idxBranch = findColIndex(['branch name', 'branch', 'cabang'], 5);
  const idxRole = findColIndex(['role'], 6);
  const idxActive = findColIndex(['active', 'status'], 7);
  const idxSupervisor = findColIndex(
    ['supervisor email', 'supervisor', 'atasan', 'email atasan', 'manager email'],
    8
  );
  const idxBankName = findColIndex(['bank name', 'bank_name'], 9);
  const idxBankAccountNumber = findColIndex(
    ['bank account number', 'bank_account_number'],
    10
  );

  const list = [];
  for (var rIdx = 1; rIdx < allData.length; rIdx++) {
    var r = allData[rIdx];
    var email = String(r[idxEmail] || '').toLowerCase().trim();
    if (!email || email.indexOf('@') === -1) continue;

    var roleRaw = idxRole < r.length ? String(r[idxRole] || 'karyawan').toLowerCase().trim() : 'karyawan';
    var role =
      roleRaw === 'admin_1'
        ? 'admin_1'
        : roleRaw === 'admin_2'
        ? 'admin_2'
        : roleRaw === 'hr' || roleRaw === 'hr_overtime'
        ? 'hr'
        : 'karyawan';

    var activeCell = idxActive < r.length ? r[idxActive] : 'TRUE';
    var activeRaw = String(activeCell === undefined || activeCell === '' ? 'TRUE' : activeCell).toUpperCase().trim();
    var isActive = activeRaw !== 'FALSE' && activeRaw !== '0' && activeRaw !== 'NONAKTIF';
    var supervisorEmail =
      idxSupervisor < r.length ? String(r[idxSupervisor] || '').toLowerCase().trim() : '';

    list.push({
      rowIndex: rIdx + 1,
      fullName: String(r[idxFullName] || email).trim(),
      organization: String(r[idxOrg] || '').trim(),
      jobPosition: String(r[idxJobPos] || '').trim(),
      jobLevel: String(r[idxJobLevel] || '').trim(),
      email: email,
      branchName: String(r[idxBranch] || '').trim(),
      role: role,
      active: isActive,
      supervisorEmail: supervisorEmail,
      bankName: String(r[idxBankName] || '').trim(),
      bankAccountNumber: String(r[idxBankAccountNumber] || '').trim(),
    });
  }
  return list;
}

function readClaims_(ss) {
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_REIMBURSEMENTS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const colCount = Math.max(sheet.getLastColumn(), 23);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, colCount).getValues();
  const list = [];
  rows.forEach(function (r, idx) {
    const id = String(r[0] || '').trim();
    if (!id) return;
    const s1 = String(r[COL.STATUS_ADMIN_1 - 1] || 'PENDING').toUpperCase().trim();
    const s2 = String(r[COL.STATUS_ADMIN_2 - 1] || 'PENDING').toUpperCase().trim();
    list.push({
      rowIndex: idx + 2,
      id: id,
      createdAt: formatCellDate_(r[COL.CREATED_AT - 1]),
      updatedAt: formatCellDate_(r[COL.UPDATED_AT - 1]),
      employeeEmail: String(r[COL.EMPLOYEE_EMAIL - 1] || '').toLowerCase().trim(),
      employeeName: String(r[COL.EMPLOYEE_NAME - 1] || '').trim(),
      expenseDate: formatExpenseDate_(r[COL.EXPENSE_DATE - 1]),
      category: String(r[COL.CATEGORY - 1] || 'Operation Bisnis'),
      amount: Number(r[COL.AMOUNT - 1]) || 0,
      reason: String(r[COL.REASON - 1] || ''),
      receiptFileId: String(r[COL.RECEIPT_FILE_ID - 1] || ''),
      receiptUrl: String(r[COL.RECEIPT_URL - 1] || ''),
      receiptName: String(r[COL.RECEIPT_NAME - 1] || 'Bukti'),
      receiptMime: String(r[COL.RECEIPT_MIME - 1] || ''),
      statusAdmin1: s1 === 'APPROVED' || s1 === 'REJECTED' ? s1 : 'PENDING',
      admin1Note: String(r[COL.ADMIN_1_NOTE - 1] || ''),
      admin1ActedAt: formatCellDate_(r[COL.ADMIN_1_ACTED_AT - 1]),
      statusAdmin2: s2 === 'APPROVED' || s2 === 'REJECTED' ? s2 : 'PENDING',
      admin2Note: String(r[COL.ADMIN_2_NOTE - 1] || ''),
      admin2ActedAt: formatCellDate_(r[COL.ADMIN_2_ACTED_AT - 1]),
      overallStatus: computeOverallStatus_(s1, s2),
      revisionCount: Number(r[COL.REVISION_COUNT - 1]) || 0,
      bankName: String(r[COL.BANK_NAME - 1] || '').trim(),
      bankAccountNumber: String(r[COL.BANK_ACCOUNT_NUMBER - 1] || '').trim(),
    });
  });
  return list.reverse();
}

function readOvertimes_(ss, cfg) {
  const sheet = ss.getSheetByName(APP_DEFAULTS.SHEET_OVERTIMES);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const colCount = Math.max(sheet.getLastColumn(), OVT_COL.BANK_ACCOUNT_NUMBER);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, colCount).getValues();
  const list = [];
  rows.forEach(function (r, idx) {
    const id = String(r[0] || '').trim();
    if (!id) return;
    const sSup = String(r[OVT_COL.STATUS_SUPERVISOR - 1] || 'PENDING').toUpperCase().trim();
    const normSup = sSup === 'APPROVED' || sSup === 'REJECTED' ? sSup : 'PENDING';
    const durationMinutes = Number(r[OVT_COL.DURATION_MINUTES - 1]) || 0;
    const durationHours =
      Number(r[OVT_COL.DURATION_HOURS - 1]) || Number((durationMinutes / 60).toFixed(2));
    const rawReqHours = r[OVT_COL.REQUESTED_DURATION_HOURS - 1];
    const requestedDurationHours =
      rawReqHours !== '' && rawReqHours !== undefined && rawReqHours !== null && !isNaN(Number(rawReqHours))
        ? Number(rawReqHours)
        : durationHours;
    const empEmailRow = String(r[OVT_COL.EMPLOYEE_EMAIL - 1] || '').toLowerCase().trim();
    const rawSupEmailRow = String(r[OVT_COL.SUPERVISOR_EMAIL - 1] || '').toLowerCase().trim();
    const overallStatus = computeOvertimeOverallStatus_(normSup);
    const rawPayCell = r[OVT_COL.TOTAL_BAYARAN - 1];
    const totalBayaran =
      overallStatus === 'Disetujui' &&
      rawPayCell !== '' &&
      rawPayCell !== undefined &&
      rawPayCell !== null &&
      !isNaN(Number(rawPayCell))
        ? Number(rawPayCell)
        : computeOvertimePayServer_(durationHours, cfg || {});

    list.push({
      rowIndex: idx + 2,
      id: id,
      createdAt: formatCellDate_(r[OVT_COL.CREATED_AT - 1]),
      updatedAt: formatCellDate_(r[OVT_COL.UPDATED_AT - 1]),
      employeeEmail: empEmailRow,
      employeeName: String(r[OVT_COL.EMPLOYEE_NAME - 1] || '').trim(),
      supervisorEmail: rawSupEmailRow,
      overtimeDate: formatExpenseDate_(r[OVT_COL.OVERTIME_DATE - 1]),
      startTime: formatTimeCell_(r[OVT_COL.START_TIME - 1]),
      endTime: formatTimeCell_(r[OVT_COL.END_TIME - 1]),
      durationMinutes: durationMinutes,
      durationHours: durationHours,
      requestedDurationHours: requestedDurationHours,
      adjustmentHistory: parseOvertimeAdjustmentHistory_(
        r[OVT_COL.ADJUSTMENT_HISTORY - 1]
      ),
      reason: String(r[OVT_COL.REASON - 1] || ''),
      evidenceFileId: String(r[OVT_COL.EVIDENCE_FILE_ID - 1] || ''),
      evidenceUrl: String(r[OVT_COL.EVIDENCE_URL - 1] || ''),
      evidenceName: String(
        r[OVT_COL.EVIDENCE_NAME - 1] ||
          (r[OVT_COL.EVIDENCE_FILE_ID - 1] || r[OVT_COL.EVIDENCE_URL - 1]
            ? 'Bukti'
            : '')
      ),
      evidenceMime: String(r[OVT_COL.EVIDENCE_MIME - 1] || ''),
      statusSupervisor: normSup,
      supervisorNote: String(r[OVT_COL.SUPERVISOR_NOTE - 1] || ''),
      supervisorActedAt: formatCellDate_(r[OVT_COL.SUPERVISOR_ACTED_AT - 1]),
      overallStatus: overallStatus,
      totalBayaran: totalBayaran,
      bankName: String(r[OVT_COL.BANK_NAME - 1] || '').trim(),
      bankAccountNumber: String(r[OVT_COL.BANK_ACCOUNT_NUMBER - 1] || '').trim(),
    });
  });
  return list.reverse();
}

function parseOvertimeAdjustmentHistory_(rawValue) {
  const raw = String(rawValue || '').trim();
  if (!raw) return [];
  let history;
  try {
    history = JSON.parse(raw);
  } catch (error) {
    throw new Error('Riwayat perubahan overtime tidak dapat dibaca; hubungi administrator.');
  }
  if (!Array.isArray(history)) {
    throw new Error('Riwayat perubahan overtime tidak valid; hubungi administrator.');
  }
  return history;
}

function findClaimRowById_(sheet, claimId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === claimId) {
      return i + 2;
    }
  }
  return -1;
}

function uploadBase64ToDrive_(folderId, base64Data, fileName, mimeType) {
  const cleanB64 = String(base64Data).indexOf(',') !== -1
    ? String(base64Data).split(',')[1]
    : String(base64Data);
  const bytes = Utilities.base64Decode(cleanB64);
  const blob = Utilities.newBlob(bytes, mimeType, Date.now() + '_' + fileName);

  let file;
  if (folderId) {
    try {
      file = DriveApp.getFolderById(folderId).createFile(blob);
    } catch (folderErr) {
      file = DriveApp.createFile(blob);
    }
  } else {
    file = DriveApp.createFile(blob);
  }

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (permErr) {
    // Tetap aman karena getReceiptPreview juga menyediakan fallback baca lewat server
  }

  return {
    fileId: file.getId(),
    webViewLink: file.getUrl(),
    fileName: file.getName(),
    mimeType: mimeType,
  };
}

function computeOverallStatus_(s1, s2) {
  if (s1 === 'REJECTED' || s2 === 'REJECTED') return 'Ditolak';
  if (s1 === 'APPROVED') return 'Disetujui';
  if (s2 === 'APPROVED') return 'Menunggu Tim Finance';
  return 'Menunggu Admin HRGA';
}

function computeOvertimeOverallStatus_(sSup) {
  if (sSup === 'REJECTED') return 'Ditolak Atasan';
  if (sSup === 'APPROVED') return 'Disetujui';
  return 'Menunggu Atasan';
}

function generateClaimId_() {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = ('0' + (now.getMonth() + 1)).slice(-2);
  const d = ('0' + now.getDate()).slice(-2);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return 'RMB-' + y + m + d + '-' + rand;
}

function generateOvertimeId_() {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = ('0' + (now.getMonth() + 1)).slice(-2);
  const d = ('0' + now.getDate()).slice(-2);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return 'OVT-' + y + m + d + '-' + rand;
}

function formatCellDate_(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function formatExpenseDate_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(val);
}

function formatTimeCell_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'HH:mm');
  }
  return String(val).trim();
}

function formatIdr_(val) {
  return 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
}

function notifyAdminSafe_(recipient, emailData) {
  if (!recipient || String(recipient).indexOf('@') === -1) return;
  try {
    MailApp.sendEmail(recipient, emailData.subject, emailData.body);
  } catch (err) {
    Logger.log('MailApp notification skipped: ' + err);
  }
}

function sendDailyPendingDigest() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = readConfigMap_(ss);
  const claims = readClaims_(ss);
  const p1 = [];
  const p2 = [];

  claims.forEach(function (c) {
    if (c.overallStatus === 'Disetujui' || c.overallStatus === 'Ditolak') return;
    const item = c.id + ' — ' + c.employeeName + ' (' + formatIdr_(c.amount) + ')';
    if (c.statusAdmin1 === 'PENDING' && c.statusAdmin2 === 'APPROVED') p1.push(item);
    if (c.statusAdmin2 === 'PENDING' && c.statusAdmin1 === 'PENDING') p2.push(item);
  });

  if (p1.length && cfg.admin_1_email) {
    MailApp.sendEmail(
      cfg.admin_1_email,
      '[People Space] ' + p1.length + ' Klaim Menunggu Persetujuan Anda',
      'Halo ' + (cfg.admin_1_name || 'Tim Finance') + ',\n\n- ' + p1.join('\n- ')
    );
  }
  if (p2.length && cfg.admin_2_email) {
    MailApp.sendEmail(
      cfg.admin_2_email,
      '[People Space] ' + p2.length + ' Klaim Menunggu Pemeriksaan Kelayakan Anda',
      'Halo ' + (cfg.admin_2_name || 'Mba Mia') + ',\n\n- ' + p2.join('\n- ')
    );
  }
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
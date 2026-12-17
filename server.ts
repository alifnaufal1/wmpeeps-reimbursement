<<<<<<< HEAD
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiApp } from './api/index.ts';
=======
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { google, type drive_v3 } from 'googleapis';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config();
>>>>>>> 6e67061 (feat: migrate to supabase)

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

<<<<<<< HEAD
async function startServer() {
    const app = createApiApp();
=======
const ALLOWED_UPLOAD_MIMES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
]);

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES },
    fileFilter: (_req, file, cb) => {
        const mime = String(file.mimetype || '').toLowerCase();
        if (!ALLOWED_UPLOAD_MIMES.has(mime)) {
            cb(
                new Error(
                    'Format file tidak didukung. Gunakan JPG, PNG, WEBP, GIF, atau PDF.'
                )
            );
            return;
        }
        cb(null, true);
    },
});

interface AuthenticatedContext {
    email: string;
    token: string;
    supabase: SupabaseClient;
}

function cleanEnv(raw: unknown): string {
    return String(raw || '')
        .trim()
        .replace(/^['"]|['"]$/g, '');
}

function getSupabaseServerConfig(): { url: string; key: string } {
    const url = cleanEnv(
        process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
    )
        .replace(/\/(rest|auth|storage|functions)\/v1.*$/i, '')
        .replace(/\/+$/, '');
    const key = cleanEnv(
        process.env.SUPABASE_ANON_KEY ||
        process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
        process.env.VITE_SUPABASE_ANON_KEY ||
        ''
    );

    if (!url || !key) {
        throw new Error(
            'Konfigurasi SUPABASE_URL dan SUPABASE_ANON_KEY belum diisi di environment server.'
        );
    }
    return { url, key };
}

function createScopedSupabaseClient(accessToken: string): SupabaseClient {
    const { url, key } = getSupabaseServerConfig();
    return createClient(url, key, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
        },
        global: {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        },
    });
}

async function authenticateRequest(req: Request): Promise<AuthenticatedContext> {
    const authHeader = String(req.headers.authorization || '');
    if (!authHeader.startsWith('Bearer ')) {
        throw new Error('UNAUTHORIZED: Token otorisasi tidak ditemukan.');
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
        throw new Error('UNAUTHORIZED: Token otorisasi kosong.');
    }

    const supabase = createScopedSupabaseClient(token);
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user?.email) {
        throw new Error('UNAUTHORIZED: Sesi Supabase tidak valid atau telah berakhir.');
    }

    const email = data.user.email.toLowerCase().trim();

    // Verify user is registered/active or configured as super admin via RLS-aware RPC/query
    const { data: roleData, error: roleError } = await supabase.rpc(
        'current_user_role'
    );
    if (roleError) {
        throw new Error(
            `FORBIDDEN: Gagal memverifikasi hak akses di Supabase (${roleError.message}).`
        );
    }
    if (!roleData || roleData === 'unregistered') {
        throw new Error(
            `FORBIDDEN: Akun ${email} belum terdaftar atau nonaktif di database karyawan.`
        );
    }

    return { email, token, supabase };
}

function isDriveConfigured(): boolean {
    return Boolean(
        cleanEnv(process.env.GOOGLE_DRIVE_CLIENT_ID) &&
        cleanEnv(process.env.GOOGLE_DRIVE_CLIENT_SECRET) &&
        cleanEnv(process.env.GOOGLE_DRIVE_REFRESH_TOKEN)
    );
}

function createGoogleOAuthClient() {
    const clientId = cleanEnv(process.env.GOOGLE_DRIVE_CLIENT_ID);
    const clientSecret = cleanEnv(process.env.GOOGLE_DRIVE_CLIENT_SECRET);
    const refreshToken = cleanEnv(process.env.GOOGLE_DRIVE_REFRESH_TOKEN);

    if (!clientId || !clientSecret || !refreshToken) {
        throw new Error(
            'Kredensial Google Drive API (GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN) belum dikonfigurasi di server.'
        );
    }

    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
    oauth2Client.setCredentials({ refresh_token: refreshToken });
    return oauth2Client;
}

function createDriveClient(): drive_v3.Drive {
    return google.drive({ version: 'v3', auth: createGoogleOAuthClient() });
}

function isSafeDriveId(raw: unknown): raw is string {
    return (
        typeof raw === 'string' && /^[a-zA-Z0-9_-]{10,200}$/.test(raw.trim())
    );
}

async function resolveTargetDriveFolderId(
    drive: drive_v3.Drive,
    supabase: SupabaseClient,
    kind: 'reimbursement' | 'overtime',
    requestedFolderId?: string
): Promise<string> {
    if (isSafeDriveId(requestedFolderId)) {
        return requestedFolderId.trim();
    }

    const envFolderId =
        kind === 'overtime'
            ? cleanEnv(process.env.GOOGLE_DRIVE_OVERTIME_FOLDER_ID) ||
            cleanEnv(process.env.GOOGLE_DRIVE_REIMBURSEMENT_FOLDER_ID)
            : cleanEnv(process.env.GOOGLE_DRIVE_REIMBURSEMENT_FOLDER_ID);
    if (isSafeDriveId(envFolderId)) {
        return envFolderId.trim();
    }

    const configKey =
        kind === 'overtime' ? 'overtime_drive_folder_id' : 'drive_folder_id';
    const { data: cfgRows } = await supabase
        .from('config')
        .select('key, value')
        .in('key', [configKey, 'drive_folder_id']);

    const map = new Map<string, string>();
    (cfgRows || []).forEach((row: { key: string; value: string }) => {
        map.set(row.key, String(row.value || '').trim());
    });

    const fromDb = map.get(configKey) || map.get('drive_folder_id') || '';
    if (isSafeDriveId(fromDb)) {
        return fromDb;
    }

    const folderName =
        kind === 'overtime'
            ? 'People Space - Bukti Overtime'
            : 'People Space - Bukti Reimbursement';

    const existing = await drive.files.list({
        q: `mimeType = 'application/vnd.google-apps.folder' and trashed = false and name = '${folderName.replace(/'/g, "\\'")}'`,
        fields: 'files(id, name)',
        pageSize: 1,
    });

    if (existing.data.files && existing.data.files.length > 0 && existing.data.files[0].id) {
        return existing.data.files[0].id;
    }

    const created = await drive.files.create({
        requestBody: {
            name: folderName,
            mimeType: 'application/vnd.google-apps.folder',
        },
        fields: 'id',
    });

    if (!created.data.id) {
        throw new Error('Gagal membuat folder tujuan di Google Drive.');
    }
    return created.data.id;
}

function sendAuthAwareError(res: Response, err: unknown, fallback: string) {
    const message = err instanceof Error ? err.message : fallback;
    if (message.startsWith('UNAUTHORIZED:')) {
        res.status(401).json({ ok: false, error: message.replace('UNAUTHORIZED:', '').trim() });
        return;
    }
    if (message.startsWith('FORBIDDEN:')) {
        res.status(403).json({ ok: false, error: message.replace('FORBIDDEN:', '').trim() });
        return;
    }
    const lower = message.toLowerCase();
    if (lower.includes('unauthorized_client')) {
        res.status(500).json({
            ok: false,
            error:
                'unauthorized_client: GOOGLE_DRIVE_REFRESH_TOKEN tidak cocok dengan GOOGLE_DRIVE_CLIENT_ID & GOOGLE_DRIVE_CLIENT_SECRET. Pastikan saat membuat token di OAuth Playground Anda mengaktifkan "Use your own OAuth credentials" dengan Client ID & Secret yang sama.',
        });
        return;
    }
    if (lower.includes('invalid_grant')) {
        res.status(500).json({
            ok: false,
            error:
                'invalid_grant: GOOGLE_DRIVE_REFRESH_TOKEN sudah kedaluwarsa atau dicabut. Buat ulang Refresh Token di OAuth Playground (pastikan OAuth Consent Screen berstatus Published atau email reimbursement.wmpeeps@gmail.com ada di Test Users).',
        });
        return;
    }
    res.status(500).json({ ok: false, error: message || fallback });
}

function encodeRfc2047(text: string): string {
    const clean = text.replace(/[\r\n]+/g, ' ').trim();
    return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

async function startServer() {
    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json({ limit: '1mb' }));

    // Health check endpoint for Drive backend status
    app.get('/api/health', async (req: Request, res: Response) => {
        try {
            await authenticateRequest(req);
            res.json({
                ok: true,
                driveConfigured: isDriveConfigured(),
            });
        } catch (err) {
            sendAuthAwareError(res, err, 'Gagal memeriksa status backend.');
        }
    });

    // Upload receipt / overtime evidence directly to Google Drive API v3
    app.post(
        '/api/drive/upload',
        (req, res, next) => {
            upload.single('file')(req, res, (err) => {
                if (err) {
                    res.status(400).json({
                        ok: false,
                        error:
                            err instanceof Error
                                ? err.message
                                : 'File tidak valid atau melebihi batas 15 MB.',
                    });
                    return;
                }
                next();
            });
        },
        async (req: Request, res: Response) => {
            try {
                const ctx = await authenticateRequest(req);
                if (!req.file) {
                    res
                        .status(400)
                        .json({ ok: false, error: 'File lampiran tidak ditemukan.' });
                    return;
                }

                const kind =
                    req.body?.kind === 'overtime' ? 'overtime' : 'reimbursement';
                const requestedFolderId =
                    typeof req.body?.folderId === 'string' ? req.body.folderId : '';

                const drive = createDriveClient();
                const targetFolderId = await resolveTargetDriveFolderId(
                    drive,
                    ctx.supabase,
                    kind,
                    requestedFolderId
                );

                const safeOriginalName = path
                    .basename(req.file.originalname || 'bukti')
                    .replace(/[^\w.\-() ]+/g, '_');
                const uploadName = `${Date.now()}_${safeOriginalName}`;

                const created = await drive.files.create({
                    requestBody: {
                        name: uploadName,
                        parents: [targetFolderId],
                    },
                    media: {
                        mimeType: req.file.mimetype || 'application/octet-stream',
                        body: Readable.from(req.file.buffer),
                    },
                    fields: 'id, name, mimeType, webViewLink',
                    supportsAllDrives: true,
                });

                const fileId = created.data.id || '';
                const webViewLink =
                    created.data.webViewLink ||
                    (fileId ? `https://drive.google.com/file/d/${fileId}/view?usp=drivesdk` : '');

                res.json({
                    ok: true,
                    fileId,
                    webViewLink,
                    fileName: created.data.name || uploadName,
                    mimeType: created.data.mimeType || req.file.mimetype,
                });
            } catch (err) {
                sendAuthAwareError(
                    res,
                    err,
                    'Gagal mengunggah file bukti ke Google Drive.'
                );
            }
        }
    );

    // Authorized proxy preview for PDF & image files stored in Google Drive
    app.get('/api/drive/preview/:fileId', async (req: Request, res: Response) => {
        try {
            const ctx = await authenticateRequest(req);
            const rawFileId = req.params.fileId;
            if (!isSafeDriveId(rawFileId)) {
                res.status(400).json({ ok: false, error: 'ID file Drive tidak valid.' });
                return;
            }
            const fileId = rawFileId.trim();

            // Enforce RLS-scoped ownership/role access before reading from Drive
            const [{ data: claimMatch }, { data: overtimeMatch }] = await Promise.all([
                ctx.supabase
                    .from('reimbursements')
                    .select('id, receipt_mime, receipt_name')
                    .eq('receipt_file_id', fileId)
                    .limit(1)
                    .maybeSingle(),
                ctx.supabase
                    .from('overtimes')
                    .select('id, evidence_mime, evidence_name')
                    .eq('evidence_file_id', fileId)
                    .limit(1)
                    .maybeSingle(),
            ]);

            if (!claimMatch && !overtimeMatch) {
                res.status(403).json({
                    ok: false,
                    error: 'Anda tidak memiliki izin untuk mengakses lampiran file ini.',
                });
                return;
            }

            const drive = createDriveClient();
            const meta = await drive.files.get({
                fileId,
                fields: 'id, name, mimeType',
                supportsAllDrives: true,
            });

            const mimeType =
                meta.data.mimeType ||
                claimMatch?.receipt_mime ||
                overtimeMatch?.evidence_mime ||
                'application/octet-stream';

            const mediaRes = await drive.files.get(
                { fileId, alt: 'media', supportsAllDrives: true },
                { responseType: 'arraybuffer' }
            );

            const buffer = Buffer.from(mediaRes.data as ArrayBuffer);
            res.setHeader('Content-Type', mimeType);
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Cache-Control', 'private, max-age=300');
            res.send(buffer);
        } catch (err) {
            sendAuthAwareError(
                res,
                err,
                'Gagal memuat pratinjau file dari Google Drive.'
            );
        }
    });

    // Optional non-blocking email notification via Gmail API (if refresh token grants gmail.send)
    app.post('/api/notify', async (req: Request, res: Response) => {
        try {
            await authenticateRequest(req);
            const to = String(req.body?.to || '').toLowerCase().trim();
            const subject = String(req.body?.subject || '').trim();
            const body = String(req.body?.body || '').trim();

            if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(to)) {
                res.status(400).json({ ok: false, sent: false, error: 'Email tujuan tidak valid.' });
                return;
            }
            if (!subject || !body) {
                res.status(400).json({ ok: false, sent: false, error: 'Subjek dan isi pesan wajib diisi.' });
                return;
            }

            if (!isDriveConfigured()) {
                res.json({ ok: true, sent: false });
                return;
            }

            const sender = cleanEnv(
                process.env.GOOGLE_DRIVE_SENDER_EMAIL || 'reimbursement.wmpeeps@gmail.com'
            ).replace(/[\r\n]+/g, '');

            const gmail = google.gmail({
                version: 'v1',
                auth: createGoogleOAuthClient(),
            });

            const rawMessage = [
                `From: People Space <${sender}>`,
                `To: ${to}`,
                `Subject: ${encodeRfc2047(subject.slice(0, 200))}`,
                'MIME-Version: 1.0',
                'Content-Type: text/plain; charset=UTF-8',
                '',
                body.slice(0, 10000),
            ].join('\r\n');

            const encoded = Buffer.from(rawMessage, 'utf8')
                .toString('base64')
                .replace(/\+/g, '-')
                .replace(/\//g, '_')
                .replace(/=+$/, '');

            await Promise.race([
                gmail.users.messages.send({
                    userId: 'me',
                    requestBody: { raw: encoded },
                }),
                new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Notify timeout')), 5000)
                ),
            ]);

            res.json({ ok: true, sent: true });
        } catch {
            // Email failure must never block core claim/overtime mutations
            res.json({ ok: true, sent: false });
        }
    });
>>>>>>> 6e67061 (feat: migrate to supabase)

    if (!IS_PROD) {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
            server: {
                middlewareMode: true,
                hmr: process.env.DISABLE_HMR !== 'true',
            },
            appType: 'spa',
        });
        app.use(vite.middlewares);
    } else {
        const distDir = path.resolve(__dirname, 'dist');
        app.use(express.static(distDir));
        app.get('*', (_req: Request, res: Response) => {
            const indexFile = path.join(distDir, 'index.html');
            if (fs.existsSync(indexFile)) {
                res.sendFile(indexFile);
            } else {
<<<<<<< HEAD
                res
                    .status(404)
                    .send('Build output tidak ditemukan. Jalankan npm run build terlebih dahulu.');
=======
                res.status(404).send('Build output tidak ditemukan. Jalankan npm run build terlebih dahulu.');
>>>>>>> 6e67061 (feat: migrate to supabase)
            }
        });
    }

    app.listen(PORT, '0.0.0.0', () => {
        console.log(`People Space server running on http://0.0.0.0:${PORT}`);
    });
}

void startServer();

import { OvertimeRecord, ReimbursementClaim } from '../types/reimbursement';
<<<<<<< HEAD
<<<<<<< HEAD
import { prepareUploadFile } from '../utils/fileCompression';
=======
>>>>>>> 6e67061 (feat: migrate to supabase)
=======
import { prepareUploadFile } from '../utils/fileCompression';
>>>>>>> faccc05 (feat: auto compression)

export interface DriveUploadResult {
    fileId: string;
    webViewLink: string;
    fileName: string;
    mimeType: string;
}

export function parseDriveFolderId(input: string): string {
    const trimmed = input.trim();
    if (!trimmed) return '';
    const match = trimmed.match(/\/folders\/([a-zA-Z0-9-_]+)/);
    if (match && match[1]) return match[1];
    return trimmed;
}

export async function checkDriveBackendHealth(
    accessToken: string
): Promise<{ ok: boolean; driveConfigured: boolean }> {
    try {
        const res = await fetch('/api/health', {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        });
        if (!res.ok) {
            return { ok: false, driveConfigured: false };
        }
        const data = (await res.json()) as {
            ok?: boolean;
            driveConfigured?: boolean;
        };
        return {
            ok: Boolean(data.ok),
            driveConfigured: Boolean(data.driveConfigured),
        };
    } catch {
        return { ok: false, driveConfigured: false };
    }
}

export async function uploadFileToDriveBackend(
    accessToken: string,
    file: File,
    options: {
        folderId?: string;
        kind: 'reimbursement' | 'overtime';
    }
): Promise<DriveUploadResult> {
<<<<<<< HEAD
<<<<<<< HEAD
    const prepared = await prepareUploadFile(file);
    const uploadTarget = prepared.file;

    const formData = new FormData();
    formData.append('file', uploadTarget);
=======
    const formData = new FormData();
    formData.append('file', file);
>>>>>>> 6e67061 (feat: migrate to supabase)
=======
    const prepared = await prepareUploadFile(file);
    const uploadTarget = prepared.file;

    const formData = new FormData();
    formData.append('file', uploadTarget);
>>>>>>> faccc05 (feat: auto compression)
    formData.append('kind', options.kind);
    if (options.folderId) {
        formData.append('folderId', options.folderId);
    }

    let res: Response;
    try {
        res = await fetch('/api/drive/upload', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
            body: formData,
        });
    } catch {
        throw new Error(
            'Gagal menghubungi server upload Google Drive. Pastikan server backend berjalan.'
        );
    }

<<<<<<< HEAD
<<<<<<< HEAD
=======
>>>>>>> faccc05 (feat: auto compression)
    if (res.status === 413) {
        throw new Error(
            'Ukuran file melebihi batas maksimal 4,5 MB pada server. Gunakan file atau gambar yang lebih kecil.'
        );
    }

<<<<<<< HEAD
=======
>>>>>>> 6e67061 (feat: migrate to supabase)
=======
>>>>>>> faccc05 (feat: auto compression)
    const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        fileId?: string;
        webViewLink?: string;
        fileName?: string;
        mimeType?: string;
    } | null;

    if (!res.ok || !data?.ok || !data.fileId) {
        throw new Error(
            data?.error ||
            `Gagal mengunggah file bukti ke Google Drive (status ${res.status}).`
        );
    }

    return {
        fileId: data.fileId,
        webViewLink:
            data.webViewLink ||
            `https://drive.google.com/file/d/${data.fileId}/view?usp=drivesdk`,
<<<<<<< HEAD
<<<<<<< HEAD
        fileName: data.fileName || uploadTarget.name,
        mimeType: data.mimeType || uploadTarget.type || 'application/octet-stream',
=======
        fileName: data.fileName || file.name,
        mimeType: data.mimeType || file.type || 'application/octet-stream',
>>>>>>> 6e67061 (feat: migrate to supabase)
=======
        fileName: data.fileName || uploadTarget.name,
        mimeType: data.mimeType || uploadTarget.type || 'application/octet-stream',
>>>>>>> faccc05 (feat: auto compression)
    };
}

export async function fetchDriveFilePreview(
    accessToken: string,
    fileId: string,
    externalUrl: string
): Promise<{ objectUrl: string | null; externalOnly: boolean; url: string }> {
    if (!fileId) {
        return { objectUrl: null, externalOnly: true, url: externalUrl };
    }

    let res: Response;
    try {
        res = await fetch(`/api/drive/preview/${encodeURIComponent(fileId)}`, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        });
    } catch {
        return { objectUrl: null, externalOnly: true, url: externalUrl };
    }

    if (!res.ok) {
        const errPayload = (await res.json().catch(() => null)) as {
            error?: string;
        } | null;
        if (errPayload?.error && res.status === 403) {
            throw new Error(errPayload.error);
        }
        return { objectUrl: null, externalOnly: true, url: externalUrl };
    }

    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    return {
        objectUrl,
        externalOnly: false,
        url: externalUrl,
    };
}

export async function fetchReceiptPreview(
    accessToken: string,
    claim: ReimbursementClaim
): Promise<{ objectUrl: string | null; externalOnly: boolean; receiptUrl: string }> {
    const result = await fetchDriveFilePreview(
        accessToken,
        claim.receiptFileId,
        claim.receiptUrl
    );
    return {
        objectUrl: result.objectUrl,
        externalOnly: result.externalOnly,
        receiptUrl: result.url,
    };
}

export async function fetchOvertimeEvidencePreview(
    accessToken: string,
    overtime: OvertimeRecord
): Promise<{ objectUrl: string | null; externalOnly: boolean; evidenceUrl: string }> {
    const result = await fetchDriveFilePreview(
        accessToken,
        overtime.evidenceFileId,
        overtime.evidenceUrl
    );
    return {
        objectUrl: result.objectUrl,
        externalOnly: result.externalOnly,
        evidenceUrl: result.url,
    };
}

export async function sendBackendEmailNotification(
    accessToken: string,
    to: string,
    subject: string,
    body: string
): Promise<boolean> {
    const cleanTo = to.trim().toLowerCase();
    if (!cleanTo || !cleanTo.includes('@')) {
        return false;
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    try {
        const res = await fetch('/api/notify', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ to: cleanTo, subject, body }),
            signal: controller.signal,
        });
        if (!res.ok) return false;
        const data = (await res.json().catch(() => null)) as {
            sent?: boolean;
        } | null;
        return Boolean(data?.sent);
    } catch {
        return false;
    } finally {
        clearTimeout(timeoutId);
    }
}

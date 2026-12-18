export const VERCEL_MAX_UPLOAD_BYTES = Math.floor(4.5 * 1024 * 1024); // 4.5 MB
export const TARGET_COMPRESSED_BYTES = Math.floor(4.2 * 1024 * 1024); // 4.2 MB safety margin for multipart headers
export const MAX_RAW_IMAGE_INPUT_BYTES = 25 * 1024 * 1024; // 25 MB before compression

const COMPRESSIBLE_IMAGE_MIMES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
]);

const ALLOWED_NON_COMPRESSIBLE_MIMES = new Set([
    'image/gif',
    'application/pdf',
]);

export interface PreparedUploadFile {
    file: File;
    compressed: boolean;
    originalSize: number;
    finalSize: number;
}

export function formatFileSizeLabel(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getEffectiveMime(file: File): string {
    const mime = String(file.type || '').toLowerCase().trim();
    if (mime) return mime;
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
    if (lowerName.endsWith('.png')) return 'image/png';
    if (lowerName.endsWith('.webp')) return 'image/webp';
    if (lowerName.endsWith('.gif')) return 'image/gif';
    if (lowerName.endsWith('.pdf')) return 'application/pdf';
    return '';
}

export function isSupportedUploadFile(file: File): boolean {
    const mime = getEffectiveMime(file);
    return (
        COMPRESSIBLE_IMAGE_MIMES.has(mime) ||
        ALLOWED_NON_COMPRESSIBLE_MIMES.has(mime)
    );
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('Gagal membaca gambar untuk dikompresi.'));
        };
        img.src = objectUrl;
    });
}

function canvasToBlob(
    canvas: HTMLCanvasElement,
    mimeType: string,
    quality: number
): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (!blob) {
                    reject(new Error('Gagal mengonversi gambar hasil kompresi.'));
                    return;
                }
                resolve(blob);
            },
            mimeType,
            quality
        );
    });
}

function replaceFileExtension(fileName: string, nextExt: string): string {
    const trimmed = (fileName || 'bukti').trim();
    const withoutExt = trimmed.replace(/\.[^/.]+$/, '');
    return `${withoutExt || 'bukti'}.${nextExt}`;
}

export async function prepareUploadFile(file: File): Promise<PreparedUploadFile> {
    const mime = getEffectiveMime(file);
    if (
        !COMPRESSIBLE_IMAGE_MIMES.has(mime) &&
        !ALLOWED_NON_COMPRESSIBLE_MIMES.has(mime)
    ) {
        throw new Error(
            'Format file tidak didukung. Gunakan JPG, PNG, WebP, GIF, atau PDF.'
        );
    }

    if (ALLOWED_NON_COMPRESSIBLE_MIMES.has(mime)) {
        if (file.size > TARGET_COMPRESSED_BYTES) {
            throw new Error(
                `Ukuran file ${file.name} (${formatFileSizeLabel(file.size)}) melebihi batas maksimal 4,5 MB. Silakan kompres file PDF/GIF terlebih dahulu.`
            );
        }
        return {
            file,
            compressed: false,
            originalSize: file.size,
            finalSize: file.size,
        };
    }

    if (file.size > MAX_RAW_IMAGE_INPUT_BYTES) {
        throw new Error(
            `Ukuran gambar (${formatFileSizeLabel(file.size)}) terlalu besar. Maksimal 25 MB sebelum kompresi otomatis.`
        );
    }

    if (file.size <= TARGET_COMPRESSED_BYTES) {
        return {
            file,
            compressed: false,
            originalSize: file.size,
            finalSize: file.size,
        };
    }

    const img = await loadImageElement(file);
    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (!srcWidth || !srcHeight) {
        throw new Error('Dimensi gambar tidak valid.');
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Browser tidak mendukung kompresi gambar otomatis.');
    }

    const maxDimensions = [2400, 1920, 1600, 1280, 1024, 800];
    const qualities = [0.85, 0.72, 0.58, 0.45, 0.35];

    let smallestBlob: Blob | null = null;

    for (const maxDim of maxDimensions) {
        const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
        const targetW = Math.max(1, Math.round(srcWidth * scale));
        const targetH = Math.max(1, Math.round(srcHeight * scale));

        canvas.width = targetW;
        canvas.height = targetH;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        for (const quality of qualities) {
            const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
            if (!smallestBlob || blob.size < smallestBlob.size) {
                smallestBlob = blob;
            }
            if (blob.size <= TARGET_COMPRESSED_BYTES) {
                const compressedFile = new File(
                    [blob],
                    replaceFileExtension(file.name, 'jpg'),
                    {
                        type: 'image/jpeg',
                        lastModified: Date.now(),
                    }
                );
                return {
                    file: compressedFile,
                    compressed: true,
                    originalSize: file.size,
                    finalSize: compressedFile.size,
                };
            }
        }
    }

    if (smallestBlob && smallestBlob.size <= VERCEL_MAX_UPLOAD_BYTES - 150 * 1024) {
        const compressedFile = new File(
            [smallestBlob],
            replaceFileExtension(file.name, 'jpg'),
            {
                type: 'image/jpeg',
                lastModified: Date.now(),
            }
        );
        return {
            file: compressedFile,
            compressed: true,
            originalSize: file.size,
            finalSize: compressedFile.size,
        };
    }

    throw new Error(
        `Gambar masih terlalu besar (${formatFileSizeLabel(smallestBlob?.size || file.size)}) setelah dikompresi. Gunakan gambar di bawah 4,5 MB.`
    );
}

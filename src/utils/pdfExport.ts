import { jsPDF } from 'jspdf';
import { PDFDocument } from 'pdf-lib';
import { getVerifiedIdToken } from '../services/firebaseAuth';
import {
  fetchOvertimeEvidencePreview,
  fetchReceiptPreview,
} from '../services/googleWorkspace';
import {
  OvertimeRecord,
  ReimbursementClaim,
  WhitelistUser,
} from '../types/reimbursement';
import {
  approvalLabelId,
  computeOvertimePay,
  formatDateId,
  formatDateTimeId,
  formatDurationId,
  formatHoursCompact,
  formatHoursDecimal,
  formatOvertimeDuration,
  formatRupiah,
} from './formatters';

interface DownloadClaimPdfOptions {
  claim: ReimbursementClaim;
  employeeProfile?: WhitelistUser | null;
  scriptUrl?: string;
}

interface DownloadOvertimePdfOptions {
  overtime: OvertimeRecord;
  employeeProfile?: WhitelistUser | null;
  supervisorName?: string;
  hrName: string;
  overtimeUmpJakarta?: number;
  scriptUrl?: string;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca gambar bukti.'));
    reader.readAsDataURL(blob);
  });
}

function getImageDimensions(
  dataUrl: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.width, height: img.height });
    img.onerror = () => reject(new Error('Gagal memuat dimensi gambar.'));
    img.src = dataUrl;
  });
}

function downloadPdfBytes(bytes: Uint8Array, filename: string): void {
  const pdfBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(pdfBuffer).set(bytes);
  const objectUrl = URL.createObjectURL(
    new Blob([pdfBuffer], { type: 'application/pdf' })
  );
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

function overallStatusPdfLabel(status: ReimbursementClaim['overallStatus']): string {
  switch (status) {
    case 'Disetujui':
      return 'DISETUJUI';
    case 'Ditolak':
      return 'DITOLAK';
    case 'Menunggu Admin HRGA':
      return 'MENUNGGU ADMIN HRGA';
    case 'Menunggu Tim Finance':
      return 'MENUNGGU ADMIN FINANCE';
  }
}

function overallStatusColor(
  status: ReimbursementClaim['overallStatus']
): [number, number, number] {
  switch (status) {
    case 'Disetujui':
      return [22, 163, 74];
    case 'Ditolak':
      return [220, 38, 38];
    case 'Menunggu Admin HRGA':
      return [217, 119, 6];
    case 'Menunggu Tim Finance':
      return [3, 51, 103];
  }
}

function overtimeStatusColor(
  status: OvertimeRecord['overallStatus']
): [number, number, number] {
  switch (status) {
    case 'Disetujui':
      return [22, 163, 74];
    case 'Ditolak Atasan':
    case 'Ditolak HR':
      return [220, 38, 38];
    case 'Menunggu Atasan':
    case 'Menunggu HR':
      return [3, 51, 103];
    default:
      return [217, 119, 6];
  }
}

export async function downloadClaimPdf({
  claim,
  employeeProfile,
  scriptUrl,
}: DownloadClaimPdfOptions): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;

  // Header Banner (#0a172e)
  doc.setFillColor(10, 23, 46);
  doc.rect(0, 0, pageWidth, 34, 'F');

  // Brand Orange accent bar (#ef8423)
  doc.setFillColor(239, 132, 35);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('People Space', marginX, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(253, 231, 194);
  doc.text('BUKTI & LAPORAN REIMBURSEMENT KARYAWAN', marginX, 22);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(claim.id, pageWidth - marginX, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Dicetak: ${formatDateTimeId(new Date().toISOString())}`,
    pageWidth - marginX,
    22,
    { align: 'right' }
  );

  let y = 45;

  // Top Summary Box (Nominal + Overall Status)
  doc.setFillColor(253, 231, 194);
  doc.setDrawColor(239, 132, 35);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentWidth, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(39, 36, 34);
  doc.text('NOMINAL PENGAJUAN', marginX + 5, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(10, 23, 46);
  doc.text(formatRupiah(claim.amount), marginX + 5, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(39, 36, 34);
  doc.text('STATUS AKHIR', pageWidth - marginX - 5, y + 7, { align: 'right' });

  const [sr, sg, sb] = overallStatusColor(claim.overallStatus);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(sr, sg, sb);
  doc.text(
    overallStatusPdfLabel(claim.overallStatus),
    pageWidth - marginX - 5,
    y + 16,
    { align: 'right' }
  );

  y += 30;

  // Section 1: Data Karyawan & Pengajuan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(3, 51, 103);
  doc.text('1. INFORMASI KARYAWAN & PENGAJUAN', marginX, y);
  y += 3;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  const leftRows: Array<[string, string]> = [
    ['Nama Karyawan', employeeProfile?.fullName || claim.employeeName || '-'],
    ['Email', claim.employeeEmail || '-'],
    ['Organization', employeeProfile?.organization || '-'],
    [
      'Posisi / Level',
      [employeeProfile?.jobPosition, employeeProfile?.jobLevel]
        .filter(Boolean)
        .join(' · ') || '-',
    ],
    ['Cabang', employeeProfile?.branchName || '-'],
  ];

  const rightRows: Array<[string, string]> = [
    ['ID Klaim', claim.id],
    ['Tanggal Nota', formatDateId(claim.expenseDate)],
    ['Tanggal Diajukan', formatDateTimeId(claim.createdAt)],
    ['Kategori', claim.category || '-'],
    [
      'Rekening Pencairan',
      [claim.bankName, claim.bankAccountNumber].filter(Boolean).join(' · ') || '-',
    ],
  ];

  const colWidth = (contentWidth - 8) / 2;
  const startInfoY = y;

  const drawKeyValColumn = (
    rows: Array<[string, string]>,
    xStart: number,
    yStart: number
  ) => {
    let currY = yStart;
    rows.forEach(([label, val]) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(label, xStart, currY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(10, 23, 46);
      const wrapped = doc.splitTextToSize(val, colWidth - 32);
      doc.text(wrapped, xStart + 32, currY);
      currY += Math.max(wrapped.length * 4.2, 5.5) + 1.5;
    });
    return currY;
  };

  const leftEndY = drawKeyValColumn(leftRows, marginX, startInfoY);
  const rightEndY = drawKeyValColumn(
    rightRows,
    marginX + colWidth + 8,
    startInfoY
  );
  y = Math.max(leftEndY, rightEndY) + 4;

  // Section 2: Detail Reimbursement
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(3, 51, 103);
  doc.text('2. DETAIL REIMBURSEMENT', marginX, y);
  y += 3;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 4;

  const reasonLines = doc.splitTextToSize(
    claim.reason || '-',
    contentWidth - 8
  );
  const reasonBoxH = Math.max(reasonLines.length * 4.8 + 8, 16);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y, contentWidth, reasonBoxH, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(39, 36, 34);
  doc.text(reasonLines, marginX + 4, y + 6.5);
  y += reasonBoxH + 8;

  // Section 3: Status Persetujuan Admin
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(3, 51, 103);
  doc.text('3. RIWAYAT PERSETUJUAN ADMIN', marginX, y);
  y += 3;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 5;

  const adminRows = [
    {
      title: 'Admin Finance',
      status: approvalLabelId(claim.statusAdmin1),
      actedAt: claim.admin1ActedAt ? formatDateTimeId(claim.admin1ActedAt) : '—',
      note: claim.admin1Note || '—',
    },
    {
      title: 'Admin HRGA',
      status: approvalLabelId(claim.statusAdmin2),
      actedAt: claim.admin2ActedAt ? formatDateTimeId(claim.admin2ActedAt) : '—',
      note: claim.admin2Note || '—',
    },
  ];

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(marginX, y, contentWidth, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Admin', marginX + 3, y + 5.4);
  doc.text('Keputusan', marginX + 46, y + 5.4);
  doc.text('Waktu', marginX + 76, y + 5.4);
  doc.text('Catatan', marginX + 114, y + 5.4);
  y += 8;

  adminRows.forEach((ar) => {
    const noteLines = doc.splitTextToSize(ar.note, contentWidth - 117);
    const rowH = Math.max(noteLines.length * 4.5 + 5, 10);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.rect(marginX, y, contentWidth, rowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(10, 23, 46);
    doc.text(ar.title, marginX + 3, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(
      ar.status === 'Disetujui' ? 22 : ar.status === 'Ditolak' ? 220 : 100,
      ar.status === 'Disetujui' ? 163 : ar.status === 'Ditolak' ? 38 : 116,
      ar.status === 'Disetujui' ? 74 : ar.status === 'Ditolak' ? 38 : 139
    );
    doc.text(ar.status, marginX + 46, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(ar.actedAt, marginX + 76, y + 5.5);
    doc.text(noteLines, marginX + 114, y + 5.5);

    y += rowH;
  });

  y += 8;

  // Section 4: Lampiran Bukti
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(3, 51, 103);
  doc.text('4. LAMPIRAN BUKTI PENGELUARAN', marginX, y);
  y += 3;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(39, 36, 34);
  doc.text(`Nama File: ${claim.receiptName || '-'}`, marginX, y);
  y += 5.5;

  if (claim.receiptUrl) {
    doc.setTextColor(3, 51, 103);
    const linkLabel = 'Tautan Bukti Google Drive: ' + claim.receiptUrl;
    const wrappedLink = doc.splitTextToSize(linkLabel, contentWidth);
    doc.textWithLink(wrappedLink[0], marginX, y, { url: claim.receiptUrl });
    y += 6;
  }

  // Embed image receipt preview if image & scriptUrl available
  if (scriptUrl && claim.receiptMime.startsWith('image/')) {
    try {
      const idToken = await getVerifiedIdToken();
      const preview = await fetchReceiptPreview(scriptUrl, idToken, claim.id);
      if (!preview.externalOnly && preview.objectUrl) {
        try {
          const resp = await fetch(preview.objectUrl);
          const blob = await resp.blob();
          const dataUrl = await blobToDataUrl(blob);
          const dims = await getImageDimensions(dataUrl);

          const imgFormat =
            claim.receiptMime.includes('png') ? 'PNG' : 'JPEG';

          const availableHeight = pageHeight - y - 16;
          if (availableHeight < 65) {
            doc.addPage();
            y = 18;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10.5);
            doc.setTextColor(3, 51, 103);
            doc.text(`LAMPIRAN GAMBAR BUKTI — ${claim.id}`, marginX, y);
            y += 6;
          }

          const maxImgW = contentWidth;
          const maxImgH = pageHeight - y - 16;
          const ratio = Math.min(maxImgW / dims.width, maxImgH / dims.height);
          const drawW = dims.width * ratio;
          const drawH = dims.height * ratio;

          doc.setDrawColor(203, 213, 225);
          doc.rect(marginX, y, drawW, drawH);
          doc.addImage(dataUrl, imgFormat, marginX, y, drawW, drawH);
        } finally {
          URL.revokeObjectURL(preview.objectUrl);
        }
      }
    } catch {
      // Tetap lanjutkan unduh PDF meskipun pratinjau gambar tidak dapat disematkan
    }
  }

  let receiptPdf: PDFDocument | null = null;
  if (claim.receiptMime === 'application/pdf') {
    if (!scriptUrl) {
      throw new Error(
        'Lampiran PDF tidak dapat digabungkan karena URL Apps Script belum tersedia.'
      );
    }

    const idToken = await getVerifiedIdToken();
    const preview = await fetchReceiptPreview(scriptUrl, idToken, claim.id);
    if (preview.externalOnly || !preview.objectUrl) {
      throw new Error(
        'Lampiran PDF tidak dapat dimuat untuk digabungkan. Silakan akses lampiran melalui tautan bukti.'
      );
    }

    try {
      const response = await fetch(preview.objectUrl);
      if (!response.ok) {
        throw new Error('Gagal mengunduh lampiran PDF reimbursement.');
      }
      receiptPdf = await PDFDocument.load(await response.arrayBuffer());
    } finally {
      URL.revokeObjectURL(preview.objectUrl);
    }
  }

  // Footer
  const detailPageCount = doc.getNumberOfPages();
  const totalPages =
    detailPageCount + (receiptPdf ? receiptPdf.getPageCount() : 0);
  for (let p = 1; p <= detailPageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `People Space Reimbursement · ${claim.id}`,
      marginX,
      pageHeight - 8
    );
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const filename = `Reimbursement-${claim.id}.pdf`;
  if (!receiptPdf) {
    doc.save(filename);
    return;
  }

  const detailPdf = await PDFDocument.load(doc.output('arraybuffer'));
  const mergedPdf = await PDFDocument.create();
  const detailPages = await mergedPdf.copyPages(
    detailPdf,
    detailPdf.getPageIndices()
  );
  const receiptPages = await mergedPdf.copyPages(
    receiptPdf,
    receiptPdf.getPageIndices()
  );
  [...detailPages, ...receiptPages].forEach((page) => mergedPdf.addPage(page));

  downloadPdfBytes(await mergedPdf.save(), filename);
}

export async function downloadOvertimePdf({
  overtime,
  employeeProfile,
  supervisorName,
  hrName,
  overtimeUmpJakarta,
  scriptUrl,
}: DownloadOvertimePdfOptions): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;

  doc.setFillColor(10, 23, 46);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(239, 132, 35);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('People Space', marginX, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(253, 231, 194);
  doc.text('LAPORAN PENGAJUAN OVERTIME KARYAWAN', marginX, 22);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(overtime.id, pageWidth - marginX, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Dicetak: ${formatDateTimeId(new Date().toISOString())}`,
    pageWidth - marginX,
    22,
    { align: 'right' }
  );

  let y = 45;

  // Top Summary Box
  doc.setFillColor(253, 231, 194);
  doc.setDrawColor(239, 132, 35);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentWidth, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(39, 36, 34);
  doc.text('TOTAL DURASI OVERTIME', marginX + 5, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(10, 23, 46);
  doc.text(
    `${formatDurationId(overtime.durationMinutes)} (${formatHoursDecimal(overtime.durationMinutes)})`,
    marginX + 5,
    y + 16
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(39, 36, 34);
  doc.text('STATUS AKHIR', pageWidth - marginX - 5, y + 7, { align: 'right' });

  const [sr, sg, sb] = overtimeStatusColor(overtime.overallStatus);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(sr, sg, sb);
  doc.text(
    overtime.overallStatus.toUpperCase(),
    pageWidth - marginX - 5,
    y + 16,
    { align: 'right' }
  );

  y += 30;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(3, 51, 103);
  doc.text('1. INFORMASI KARYAWAN & WAKTU OVERTIME', marginX, y);
  y += 3;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  const leftRows: Array<[string, string]> = [
    ['Nama Karyawan', employeeProfile?.fullName || overtime.employeeName || '-'],
    ['Email', overtime.employeeEmail || '-'],
    ['Organization', employeeProfile?.organization || '-'],
    [
      'Posisi / Level',
      [employeeProfile?.jobPosition, employeeProfile?.jobLevel]
        .filter(Boolean)
        .join(' · ') || '-',
    ],
    ['Cabang', employeeProfile?.branchName || '-'],
    [
      'Rekening',
      [overtime.bankName, overtime.bankAccountNumber].filter(Boolean).join(' · ') || '-',
    ],
  ];

  const hasAdjustedHours =
    typeof overtime.requestedDurationHours === 'number' &&
    Math.abs(overtime.requestedDurationHours - overtime.durationHours) >= 0.0005;

  const rightRows: Array<[string, string]> = [
    ['ID Overtime', overtime.id],
    ['Tanggal Overtime', formatDateId(overtime.overtimeDate)],
    ['Jam Mulai - Selesai', `${overtime.startTime} - ${overtime.endTime}`],
    ...(hasAdjustedHours
      ? [
          [
            'Durasi Diajukan',
            `${formatOvertimeDuration(overtime.requestedDurationHours ?? overtime.durationHours)} (${formatHoursCompact(overtime.requestedDurationHours ?? overtime.durationHours)})`,
          ] as [string, string],
        ]
      : []),
    [
      hasAdjustedHours ? 'Durasi Disetujui' : 'Durasi',
      `${formatOvertimeDuration(overtime.durationHours, overtime.durationMinutes)} (${formatHoursCompact(overtime.durationHours)})`,
    ],
    [
      'Total Bayaran',
      overtime.overallStatus === 'Disetujui' && typeof overtime.totalBayaran === 'number'
        ? formatRupiah(overtime.totalBayaran)
        : formatRupiah(computeOvertimePay(overtime.durationHours, overtimeUmpJakarta)),
    ],
    ['Atasan Langsung', supervisorName || overtime.supervisorEmail || '-'],
  ];

  const colWidth = (contentWidth - 8) / 2;
  const startInfoY = y;

  const drawKeyValColumn = (
    rows: Array<[string, string]>,
    xStart: number,
    yStart: number
  ) => {
    let currY = yStart;
    rows.forEach(([label, val]) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(label, xStart, currY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(10, 23, 46);
      const wrapped = doc.splitTextToSize(val, colWidth - 34);
      doc.text(wrapped, xStart + 34, currY);
      currY += Math.max(wrapped.length * 4.2, 5.5) + 1.5;
    });
    return currY;
  };

  const leftEndY = drawKeyValColumn(leftRows, marginX, startInfoY);
  const rightEndY = drawKeyValColumn(
    rightRows,
    marginX + colWidth + 8,
    startInfoY
  );
  y = Math.max(leftEndY, rightEndY) + 4;

  // Section 2: Alasan / Pekerjaan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(3, 51, 103);
  doc.text('2. ALASAN & DETAIL PEKERJAAN', marginX, y);
  y += 3;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 4;

  const reasonLines = doc.splitTextToSize(
    overtime.reason || '-',
    contentWidth - 8
  );
  const reasonBoxH = Math.max(reasonLines.length * 4.8 + 8, 16);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y, contentWidth, reasonBoxH, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(39, 36, 34);
  doc.text(reasonLines, marginX + 4, y + 6.5);
  y += reasonBoxH + 8;

  // Section 3: Persetujuan Atasan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(3, 51, 103);
  doc.text('3. RIWAYAT PERSETUJUAN ATASAN', marginX, y);
  y += 3;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 5;

  const approverRows = [
    {
      title: `Atasan (${supervisorName || overtime.supervisorEmail || 'Belum Diatur'})`,
      status: approvalLabelId(overtime.statusSupervisor),
      actedAt: overtime.supervisorActedAt
        ? formatDateTimeId(overtime.supervisorActedAt)
        : '—',
      note: overtime.supervisorNote || '—',
    },
  ];

  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(marginX, y, contentWidth, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Pihak Penyetuju', marginX + 3, y + 5.4);
  doc.text('Keputusan', marginX + 56, y + 5.4);
  doc.text('Waktu', marginX + 84, y + 5.4);
  doc.text('Catatan', marginX + 120, y + 5.4);
  y += 8;

  approverRows.forEach((ar) => {
    const titleLines = doc.splitTextToSize(ar.title, 50);
    const noteLines = doc.splitTextToSize(ar.note, contentWidth - 123);
    const rowH = Math.max(
      titleLines.length * 4.2 + 5,
      noteLines.length * 4.5 + 5,
      10
    );
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.rect(marginX, y, contentWidth, rowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(10, 23, 46);
    doc.text(titleLines, marginX + 3, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(
      ar.status === 'Disetujui' ? 22 : ar.status === 'Ditolak' ? 220 : 100,
      ar.status === 'Disetujui' ? 163 : ar.status === 'Ditolak' ? 38 : 116,
      ar.status === 'Disetujui' ? 74 : ar.status === 'Ditolak' ? 38 : 139
    );
    doc.text(ar.status, marginX + 56, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(ar.actedAt, marginX + 84, y + 5.5);
    doc.text(noteLines, marginX + 120, y + 5.5);

    y += rowH;
  });

  y += 8;

  // Section 4: Lampiran Bukti
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(3, 51, 103);
  doc.text('4. LAMPIRAN BUKTI OVERTIME', marginX, y);
  y += 3;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(39, 36, 34);
  doc.text(
    `Nama File: ${overtime.evidenceName || 'Tidak ada lampiran'}`,
    marginX,
    y
  );
  y += 5.5;

  if (overtime.evidenceUrl) {
    doc.setTextColor(3, 51, 103);
    const linkLabel = 'Tautan Bukti Google Drive: ' + overtime.evidenceUrl;
    const wrappedLink = doc.splitTextToSize(linkLabel, contentWidth);
    doc.textWithLink(wrappedLink[0], marginX, y, { url: overtime.evidenceUrl });
    y += 6;
  }

  if (scriptUrl && overtime.evidenceMime.startsWith('image/')) {
    try {
      const idToken = await getVerifiedIdToken();
      const preview = await fetchOvertimeEvidencePreview(
        scriptUrl,
        idToken,
        overtime.id
      );
      if (!preview.externalOnly && preview.objectUrl) {
        try {
          const resp = await fetch(preview.objectUrl);
          const blob = await resp.blob();
          const dataUrl = await blobToDataUrl(blob);
          const dims = await getImageDimensions(dataUrl);

          const imgFormat =
            overtime.evidenceMime.includes('png') ? 'PNG' : 'JPEG';

          const availableHeight = pageHeight - y - 16;
          if (availableHeight < 65) {
            doc.addPage();
            y = 18;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10.5);
            doc.setTextColor(3, 51, 103);
            doc.text(`LAMPIRAN BUKTI OVERTIME — ${overtime.id}`, marginX, y);
            y += 6;
          }

          const maxImgW = contentWidth;
          const maxImgH = pageHeight - y - 16;
          const ratio = Math.min(maxImgW / dims.width, maxImgH / dims.height);
          const drawW = dims.width * ratio;
          const drawH = dims.height * ratio;

          doc.setDrawColor(203, 213, 225);
          doc.rect(marginX, y, drawW, drawH);
          doc.addImage(dataUrl, imgFormat, marginX, y, drawW, drawH);
        } finally {
          URL.revokeObjectURL(preview.objectUrl);
        }
      }
    } catch {
      // Tetap lanjutkan unduh PDF meskipun pratinjau gambar tidak dapat disematkan
    }
  }

  let evidencePdf: PDFDocument | null = null;
  if (overtime.evidenceMime === 'application/pdf') {
    if (!scriptUrl) {
      throw new Error(
        'Lampiran PDF overtime tidak dapat digabungkan karena URL Apps Script belum tersedia.'
      );
    }

    const idToken = await getVerifiedIdToken();
    const preview = await fetchOvertimeEvidencePreview(
      scriptUrl,
      idToken,
      overtime.id
    );
    if (preview.externalOnly || !preview.objectUrl) {
      throw new Error(
        'Lampiran PDF overtime tidak dapat dimuat untuk digabungkan. Silakan akses lampiran melalui tautan bukti.'
      );
    }

    try {
      const response = await fetch(preview.objectUrl);
      if (!response.ok) {
        throw new Error('Gagal mengunduh lampiran PDF overtime.');
      }
      evidencePdf = await PDFDocument.load(await response.arrayBuffer());
    } finally {
      URL.revokeObjectURL(preview.objectUrl);
    }
  }

  const detailPageCount = doc.getNumberOfPages();
  const totalPages =
    detailPageCount + (evidencePdf ? evidencePdf.getPageCount() : 0);
  for (let p = 1; p <= detailPageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `People Space Overtime · ${overtime.id}`,
      marginX,
      pageHeight - 8
    );
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const filename = `Overtime-${overtime.id}.pdf`;
  if (!evidencePdf) {
    doc.save(filename);
    return;
  }

  const detailPdf = await PDFDocument.load(doc.output('arraybuffer'));
  const mergedPdf = await PDFDocument.create();
  const detailPages = await mergedPdf.copyPages(
    detailPdf,
    detailPdf.getPageIndices()
  );
  const evidencePages = await mergedPdf.copyPages(
    evidencePdf,
    evidencePdf.getPageIndices()
  );
  [...detailPages, ...evidencePages].forEach((page) => mergedPdf.addPage(page));

  downloadPdfBytes(await mergedPdf.save(), filename);
}

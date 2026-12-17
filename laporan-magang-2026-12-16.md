# Laporan Aktivitas Magang

**Tanggal:** 16 Desember 2026  
**Proyek:** People Space – Sistem Reimbursement dan Overtime

## Aktivitas

- Menganalisis kendala persetujuan pengajuan overtime yang meminta alasan pengurangan jam meskipun supervisor tidak mengubah durasi.
- Menelusuri perbedaan nilai durasi overtime dalam jam desimal dan durasi aktual dalam menit/detik.
- Memperbaiki validasi persetujuan agar membandingkan durasi aktual dalam detik, termasuk menangani data lama yang tersimpan dengan pembulatan.
- Menyelaraskan perhitungan durasi berpresisi lebih tinggi pada aplikasi dan backend Apps Script beserta templatenya.
- Memastikan pengurangan durasi yang benar tetap meminta alasan dari supervisor.

## Hasil dan Validasi

- Pengajuan overtime pukul 17:01–18:44 (103 menit) dapat disetujui tanpa alasan pengurangan apabila durasinya tidak diubah.
- Pengurangan durasi tetap terdeteksi dan memicu validasi alasan.
- Pemeriksaan TypeScript (`npm run lint`), build (`npm run build`), dan sintaks Apps Script berhasil.

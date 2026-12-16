# People Space — Portal Reimbursement & Overtime

Aplikasi internal perusahaan untuk pengajuan dan persetujuan **Reimbursement** serta **Overtime**, menggunakan **React + Vite + Tailwind CSS**, **Firebase Auth (Google Sign-In)**, dan **Google Spreadsheet + Google Drive** melalui backend **Google Apps Script (`Kode.gs`)**.

---

## 1. Menjalankan di Komputer Lokal (`localhost`)

### Prasyarat
- **Node.js** versi 18 atau lebih baru (`node -v`)
- URL Web App (`/exec`) dari Google Apps Script Spreadsheet Anda (mis. `[DEV] WM.PEEPS`)

### Langkah Setup
1. **Install dependensi**
   ```bash
   npm install
   ```

2. **Buat file `.env`**
   Buat file `.env` di root proyek (file `.env*` otomatis diabaikan oleh `.gitignore` sehingga aman dan tidak ter-push ke GitHub).

   Jika memakai **Firebase bawaan repo (`gen-lang-client-0616794784`)**, Anda **cukup mengisi 1 baris saja**:
   ```env
   VITE_APPS_SCRIPT_URL="https://script.google.com/macros/s/URL_WEB_APP_ANDA/exec"
   ```
   > Keenam variabel `VITE_FIREBASE_*` **tidak perlu diisi** di lokal karena otomatis memakai `firebase-applet-config.json`.

3. **Jalankan server development**
   ```bash
   npm run dev
   ```

4. **Buka di browser**
   Buka **`http://localhost:3000`** *(gunakan `localhost`, bukan `127.0.0.1`, karena domain bawaan yang diizinkan oleh Firebase Auth adalah `localhost`)*.

---

## 2. Menghubungkan & Memperbarui Spreadsheet Lama (`[DEV] WM.PEEPS`)

Anda **tidak perlu** membuat Spreadsheet baru atau menjalankan ulang `setupSpreadsheet` jika `[DEV] WM.PEEPS` sudah pernah disiapkan sebelumnya.

Jika ada pembaruan kode backend di file `Kode.gs`:
1. Buka Google Spreadsheet `[DEV] WM.PEEPS` (disarankan di jendela Incognito dengan akun pemilik `reimbursement.wmpeeps@gmail.com`).
2. Buka **Extensions → Apps Script**.
3. Tempel isi terbaru dari `Kode.gs` (atau salin langsung dari menu **Pengaturan & Whitelist → Backend Apps Script (`Kode.gs`)** di aplikasi) → klik **Save**.
4. Klik **Deploy → Manage deployments → ikon pensil (Edit)**.
5. Pada dropdown **Version**, pilih **New version** → klik **Deploy**.
   > Cara ini menjaga URL `/exec` tetap sama, sehingga `.env` lokal Anda tidak perlu diubah.

## 3. Pengajuan & Profil Rekening

- Reimbursement dan pengajuan overtime hanya dapat diedit karyawan selama belum ada keputusan admin/atasan (semua status approval masih `PENDING`). Jika supervisor menyetujui durasi lebih sedikit dari yang diajukan, alasan wajib diisi dan dicantumkan pada detail serta email keputusan. Setelah disetujui, atasan yang berwenang dapat mengoreksi durasi overtime dengan alasan wajib; durasi lama dan baru tersimpan di riwayat, estimasi bayaran diperbarui, dan karyawan melihat pemberitahuan di dashboard serta menerima email.
- Pada mode **Rekap Jam Karyawan** supervisor, tombol **Koreksi jam** membuka daftar overtime yang membentuk total karyawan tersebut dalam rentang tanggal aktif. Supervisor memilih pengajuan yang dikoreksi, mengisi durasi final dan alasan masing-masing, lalu total jam dan estimasi bayaran dihitung ulang dari pengajuan tersimpan.
- Karyawan dapat mengisi nama bank dan nomor rekening melalui menu **Profil Karyawan**. Data tersebut otomatis disalin ke kolom `bank_name` dan `bank_account_number` untuk pengajuan overtime baru.
- Saat backend terbaru dijalankan, kolom profil rekening pada tab `Users` dan kolom rekening overtime pada tab `Overtimes` akan ditambahkan otomatis tanpa menghapus data lama. Saat profil rekening disimpan, data itu mengisi kolom rekening yang masih kosong pada pengajuan overtime lama tanpa menimpa nilai yang sudah ada.
- Role `hr` hanya dapat melihat daftar dan detail overtime secara read-only serta mengekspor CSV. Keputusan overtime hanya dapat diberikan oleh supervisor yang berwenang. Data pengguna lama dengan role `hr_overtime` akan dibaca sebagai `hr`.
- Filter rentang tanggal ekspor CSV memakai tanggal pengeluaran (`expense_date`) untuk reimbursement dan tanggal overtime (`overtime_date`) untuk overtime; tanggal awal dan akhir termasuk dalam rentang.

---

## 4. Perintah Utama

| Perintah | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server development di `http://localhost:3000` |
| `npm run lint` | Memeriksa tipe TypeScript (`tsc --noEmit`) |
| `npm run build` | Mem-build aplikasi produksi ke folder `dist/` |

---

## 5. Deploy Terpisah (Vercel Staging & Production)

Untuk memisahkan environment di Vercel, isi seluruh 6 variabel `VITE_FIREBASE_*` dan `VITE_APPS_SCRIPT_URL` di masing-masing **Project Settings → Environment Variables** Vercel sesuai project Firebase & Spreadsheet environment tersebut (lihat `.env.example`), lalu daftarkan domain `.vercel.app` ke **Firebase Console → Authentication → Settings → Authorized domains**.

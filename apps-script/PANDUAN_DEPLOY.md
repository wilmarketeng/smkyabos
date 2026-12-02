# Panduan Deploy Webapp SMK YABOS ke Google Apps Script + Google Sheets

Seluruh aplikasi **SMK YABOS** telah disiapkan di folder `apps-script/` agar dapat dijalankan di **Google Apps Script (`script.google.com`)** dan terhubung langsung ke **Google Sheets** sebagai database.

## File yang Digunakan
1. `Code.gs` — Backend Apps Script & konektor database Google Sheets (otomatis membuat seluruh sheet, format kolom, proteksi gambar/foto ukuran besar, dan data awal).
2. `index.html` — Antarmuka lengkap webapp SMK YABOS (hasil build React + Tailwind siap pakai dalam satu file).
3. `appsscript.json` *(opsional)* — Konfigurasi manifest Web App (V8, timezone `Asia/Jakarta`).

---

## Langkah Deploy (Siap Pakai dalam 3 Menit)

### Cara A: Langsung dari Google Sheets (Direkomendasikan)
1. Buka **Google Sheets** dengan akun Gmail tujuan Anda, lalu buat **Spreadsheet baru** (misalnya beri nama: `Database SMK YABOS`).
2. Di menu atas Google Sheets, klik **Ekstensi (Extensions) → Apps Script**.
3. Di editor Apps Script:
   - Buka file `Code.gs` yang sudah ada, hapus isinya, lalu **copy-paste seluruh isi `apps-script/Code.gs`** dan simpan (`Ctrl + S`).
   - Klik tanda **`+`** di samping menu *Files / File* → pilih **HTML** → beri nama tepat **`index`** (nanti otomatis menjadi `index.html`).
   - Hapus isi bawaannya, lalu **copy-paste seluruh isi `apps-script/index.html`** dan simpan (`Ctrl + S`).
   - *(Opsional)* Jika ingin mengatur manifest: klik ikon **Setelan Proyek (ikon roda gigi)** di kiri → centang **"Tampilkan file manifes 'appsscript.json' di editor"**, lalu ganti isinya dengan `apps-script/appsscript.json`.
4. Klik tombol **Terapkan (Deploy) → Deployment Baru (New deployment)**.
5. Pada ikon roda gigi *Pilih jenis*, pilih **Aplikasi Web (Web app)**:
   - **Deskripsi**: `SMK YABOS v1`
   - **Jalankan sebagai (Execute as)**: `Saya (Me)`
   - **Yang memiliki akses (Who has access)**: `Siapa saja (Anyone)` *(agar semua perangkat / staf bisa membuka Portal Login SMK YABOS)*
6. Klik **Terapkan (Deploy)** → klik **Izinkan akses (Authorize access)** → pilih akun Google Anda → jika muncul peringatan *"Google hasn't verified this app"*, klik **Lanjutan (Advanced) → Buka proyek (unsafe) → Izinkan (Allow)**.
7. Salin **URL Aplikasi Web (`https://script.google.com/macros/s/.../exec`)** dan buka di browser laptop maupun HP!

### Saat Pertama Kali Dibuka
- Database Google Sheets otomatis membuat tab: `users`, `school_settings`, `students`, `payments`, `teachers`, `letters`, `mail_logs`, `reminders`, dan `letter_templates`.
- Karena sheet `users` masih kosong, Portal Login akan menampilkan form **Aktivasi Akun Administrator Pertama** — isi ID Pengguna, Nama Lengkap, dan Kata Sandi Anda, lalu masuk ke webapp.

---

## Memperbarui Bundle `apps-script/index.html` Setelah Edit Kode
Jika suatu saat Anda mengubah kode frontend `src/`, jalankan perintah berikut untuk memperbarui `apps-script/index.html`:
```bash
npm run build:gas
```

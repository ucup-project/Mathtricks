# TrikMatematika — E-Course Video Singkat Matematika Cepat

Aplikasi web e-course matematika modern bertema gelap yang dirancang untuk belajar trik matematika cepat melalui video singkat yang langsung ke inti. Siap dideploy ke **Vercel** dengan **Supabase (PostgreSQL + Google OAuth)** dan pembayaran sekali bayar **QRIS Midtrans Snap (Lifetime Access)**.

> **Mode Preview Lokal Otomatis:** Jika variabel lingkungan `VITE_SUPABASE_URL` atau `VITE_SUPABASE_ANON_KEY` belum diisi, aplikasi otomatis berjalan menggunakan data contoh + `localStorage` lengkap dengan simulasi Login Google, simulasi QRIS Midtrans, dan pengalih peran (`User Gratis` / `Lifetime Member` / `Admin`) untuk pengujian lokal. Begitu environment variable diisi di Vercel, seluruh autentikasi, database, pengaturan harga, dan pembayaran QRIS otomatis berjalan secara live.

---

## Checklist Persiapan Deploy ke Production

### 1. Setup Supabase & Jalankan Skema Database
1. Buat proyek baru di [supabase.com](https://supabase.com).
2. Buka menu **SQL Editor** di Dashboard Supabase.
3. Salin seluruh isi file `supabase/schema.sql`, tempelkan, lalu klik **Run** untuk membuat tabel (`profiles`, `categories`, `tricks`, `app_settings`, `user_progress`, `transactions`), trigger `handle_new_user`, dan seluruh kebijakan **Row Level Security (RLS)**.
4. Selanjutnya jalankan isi file `supabase/seed.sql` untuk mengisi 4 kategori modul dan 10 trik matematika awal (3 trik gratis + 7 trik premium beserta kunci jawabannya).
5. Buka **Project Settings → API** dan catat:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon public key** (`VITE_SUPABASE_ANON_KEY`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY` — hanya untuk server Vercel, jangan pernah dibagikan ke browser).

### 2. Setup Google OAuth (Login dengan Akun Google)
1. Buka [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials**.
2. Buat **OAuth Client ID** bertipe **Web application**.
3. Pada **Authorized redirect URIs**, masukkan URL callback Supabase Anda:
   ```
   https://<PROJECT-REF>.supabase.co/auth/v1/callback
   ```
4. Salin **Client ID** dan **Client Secret** ke Dashboard Supabase → **Authentication → Providers → Google**, lalu aktifkan provider Google.
5. Di Dashboard Supabase → **Authentication → URL Configuration**:
   - **Site URL**: `https://<domain-produksi-anda>.vercel.app` (atau custom domain Anda)
   - **Redirect URLs**: tambahkan `https://<domain-produksi-anda>.vercel.app/belajar` dan `http://localhost:3000/belajar`.
6. Setelah pertama kali login dengan akun Google pemilik, jalankan query berikut di **Supabase SQL Editor** agar akun Anda menjadi Admin:
   ```sql
   UPDATE public.profiles
   SET role = 'admin', is_lifetime = true
   WHERE email = 'email-admin@gmail.com';
   ```

### 3. Setup Midtrans Snap (QRIS Production / Sandbox)
1. Masuk ke [Midtrans Dashboard](https://dashboard.midtrans.com/).
2. Pastikan environment sudah di mode **Production** (untuk transaksi nyata) atau **Sandbox** (untuk uji coba), dan metode pembayaran **QRIS** sudah aktif di akun Midtrans Anda.
3. Buka **Settings → Access Keys** dan catat:
   - **Client Key** (`VITE_MIDTRANS_CLIENT_KEY`)
   - **Server Key** (`MIDTRANS_SERVER_KEY`)
4. Buka **Settings → Configuration → Payment Notification URL** dan isi dengan URL webhook produksi Anda:
   ```
   https://<domain-produksi-anda>.vercel.app/api/midtrans/webhook
   ```

### 4. Push ke GitHub & Deploy ke Vercel
1. Pastikan tidak ada file `.env` lokal yang ikut ter-commit (`.gitignore` sudah mengecualikan `.env*`, `node_modules`, `dist`, dan folder internal).
2. Push repositori ini ke GitHub.
3. Buka [vercel.com](https://vercel.com), klik **Add New → Project**, dan impor repositori GitHub Anda (Framework Preset: **Vite**).
4. Pada bagian **Environment Variables** di Vercel, isi seluruh variabel berikut (sesuai `.env.example`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_MIDTRANS_CLIENT_KEY`
   - `VITE_MIDTRANS_IS_PRODUCTION` (`true` untuk Production, `false` untuk Sandbox)
   - `VITE_LIFETIME_PRICE` (`29000` — nilai fallback default sebelum diubah dari Dashboard Admin)
   - `VITE_ORIGINAL_PRICE` (`89000` — nilai fallback default sebelum diubah dari Dashboard Admin)
   - `MIDTRANS_SERVER_KEY` *(Server-only, JANGAN pakai prefix `VITE_`)*
   - `SUPABASE_SERVICE_ROLE_KEY` *(Server-only, JANGAN pakai prefix `VITE_`)*
5. Klik **Deploy**. File `vercel.json` otomatis mengarahkan semua rute SPA (`/`, `/belajar`, `/admin`) ke `index.html` sambil menjaga endpoint serverless `/api/midtrans/create-transaction` dan `/api/midtrans/webhook` tetap aktif.

---

## Struktur Proyek
- `src/pages/LandingPage.tsx` — Halaman penjualan persuasif (`/`) lengkap dengan harga & countdown dinamis
- `src/pages/LearnPage.tsx` — Beranda E-Course dengan Sidebar modul, video player YouTube terlindungi, dan kolom komentar jawaban (`/belajar`)
- `src/pages/AdminPage.tsx` — Dashboard Admin CRUD Trik (termasuk impor massal dari Excel/CSV/Google Sheets & multi-opsi jawaban), Kategori, Harga & Countdown Diskon, serta Transaksi QRIS (`/admin`)
- `api/midtrans/create-transaction.ts` — Serverless function pembuat transaksi Midtrans Snap QRIS (`other_qris`)
- `api/midtrans/webhook.ts` — Serverless function penerima notifikasi Midtrans (verifikasi SHA-512 & aktivasi otomatis Lifetime Member)
- `supabase/schema.sql` & `supabase/seed.sql` — Skema PostgreSQL, RLS, trigger, dan data awal

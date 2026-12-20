# Dokumentasi Lengkap Website — TrikMatematika

**Nama Aplikasi:** TrikMatematika  
**Domain Produksi:** `https://trikmatematika.vercel.app`  
**Tagline:** *Kuasai Puluhan Trik Matematika Cepat Tanpa Harus Baca Buku Tebal & Panjang*  
**Model Akses:** Support Seikhlasnya, Akses Selamanya (*Pay-What-You-Want Lifetime Access*)

---

## 1. Ringkasan Produk & Model Bisnis

**TrikMatematika** adalah platform e-course berbasis web bertema gelap (*dark mode*) yang menyajikan trik-trik berhitung dan pemecahan soal matematika cepat melalui video singkat yang terstruktur rapi per modul.

### Konsep & Aturan Akses Saat Ini
1. **Tanpa Preview Video Gratis:** Pengunjung dapat melihat seluruh daftar judul trik dan modul yang tersedia di halaman utama (*Landing Page*), tetapi pemutaran video hanya tersedia di dalam Beranda Belajar.
2. **Alur Masuk Wajib:** Pengunjung login menggunakan **Akun Google (Google OAuth)** → diarahkan ke halaman gerbang pembayaran (*Support Gate*) → memberikan support seikhlasnya melalui **QRIS Midtrans** → seluruh modul dan video langsung terbuka **selamanya**.
3. **Nominal Bebas Tanpa Minimal:** Tidak ada batas minimal nominal pembayaran (bebas berapa pun selama lebih dari `Rp0`, dengan batas maksimum sistem `Rp100.000.000` per transaksi).
4. **Update Harian Selamanya:** Member berstatus *Lifetime Member* otomatis mendapatkan akses ke seluruh trik baru yang ditambahkan admin setiap hari tanpa biaya langganan bulanan.
5. **Support Tambahan Sukarela:** Pengguna yang sudah berstatus *Lifetime Member* tetap dapat memberikan support tambahan kapan saja melalui tombol melayang **Support Kami** di sudut kiri bawah Beranda Belajar.

---

## 2. Arsitektur Sistem & Tech Stack

| Lapisan | Teknologi | Peran Utama |
| :--- | :--- | :--- |
| **Frontend Framework** | React 19 + TypeScript + Vite 8 | SPA (Single Page Application) cepat & modular |
| **Routing** | React Router DOM v7 | Navigasi halaman `/`, `/belajar`, `/admin`, `/terms` |
| **Styling & UI** | Tailwind CSS v4 + Lucide React | Desain gelap modern (`#09090B` & `#111217`), aksen emerald (`#10B981`), tipografi Plus Jakarta Sans & JetBrains Mono |
| **State Management** | React Context (`AppContext.tsx`) | Manajemen sesi user, data kursus, progress, transaksi, feedback, dan mode preview lokal |
| **Database & Auth** | Supabase (PostgreSQL + Google OAuth + RLS) | Autentikasi Google, penyimpanan data relasional, serta keamanan akses berbasis baris (*Row Level Security*) |
| **Backend Serverless** | Vercel Serverless Functions (`/api/midtrans/*`) | Pembuatan token pembayaran Midtrans Snap dan verifikasi webhook secara aman di sisi server |
| **Payment Gateway** | Midtrans Snap (QRIS / `other_qris`) | Pembayaran QRIS lintas e-wallet & mobile banking + aktivasi otomatis lewat webhook |
| **Spreadsheet Engine** | SheetJS (`xlsx`) | Ekspor template `.xlsx`/`.csv` dan impor massal daftar trik dari Excel / Google Sheets |
| **Hosting** | Vercel (`vercel.json`) | Hosting aset statis SPA + routing endpoint `/api/*` |

### Mode Preview Lokal Otomatis
Jika variabel lingkungan `VITE_SUPABASE_URL` atau `VITE_SUPABASE_ANON_KEY` belum diatur, aplikasi otomatis masuk ke **Mode Preview Lokal**:
- Data kategori, trik, progress, transaksi, dan feedback disimpan di `localStorage`.
- Menyediakan simulasi Login Google, simulasi pembayaran QRIS instan, dan pengalih peran (*Role Switcher*: Guest / Free / Lifetime / Admin) untuk pengujian tanpa kredensial produksi.
- Begitu variabel Supabase diisi, mode live aktif otomatis.

---

## 3. Peta Halaman, Routing & Alur Pengguna

Routing SPA diatur di `src/App.tsx` (dan `vercel.json` untuk rewrite produksi):

| Route | Komponen | Akses | Fungsi Utama |
| :--- | :--- | :--- | :--- |
| `/` | `LandingPage.tsx` | Publik (Guest) | Halaman utama penjualan & daftar trik. Jika user sudah login, otomatis diarahkan ke `/belajar`. |
| `/belajar` | `LearnPage.tsx` | Wajib Login | Jika belum Lifetime/Admin tampilkan `SupportGateView`; jika sudah Lifetime/Admin tampilkan Beranda Belajar penuh. |
| `/admin` | `AdminPage.tsx` | Khusus `role === 'admin'` | Dashboard ringkasan KPI dan manajemen konten, kategori, transaksi, member, dan feedback. |
| `/terms` & `/syarat-ketentuan` | `TermsPage.tsx` | Publik | Dokumen legal Syarat & Ketentuan Layanan (7 pasal). |
| `*` | Redirect `/` | Semua | Fallback route yang tidak dikenali kembali ke halaman utama. |

### Komponen Global (Tampil Lintas Halaman)
- **`FeedbackWidget.tsx`:** Tombol melayang di **sudut kanan bawah** (disembunyikan otomatis di `/admin`) untuk mengirim **Masukan**, **Keluhan**, **Bug / Error**, atau **Lainnya**. Mendukung pengunjung anonim maupun member yang sudah login (identitas & path halaman tercatat otomatis).
- **`CheckoutModal.tsx`:** Modal pembayaran support seikhlasnya berbasis QRIS Midtrans (dipicu tombol *Support Kami* atau alur checkout lain).
- **`ToastContainer.tsx`:** Notifikasi pop-up sukses, error, dan informasi.

### Rincian Bagian di Landing Page (`/`)
1. **Navbar Sticky Minimalis:** Logo brand, menu navigasi (`Daftar Trik`, `Keunggulan`, `FAQ`), dan `UserMenu` (tombol masuk Google).
2. **Hero Section:**
   - Latar animasi **aurora hijau** bergerak dan menyala-meredup (`hero-aurora-ribbon-a`, `hero-aurora-ribbon-b`, `hero-aurora-core` di `src/index.css`).
   - Judul utama: *"Kuasai Puluhan **Trik Matematika** Cepat Tanpa Harus Baca Buku Tebal & Panjang"* (teks *Trik Matematika* berwarna hijau emerald).
   - Tombol CTA utama berbentuk kapsul (*pill*, `rounded-full`) dengan efek cahaya hijau: **`Cobain Sekarang →`** (memicu Google OAuth menuju `/belajar`).
   - Trigger gulir tanpa frame bertuliskan **`Lihat ada trik apa aja`** dengan ikon panah kecil ke bawah yang saat diklik otomatis menggulir halus (*smooth scroll*) ke section `#daftar-trik`.
3. **Daftar Trik Matematika (`#daftar-trik`):**
   - Posisi tepat di bawah Hero Section.
   - Menampilkan badge **`Update setiap hari`**, total modul & total video secara dinamis sesuai input Admin, tab filter kategori modul, dan grid kartu judul trik bernomor.
4. **Perbandingan Masalah vs Solusi (`#keunggulan`):**
   - Membandingkan *Cara Lama (Buku Tebal)* vs *Cara TrikMatematika*.
5. **FAQ Accordion (`#faq`):**
   - 5 pertanyaan umum seputar sistem Support Seikhlasnya, minimal nominal, ketersediaan preview, metode QRIS, dan akses lintas perangkat.
6. **Footer Minimalis:** Logo, deskripsi singkat, tautan Syarat & Ketentuan, dan tombol Mulai Belajar.

---

## 4. Detail Fitur Teknis Utama

### A. Pemutar Video YouTube Terlindungi (`ProtectedYoutubePlayer.tsx`)
Dirancang agar video YouTube Unlisted dapat diputar nyaman layaknya player e-course profesional sambil meminimalkan gangguan UI bawaan YouTube:
- **YouTube IFrame Player API:** Kontrol bawaan YouTube dimatikan dan interaksi langsung ke iframe diblokir (`pointer-events-none`).
- **Poster Awal Kustom:** Menampilkan thumbnail sebelum diputar sehingga judul video dan tombol *Share* / *Watch Later* awal YouTube tidak muncul.
- **Transparent Protective Shield (100%):** Lapisan transparan menutup seluruh area video untuk memblokir klik kanan serta mencegah klik ke logo/tautan YouTube. Klik tunggal untuk Play/Pause, klik ganda untuk Fullscreen.
- **Control Bar Kustom:**
  - Tombol **Play / Pause / Ulangi**.
  - **Seek Bar** + penghitung durasi (`MM:SS / MM:SS`).
  - Tombol **Mute / Unmute**.
  - Tombol **Subtitle (CC)** dengan preferensi otomatis tersimpan di `localStorage` (`tm_youtube_cc_enabled_v1`) dan memprioritaskan track Bahasa Indonesia (`id`).
  - Tombol **Fullscreen** native dengan fallback viewport fullscreen jika dijalankan di dalam iframe sandbox.
- **Pintasan Keyboard:** `Space` / `K` (Play/Pause), `F` (Fullscreen), `M` (Mute), `C` (Subtitle).

### B. Kolom Komentar & Validasi Jawaban Instan (`AnswerCommentBox.tsx` & `answerCheck.ts`)
Di bawah setiap video trik terdapat kolom input `"komen jawabanmu disini"` yang langsung memvalidasi jawaban siswa terhadap kunci jawaban yang disetel Admin:
- **Multi-Opsi Kunci Jawaban:** Admin bisa menambahkan lebih dari satu jawaban benar (disimpan dengan pemisah `|`, contoh: `10 | sepuluh`).
- **Normalisasi Cerdas:**
  - Tidak peka huruf besar/kecil (*case-insensitive*).
  - Menghapus pemisah ribuan gaya Indonesia pada bilangan bulat (mis. `2.025` → `2025`, `1.250.000` → `1250000`) tanpa merusak angka desimal (`3.14` atau `10.5`).
  - Merapikan spasi di sekitar operator matematika (`=`, `/`, `,`, `+`).
- **Boundary Matching Anti False-Positive:**
  - Jika kunci jawaban `10`, jawaban kalimat seperti `"tinggal 10"` atau `"jawabannya 10"` tetap dinilai **Benar** (bingkai hijau).
  - Namun angka parsial seperti `"100"`, `"10.5"`, atau `"-10"` tidak akan salah dinilai benar.

### C. Sistem Pembayaran QRIS Midtrans & Webhook Keamanan Tinggi
1. **`POST /api/midtrans/create-transaction` (`api/midtrans/create-transaction.ts`)**
   - Memverifikasi sesi caller via header `Authorization: Bearer <Supabase JWT>`.
   - Mencegah pembuatan transaksi atas nama user lain (cek kecocokan `userId`).
   - Memvalidasi nominal support: wajib angka valid `> 0` dan `<= Rp100.000.000`.
   - Memastikan baris `public.profiles` user sudah ada (auto-upsert menggunakan `service_role` bila belum terbuat).
   - Membuat `order_id` unik berformat `TRIK-<unix_timestamp>-<6_hex>`.
   - Mencatat transaksi awal berstatus `pending` ke tabel `public.transactions`.
   - Meminta Snap Token ke endpoint Midtrans (Sandbox / Production) dengan metode terkunci ke `enabled_payments: ['other_qris']`.
   - Dilengkapi deteksi otomatis salah konfigurasi key (mis. Anon Key masuk ke `SUPABASE_SERVICE_ROLE_KEY`, Client Key masuk ke `MIDTRANS_SERVER_KEY`, atau ketidakcocokan Sandbox vs Production).
2. **`POST /api/midtrans/webhook` (`api/midtrans/webhook.ts`)**
   - Menerima HTTP Notification dari server Midtrans.
   - Memverifikasi **SHA-512 Signature Key** (`order_id + status_code + gross_amount + MIDTRANS_SERVER_KEY`) menggunakan perbandingan *constant-time* (`api/_lib/midtransSignature.ts`).
   - Memastikan `gross_amount` dari Midtrans sama persis dengan nominal yang tercatat di database server.
   - Memetakan status Midtrans (`settlement` / `capture` accept → `paid`, `pending` → `pending`, `deny`/`cancel`/`expire`/`failure` → `failed`).
   - Jika status `paid`, otomatis memperbarui `public.profiles.is_lifetime = true` sehingga akses user langsung terbuka selamanya.

### D. Dashboard Admin (`/admin`) & Impor Massal Spreadsheet
Hanya dapat diakses oleh pengguna dengan `role === 'admin'`.
- **4 Kartu KPI Real-Time:** Total Trik Matematika, Total Kategori Modul, Total Member & Jumlah Lifetime Member, serta Total Pendapatan (dari transaksi `paid`).
- **Tab 1 — Trik Matematika (`AdminTricksTab.tsx` & `TrickSheetImportModal.tsx`):**
  - Form tambah/edit trik (Judul, Kategori + quick-create kategori baru, Link YouTube dengan validasi & pratinjau thumbnail/embed live, Multi-opsi Kunci Jawaban).
  - Fitur **Impor dari Sheet**:
    - Unduh template resmi `.xlsx` atau `.csv`.
    - Unggah file (`.xlsx`, `.xls`, `.csv`, `.tsv` via drag-and-drop) **atau** copy-paste langsung dari Google Sheets / Excel.
    - Validasi otomatis kolom wajib (`Judul Trik`, `Kategori`, `Link YouTube`) dan format URL per baris.
    - Pratinjau tabel, centang baris yang ingin diimpor, serta pembuatan kategori baru otomatis jika belum ada di database.
- **Tab 2 — Kategori Modul (`AdminCategoriesTab.tsx`):** Tambah, ubah nama, atur urutan (`sort_order`), dan hapus kategori modul.
- **Tab 3 — Transaksi & Member (`AdminTransactionsTab.tsx`):** Tabel riwayat seluruh transaksi Midtrans (Order ID, nama/email, metode, nominal, tanggal, status) dan manajemen member (aktivasi/pencabutan status Lifetime Member secara manual).
- **Tab 4 — Masukan & Keluhan (`AdminFeedbackTab.tsx`):** Kotak masuk laporan dari widget Feedback dengan filter status (`Baru`, `Ditinjau`, `Selesai`), filter kategori, ubah status langsung, dan hapus laporan.

---

## 5. Skema Database PostgreSQL & Keamanan RLS

Didefinisikan di `supabase/schema.sql` dengan data contoh awal di `supabase/seed.sql`.

### Daftar Tabel
1. **`public.profiles`** — Profil user (`id` FK `auth.users`, `email`, `full_name`, `avatar_url`, `role` [`'user' | 'admin'`], `is_lifetime`, `created_at`).
2. **`public.categories`** — Kategori modul (`id`, `name`, `slug` UNIQUE, `sort_order`, `created_at`).
3. **`public.tricks`** — Daftar video trik (`id`, `category_id` FK `categories`, `title`, `description`, `youtube_url`, `is_free`, `sort_order`, `correct_answer`, `created_at`).
4. **`public.user_progress`** — Penanda trik selesai per user (`id`, `user_id`, `trick_id`, `completed_at`, UNIQUE `(user_id, trick_id)`).
5. **`public.transactions`** — Riwayat transaksi Midtrans (`id`, `order_id` UNIQUE, `user_id`, `amount`, `payment_type`, `status` [`'pending' | 'paid' | 'failed'`], `created_at`).
6. **`public.user_feedback`** — Masukan & keluhan pengguna (`id`, `user_id` nullable, `sender_name`, `sender_email`, `category` [`'masukan' | 'keluhan' | 'bug' | 'lainnya'`], `message` min 5 karakter, `page_path`, `status` [`'new' | 'reviewed' | 'resolved'`], `created_at`).
7. **`public.app_settings`** — Tabel singleton (`id = 1`) peninggalan skema harga & countdown awal (masih dipertahankan untuk kompatibilitas skema, tidak lagi dipakai sebagai harga tetap pada model Support Seikhlasnya).

### Trigger & Fungsi Database
- **`public.handle_new_user()` + Trigger `on_auth_user_created`:** Otomatis menyalin user baru dari `auth.users` (saat login Google pertama kali) ke `public.profiles` dengan default `role = 'user'`, `is_lifetime = FALSE`.
- **`public.is_admin()` (`SECURITY DEFINER`):** Mengecek apakah `auth.uid()` memiliki `role = 'admin'` secara aman tanpa memicu rekursi RLS.

### Ringkasan Kebijakan Row Level Security (RLS)
- **`categories` & `tricks`:** Semua pengunjung dapat membaca (`SELECT`), hanya Admin yang bisa `INSERT`/`UPDATE`/`DELETE`.
- **`profiles`:** User hanya bisa membaca profil sendiri (`SELECT`) dan membuat baris profil sendiri dengan `role = 'user'` & `is_lifetime = FALSE`; perubahan `is_lifetime`/`role` hanya boleh oleh Admin atau `service_role` (webhook Midtrans).
- **`user_progress`:** User hanya bisa `SELECT`/`INSERT`/`DELETE` progress miliknya sendiri.
- **`transactions`:** User hanya bisa `SELECT` transaksi miliknya sendiri; Admin bisa `SELECT` semua; `INSERT`/`UPDATE` eksklusif oleh server Vercel via `SUPABASE_SERVICE_ROLE_KEY`.
- **`user_feedback`:** Pengunjung anonim maupun user login boleh `INSERT`; hanya Admin (atau pengirim sendiri) yang bisa `SELECT`; hanya Admin yang bisa `UPDATE`/`DELETE`.

---

## 6. Struktur Direktori Proyek

```text
.
├── api/
│   ├── _lib/
│   │   └── midtransSignature.ts      # Verifikasi SHA-512 & pemetaan status Midtrans
│   └── midtrans/
│       ├── create-transaction.ts     # Endpoint POST pembuat transaksi & Snap Token QRIS
│       └── webhook.ts                # Endpoint POST penerima notifikasi Midtrans
├── public/
│   └── assets/aistudio/              # Aset logo brand (IMG_3043_1d2314b5.png)
├── src/
│   ├── components/
│   │   ├── admin/
│   │   │   ├── AdminCategoriesTab.tsx
│   │   │   ├── AdminFeedbackTab.tsx
│   │   │   ├── AdminPricingTab.tsx   # Legacy (tidak ditampilkan di tab Admin aktif)
│   │   │   ├── AdminTransactionsTab.tsx
│   │   │   ├── AdminTricksTab.tsx
│   │   │   └── TrickSheetImportModal.tsx
│   │   ├── learn/
│   │   │   ├── AnswerCommentBox.tsx
│   │   │   ├── CourseSidebar.tsx
│   │   │   ├── PaywallCard.tsx
│   │   │   ├── ProtectedYoutubePlayer.tsx
│   │   │   └── SupportGateView.tsx
│   │   ├── BrandLogo.tsx
│   │   ├── CheckoutModal.tsx
│   │   ├── DiscountCountdown.tsx
│   │   ├── FeedbackWidget.tsx
│   │   ├── GoogleIcon.tsx
│   │   ├── SupportAmountInput.tsx
│   │   ├── ToastContainer.tsx
│   │   └── UserMenu.tsx
│   ├── context/
│   │   └── AppContext.tsx            # Global state, auth, CRUD Supabase & fallback lokal
│   ├── data/                         # Data contoh awal untuk mode preview lokal
│   ├── lib/
│   │   ├── config.ts                 # Pembacaan & sanitasi env var Vite
│   │   ├── midtrans.ts               # Loader Midtrans Snap.js & pemanggil API transaksi
│   │   └── supabase.ts               # Inisialisasi client Supabase
│   ├── pages/
│   │   ├── AdminPage.tsx
│   │   ├── LandingPage.tsx
│   │   ├── LearnPage.tsx
│   │   └── TermsPage.tsx
│   ├── types/
│   │   └── index.ts                  # Definisi tipe TypeScript utama
│   ├── utils/
│   │   ├── answerCheck.ts (+ test)   # Logika validasi jawaban komentar
│   │   ├── course.ts (+ test)        # Pengurutan, filter, akses trik, KPI & format Rupiah
│   │   ├── pricing.ts (+ test)       # Utilitas kalkulasi harga/diskon
│   │   ├── sheetImport.ts (+ test)   # Parser Excel/CSV/Clipboard & pembuat template
│   │   └── youtube.ts (+ test)       # Parser Video ID, URL embed & thumbnail YouTube
│   ├── App.tsx
│   ├── index.css                     # Tailwind v4 + animasi aurora hero & glow button
│   └── main.tsx
├── supabase/
│   ├── schema.sql                    # DDL tabel, indeks, trigger, RLS & GRANT
│   └── seed.sql                      # Data modul & trik awal
├── index.html                        # Entry HTML + metadata SEO / OpenGraph / Twitter
├── metadata.json                     # Identitas & deskripsi aplikasi
├── package.json
├── vercel.json                       # Rewrite SPA & rute /api/*
└── vite.config.ts
```

---

## 7. Konfigurasi Environment Variables & Panduan Deployment

### Environment Variables (`.env.example`)

| Variabel | Sisi | Wajib (Live) | Keterangan |
| :--- | :--- | :---: | :--- |
| `VITE_SUPABASE_URL` | Client & Server | Ya | Project URL dari Supabase → *Project Settings → API* |
| `VITE_SUPABASE_ANON_KEY` | Client | Ya | Anon / Publishable key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Ya | Secret Service Role key Supabase (JANGAN pakai prefix `VITE_`) |
| `VITE_MIDTRANS_CLIENT_KEY` | Client | Ya | Client Key Midtrans (*Settings → Access Keys*) |
| `MIDTRANS_SERVER_KEY` | **Server-only** | Ya | Server Key Midtrans (JANGAN pakai prefix `VITE_`) |
| `VITE_MIDTRANS_IS_PRODUCTION` | Client & Server | Ya | `true` untuk Production, `false` untuk Sandbox (harus cocok dengan jenis Server Key) |
| `VITE_LIFETIME_PRICE` | Client | Opsional | Nilai fallback historis (tidak menentukan harga bayar di sistem Support Seikhlasnya) |
| `VITE_ORIGINAL_PRICE` | Client | Opsional | Nilai fallback historis |

### Ringkasan Langkah Deploy ke Production (Vercel)
1. **Supabase Database:** Jalankan `supabase/schema.sql` (dan opsional `supabase/seed.sql`) di *Supabase SQL Editor*.
2. **Google OAuth:**
   - Buat *OAuth Client ID (Web Application)* di Google Cloud Console dengan Authorized Redirect URI: `https://<PROJECT-REF>.supabase.co/auth/v1/callback`.
   - Aktifkan provider Google di Supabase *Authentication → Providers → Google*.
   - Atur *Site URL* ke `https://trikmatematika.vercel.app` dan tambahkan Redirect URL `https://trikmatematika.vercel.app/belajar`.
3. **Set Akun Admin:** Setelah login pertama kali memakai akun Google pemilik, jalankan di SQL Editor Supabase:
   ```sql
   UPDATE public.profiles
   SET role = 'admin', is_lifetime = true
   WHERE email = 'email-admin@gmail.com';
   ```
4. **Midtrans QRIS:**
   - Pastikan metode pembayaran **QRIS** aktif di Dashboard Midtrans.
   - Atur **Payment Notification URL** di *Settings → Configuration* ke:
     `https://trikmatematika.vercel.app/api/midtrans/webhook`
5. **Vercel Deploy:** Hubungkan repo GitHub (Preset: **Vite**), isi seluruh Environment Variables di atas, lalu klik **Deploy**.

---

## 8. Skrip Development & Pengujian

| Perintah | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server pengembangan Vite di port `3000` (`0.0.0.0`) |
| `npm run build` | Mem-build bundle produksi ke folder `dist/` |
| `npm run preview` | Menjalankan pratinjau hasil build produksi secara lokal |
| `npm run lint` | Pengecekan tipe TypeScript penuh (`tsc --noEmit`) |
| `npm run clean` | Menghapus direktori hasil build `dist` |

### Unit Test Tersedia
Aplikasi dilengkapi unit test berbasis Node/TSX untuk logika inti di `src/utils/`:
- `src/utils/course.test.ts` — Pengujian hak akses `canAccessTrick`, pengurutan modul/trik, filter, dan perhitungan KPI Admin.
- `src/utils/answerCheck.test.ts` — Pengujian normalisasi jawaban, titik ribuan, multi-opsi `|`, dan boundary matching.
- `src/utils/youtube.test.ts` — Pengujian ekstraksi ID YouTube (`watch`, `youtu.be`, `shorts`, `embed`).
- `src/utils/sheetImport.test.ts` — Pengujian parser tabel Excel/CSV/Clipboard & validasi baris impor.
- `src/utils/pricing.test.ts` — Pengujian utilitas format & kalkulasi harga.

---

## 9. Catatan Operasional & Rekomendasi Pengembangan

- **Cache Link Preview (OpenGraph):** Metadata di `index.html` (`description`, `og:description`, `twitter:description`) sudah disinkronkan ke model *Support Seikhlasnya, Akses Selamanya*. Setelah deploy ulang, aplikasi chat seperti WhatsApp/Telegram mungkin menyimpan cache preview lama sementara sebelum ter-refresh.
- **Hosting Video:** Saat ini menggunakan **YouTube Unlisted** (gratis, cepat, tanpa batas bandwidth, dan dibungkus *ProtectedYoutubePlayer*). Jika di masa depan dibutuhkan proteksi domain tingkat lanjut tanpa ketergantungan YouTube, disarankan bermigrasi ke layanan video hosting khusus seperti **Bunny Stream** atau **Cloudflare Stream** (Google Drive tidak disarankan karena batas kuota *playback* harian & kendala cookie Safari iOS).
- **Kebersihan Kode Historis:** Beberapa komponen/kolom dari model harga lama (`AdminPricingTab.tsx`, `DiscountCountdown.tsx`, tabel `app_settings`, dan toggle `is_free` di form Admin Trik) masih tersimpan agar migrasi database aman tanpa *breaking change*, dan dapat dibersihkan kapan saja jika sudah tidak diperlukan.

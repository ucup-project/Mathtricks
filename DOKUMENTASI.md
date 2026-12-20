# Dokumentasi Produksi — MathTricks

**Model Akses:** Pay-What-You-Want Lifetime Access (USD, minimal $1)  
**Database:** MongoDB Atlas (kosong bersih tanpa data demo)  
**Autentikasi:** Email & Password (`scrypt` + JWT) + Google OAuth 2.0 (opsional)  
**Pembayaran:** Dodo Payments (USD — Kartu Kredit/Debit, Apple Pay, Google Pay, & metode global)

---

## 1. Arsitektur Produksi

- **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4
- **Backend:** Express (`server.ts`, dijalankan produksi via `npm run build` lalu `npm start` / `node server.ts`)
- **Database:** MongoDB Atlas (`users`, `categories`, `tricks`, `user_progress`, `transactions`, `user_feedback`, `app_settings`) — indeks dibuat otomatis saat server pertama kali terhubung tanpa memasukkan data demo.
- **Health Check:** `GET /api/health`

---

## 2. Environment Variables Produksi (`.env.example`)

| Variabel | Sisi | Wajib | Keterangan |
| :--- | :--- | :---: | :--- |
| `MONGODB_URI` | Server | Ya | Connection string MongoDB Atlas (`mongodb+srv://...`) |
| `MONGODB_DB_NAME` | Server | Opsional | Nama database (default: `mathtricks`) |
| `JWT_SECRET` | Server | Ya | Kunci acak minimal 32 karakter untuk signing sesi JWT |
| `ADMIN_EMAIL` | Server | Ya | Email admin (pisahkan koma jika lebih dari satu) |
| `APP_URL` | Server | Ya | URL domain produksi (mis. `https://domain-anda.com`) |
| `DODO_PAYMENTS_API_KEY` | Server | Ya | API Key Dodo Payments (`live_mode` untuk produksi) |
| `DODO_PAYMENTS_PRODUCT_ID` | Server | Ya | Product ID (`pdt_...`) dengan Pay-What-You-Want aktif |
| `DODO_PAYMENTS_WEBHOOK_SECRET` | Server | Ya | Signing secret webhook (`whsec_...`) |
| `DODO_PAYMENTS_ENVIRONMENT` | Server | Ya | `live_mode` untuk produksi (`test_mode` untuk uji coba) |
| `GOOGLE_CLIENT_ID` | Server | Opsional | OAuth Web Client ID dari Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Server | Opsional | OAuth Web Client Secret dari Google Cloud Console |
| `VITE_META_PIXEL_ID` | Client | Opsional | Meta Pixel ID untuk analitik iklan |
| `VITE_TIKTOK_PIXEL_ID` | Client | Opsional | TikTok Pixel ID untuk analitik iklan |

---

## 3. Langkah Awal Setelah Deploy

1. Pastikan seluruh environment variables produksi di atas sudah diisi.
2. Buka halaman utama, klik **Sign In / Up** → daftar menggunakan email yang tercantum di `ADMIN_EMAIL` (atau login Google jika sudah dikonfigurasi).
3. Buka `/admin` untuk membuat kategori modul dan menambahkan trik matematika (satu per satu atau impor massal lewat Excel/CSV/Google Sheets).
4. Pastikan webhook Dodo Payments mengarah ke `<APP_URL>/api/dodo/webhook` dengan event `payment.succeeded`, `payment.failed`, `payment.cancelled`, dan `refund.succeeded`.

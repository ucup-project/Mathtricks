# MathTricks

Modern dark-themed short-video math learning platform built with **React + Vite + Express**, **MongoDB Atlas**, built-in **Email/Password + Google OAuth** authentication, and **Dodo Payments (USD)** pay-what-you-want Lifetime Access checkout.

## Production Deployment Checklist

### 1. MongoDB Atlas
1. Create a cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas) (M0 free tier or higher).
2. In **Database Access**, create a database user with Read/Write permissions.
3. In **Network Access**, allow your deployment server IP (or `0.0.0.0/0` for cloud deployments).
4. Set `MONGODB_URI` to your SRV connection string (`mongodb+srv://...`) and `MONGODB_DB_NAME=mathtricks`.
5. Collections and unique indexes are initialized automatically on first boot with a clean, empty catalog (no demo data).

### 2. Authentication & Admin Access
- Set `JWT_SECRET` to a strong random secret (at least 32 characters).
- Set `ADMIN_EMAIL` to your admin email address (comma-separated for multiple admins). Signing up or signing in with that email automatically grants `/admin` dashboard access so you can create categories and add/import math tricks.
- Set `APP_URL` to your production URL (e.g., `https://yourdomain.com`).
- **Optional Google Sign-In:**
  1. Create an **OAuth 2.0 Web Client ID** in [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
  2. Add `<APP_URL>/auth/callback` to **Authorized redirect URIs**.
  3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

### 3. Dodo Payments (USD)
1. Create a One-Time product in [Dodo Payments](https://app.dodopayments.com) with **Pay What You Want** enabled ($1 USD minimum) and copy its Product ID (`pdt_...`).
2. Create an API key in **Developer → API Keys** (`live_mode` for production).
3. Configure a webhook in **Developer → Webhooks** pointing to `<APP_URL>/api/dodo/webhook` subscribed to `payment.succeeded`, `payment.failed`, `payment.cancelled`, and `refund.succeeded`, then copy the signing secret (`whsec_...`).
4. Set `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_PRODUCT_ID`, `DODO_PAYMENTS_WEBHOOK_SECRET`, and `DODO_PAYMENTS_ENVIRONMENT=live_mode`.

## Scripts
- `npm run dev` — Run full-stack Express + Vite dev server on port 3000
- `npm run build` — Build production frontend bundle into `dist/`
- `npm start` — Run production Express server (`node server.ts`) serving `dist/` and `/api/*`
- `npm run lint` — Run TypeScript type check

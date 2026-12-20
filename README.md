# MathTricks

Modern dark-themed short-video math learning platform built with **React + Vite + Express**, **MongoDB Atlas**, built-in **Email/Password + Google OAuth** authentication, and **Dodo Payments (USD)** pay-what-you-want Lifetime Access checkout.

> **Automatic Local Preview Mode:** If `MONGODB_URI` is not yet configured, MathTricks automatically runs in Local Preview Mode using seed data + `localStorage` (including role switching between Guest / Free / Lifetime / Admin and simulated checkout). As soon as `MONGODB_URI` is configured, live MongoDB persistence, server-side authentication, and Dodo Payments checkout activate automatically.

## Setup Guide

### 1. MongoDB Atlas (Free Tier M0)
1. Create a free account at [mongodb.com/atlas](https://www.mongodb.com/atlas) and provision a free **M0** cluster.
2. In **Database Access**, create a database user with Read/Write permissions.
3. In **Network Access**, allow your server IP (or `0.0.0.0/0` for serverless/cloud deployments).
4. Copy your SRV connection string (`mongodb+srv://...`) into `MONGODB_URI`.
5. Set `MONGODB_DB_NAME=mathtricks` (you can host multiple apps in the same free M0 cluster using different database names).
6. Collections (`users`, `categories`, `tricks`, `user_progress`, `transactions`, `user_feedback`, `app_settings`), indexes, and starter math tricks are initialized automatically on first boot.

### 2. Authentication & Admin Account
- Set `JWT_SECRET` to a strong random string (at least 32 characters).
- Set `ADMIN_EMAIL` to your admin email address (comma-separated for multiple admins). Signing up or signing in with that email grants Admin Dashboard (`/admin`) access automatically.
- **Optional Google Sign-In:**
  1. Create an **OAuth 2.0 Web Client ID** in [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
  2. Add `<YOUR_APP_URL>/auth/callback` to **Authorized redirect URIs**.
  3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in your environment secrets.

### 3. Dodo Payments (USD Payments + Indonesian Bank Payouts)
1. Create a One-Time product in [Dodo Payments](https://app.dodopayments.com) with **Pay What You Want** enabled ($1 USD minimum) and copy its Product ID (`pdt_...`).
2. Create an API key in **Developer → API Keys** (`test_mode` while testing, `live_mode` after verification).
3. Add a webhook in **Developer → Webhooks** pointing to `<YOUR_APP_URL>/api/dodo/webhook` subscribed to `payment.succeeded`, `payment.failed`, `payment.cancelled`, and `refund.succeeded`, then copy the signing secret (`whsec_...`).
4. Set `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_PRODUCT_ID`, `DODO_PAYMENTS_WEBHOOK_SECRET`, and `DODO_PAYMENTS_ENVIRONMENT` (`test_mode` or `live_mode`).

## Scripts
- `npm run dev` — Run full-stack Express + Vite dev server on port 3000
- `npm run build` — Build frontend bundle into `dist/`
- `npm start` — Run production Express server serving `dist/` and `/api/*`
- `npm run lint` — Run TypeScript type check

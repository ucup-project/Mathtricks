import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import {
  getDodoApiBaseUrl,
  resolveDodoPaymentStatus,
  verifyDodoWebhookSignature,
} from '../api/_lib/dodoSignature.ts';
import { verifySessionToken } from './auth.ts';
import { getCollections, isMongoConfigured } from './db.ts';
import { SESSION_COOKIE_NAME } from './oauth.ts';

interface CreateCheckoutBody {
  amount?: number;
  returnUrl?: string;
  utmSource?: string;
  utmCampaign?: string;
  utmContent?: string;
  referrerId?: string;
}

const MIN_USD_AMOUNT = 1;
const MAX_USD_AMOUNT = 10_000;

function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

function getBaseUrl(req: { headers?: Record<string, string | string[] | undefined> }): string {
  const originHeader = req.headers?.['origin'];
  if (typeof originHeader === 'string' && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, '');
  }
  const hostHeader = req.headers?.['x-forwarded-host'] || req.headers?.['host'];
  const protoHeader = req.headers?.['x-forwarded-proto'] || 'https';
  const rawHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  const rawProto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader;
  const host = rawHost ? rawHost.split(',')[0].trim() : '';
  const proto = rawProto ? rawProto.split(',')[0].trim() : 'https';
  if (host && !host.startsWith('0.0.0.0')) {
    return `${proto}://${host}`.replace(/\/+$/, '');
  }
  const appUrl = (process.env['APP_URL'] || '').trim();
  if (
    appUrl &&
    /^https?:\/\//i.test(appUrl) &&
    !appUrl.toUpperCase().includes('ISI-DOMAIN') &&
    !appUrl.toUpperCase().includes('YOUR_')
  ) {
    return appUrl.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

function sanitizeReturnUrl(rawUrl: string | undefined, fallbackOrigin: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return `${fallbackOrigin}/learn`;
  }
  try {
    const parsed = new URL(rawUrl, fallbackOrigin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `${fallbackOrigin}/learn`;
    }
    if (parsed.origin !== new URL(fallbackOrigin).origin) {
      return `${fallbackOrigin}/learn`;
    }
    return parsed.toString();
  } catch {
    return `${fallbackOrigin}/learn`;
  }
}

function appendQueryParam(urlStr: string, key: string, value: string): string {
  const url = new URL(urlStr);
  url.searchParams.set(key, value);
  return url.toString();
}

function extractTokenFromReq(req: {
  headers?: Record<string, string | string[] | undefined>;
  cookies?: Record<string, string | undefined>;
}): string {
  const authHeader = req.headers?.['authorization'];
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  const rawCookie = req.headers?.['cookie'];
  if (typeof rawCookie === 'string') {
    const match = rawCookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));
    if (match) {
      return decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
    }
  }
  return '';
}

function getHeaderValue(
  headers: Record<string, string | string[] | undefined> | undefined,
  key: string
): string {
  const val = headers?.[key] ?? headers?.[key.toLowerCase()];
  if (Array.isArray(val)) return val[0] || '';
  return typeof val === 'string' ? val : '';
}

async function readRawBody(req: any): Promise<string> {
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString('utf8');
  if (typeof req.body === 'string') return req.body;

  if (typeof req.on === 'function' && !req.readableEnded) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
    }
    if (chunks.length > 0) {
      return Buffer.concat(chunks).toString('utf8');
    }
  }

  if (req.body && typeof req.body === 'object') {
    return JSON.stringify(req.body);
  }
  return '';
}

export async function handleCreateDodoCheckout(req: Request | any, res: Response | any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const dodoApiKey = (process.env['DODO_PAYMENTS_API_KEY'] || '').trim();
  const productId = (process.env['DODO_PAYMENTS_PRODUCT_ID'] || '').trim();
  const envOverride = (process.env['DODO_PAYMENTS_ENVIRONMENT'] || '').trim();

  if (!isMongoConfigured() || !dodoApiKey || !productId) {
    return res.status(500).json({
      error:
        'Server configuration incomplete. Ensure MONGODB_URI, DODO_PAYMENTS_API_KEY, and DODO_PAYMENTS_PRODUCT_ID are set.',
    });
  }

  const token = extractTokenFromReq(req);
  const session = verifySessionToken(token);
  if (!session) {
    return res.status(401).json({ error: 'Authentication required. Please sign in first.' });
  }

  let body: CreateCheckoutBody = {};
  try {
    body = (
      typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    ) as CreateCheckoutBody;
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const cols = await getCollections();
  const userDoc = await cols.users.findOne({ id: session.sub });
  if (!userDoc) {
    return res.status(401).json({ error: 'User account not found. Please sign in again.' });
  }

  const rawAmount = Number(body.amount);
  let usdAmount = roundUsd(Number.isFinite(rawAmount) ? rawAmount : 0);

  if (!usdAmount || usdAmount < MIN_USD_AMOUNT) {
    const settingsDoc = await cols.appSettings.findOne({ id: 'default' });
    const fallbackPrice = Number(
      settingsDoc?.sale_price ?? process.env['VITE_LIFETIME_PRICE'] ?? 9
    );
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      usdAmount = roundUsd(Math.max(MIN_USD_AMOUNT, fallbackPrice));
    } else {
      return res.status(400).json({
        error: `Minimum support amount is $${MIN_USD_AMOUNT.toFixed(2)} USD.`,
      });
    }
  }

  if (usdAmount > MAX_USD_AMOUNT) {
    return res.status(400).json({
      error: `Maximum support amount per transaction is $${MAX_USD_AMOUNT.toLocaleString('en-US')} USD.`,
    });
  }

  const unitAmountCents = Math.round(usdAmount * 100);
  const orderId = `MT-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const safeStr = (val: unknown) =>
    typeof val === 'string' ? val.trim().slice(0, 120) || null : null;

  await cols.transactions.insertOne({
    id: crypto.randomUUID(),
    user_id: userDoc.id,
    order_id: orderId,
    amount: usdAmount,
    status: 'pending',
    payment_type: 'dodopayments',
    utm_source: safeStr(body.utmSource),
    utm_campaign: safeStr(body.utmCampaign),
    utm_content: safeStr(body.utmContent),
    referrer_id: safeStr(body.referrerId),
    created_at: new Date().toISOString(),
  });

  const baseOrigin = getBaseUrl(req);
  const safeReturnUrl = sanitizeReturnUrl(body.returnUrl, baseOrigin);
  const successUrl = appendQueryParam(
    appendQueryParam(safeReturnUrl, 'checkout', 'success'),
    'order_id',
    orderId
  );

  const dodoBaseUrl = getDodoApiBaseUrl(dodoApiKey, envOverride);
  const checkoutPayload = {
    product_cart: [
      {
        product_id: productId,
        quantity: 1,
        amount: unitAmountCents,
      },
    ],
    customer: {
      email: userDoc.email || undefined,
      name: userDoc.full_name || undefined,
    },
    metadata: {
      order_id: orderId,
      user_id: userDoc.id,
      amount_usd: usdAmount.toFixed(2),
    },
    return_url: successUrl,
  };

  try {
    const dodoResponse = await fetch(`${dodoBaseUrl}/checkouts`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dodoApiKey}`,
      },
      body: JSON.stringify(checkoutPayload),
    });

    const dodoData = (await dodoResponse.json().catch(() => ({}))) as {
      session_id?: string;
      checkout_url?: string;
      message?: string;
      error?: string;
    };

    const checkoutUrl = dodoData.checkout_url;
    const checkoutId = dodoData.session_id;

    if (!dodoResponse.ok || !checkoutUrl) {
      await cols.transactions.updateOne({ order_id: orderId }, { $set: { status: 'failed' } });
      return res.status(502).json({
        error:
          dodoData.message ||
          dodoData.error ||
          'Unable to create Dodo Payments checkout session.',
      });
    }

    if (checkoutId) {
      await cols.transactions.updateOne(
        { order_id: orderId },
        { $set: { checkout_id: checkoutId } }
      );
    }

    return res.status(200).json({
      checkoutUrl,
      checkoutId: checkoutId || orderId,
      orderId,
      amount: usdAmount,
      currency: 'USD',
    });
  } catch (err) {
    await cols.transactions.updateOne({ order_id: orderId }, { $set: { status: 'failed' } });
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Network error connecting to Dodo Payments.',
    });
  }
}

export async function handleDodoWebhook(req: Request | any, res: Response | any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const webhookSecret = (process.env['DODO_PAYMENTS_WEBHOOK_SECRET'] || '').trim();
  if (!isMongoConfigured() || !webhookSecret) {
    return res.status(500).json({
      error: 'MongoDB or DODO_PAYMENTS_WEBHOOK_SECRET environment variables are not configured.',
    });
  }

  const rawBody = await readRawBody(req);
  const webhookId = getHeaderValue(req.headers, 'webhook-id');
  const webhookTimestamp = getHeaderValue(req.headers, 'webhook-timestamp');
  const webhookSignature = getHeaderValue(req.headers, 'webhook-signature');

  if (
    !verifyDodoWebhookSignature({
      webhookId,
      webhookTimestamp,
      webhookSignature,
      rawPayload: rawBody,
      webhookSecret,
    })
  ) {
    return res.status(401).json({ error: 'Invalid Dodo Payments webhook signature.' });
  }

  let event: {
    type?: string;
    data?: {
      payment_id?: string;
      status?: string;
      total_amount?: number;
      settlement_amount?: number;
      payment_method?: string;
      metadata?: Record<string, string>;
    };
  };

  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: 'Invalid JSON webhook payload.' });
  }

  const eventType = event.type || '';
  const data = event.data;
  if (!data) {
    return res.status(200).json({ received: true, ignored: true });
  }

  const orderId = data.metadata?.['order_id'] || '';
  if (!orderId || typeof orderId !== 'string') {
    return res.status(200).json({ received: true, ignored: 'missing_order_id' });
  }

  const nextStatus = resolveDodoPaymentStatus(eventType, data.status);
  const cols = await getCollections();
  const existingTx = await cols.transactions.findOne({ order_id: orderId });
  if (!existingTx) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  // Idempotency guard for duplicate Standard Webhooks deliveries
  if (
    webhookId &&
    (existingTx as unknown as { last_webhook_id?: string }).last_webhook_id === webhookId
  ) {
    return res.status(200).json({ received: true, duplicate: true, orderId });
  }

  if (nextStatus === 'paid') {
    const expectedCents = Math.round(Number(existingTx.amount) * 100);
    const paidCents =
      typeof data.settlement_amount === 'number'
        ? data.settlement_amount
        : typeof data.total_amount === 'number'
          ? data.total_amount
          : null;

    if (paidCents !== null && paidCents < expectedCents) {
      return res.status(400).json({
        error: `Amount mismatch: expected at least ${expectedCents} USD cents, received ${paidCents} cents.`,
      });
    }
  }

  const updateFields: Record<string, unknown> = {
    status: nextStatus,
    payment_type:
      typeof data.payment_method === 'string' && data.payment_method.trim()
        ? data.payment_method.trim().toLowerCase()
        : 'dodopayments',
    last_webhook_id: webhookId || null,
  };
  if (nextStatus === 'paid') {
    updateFields['paid_at'] = new Date().toISOString();
  }

  await cols.transactions.updateOne({ id: existingTx.id }, { $set: updateFields });

  if (nextStatus === 'paid') {
    await cols.users.updateOne(
      { id: existingTx.user_id },
      { $set: { is_lifetime: true, updated_at: new Date().toISOString() } }
    );
  }

  return res.status(200).json({
    received: true,
    orderId,
    status: nextStatus,
  });
}

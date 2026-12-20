import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import {
  resolveLemonSqueezyPaymentStatus,
  verifyLemonSqueezySignature,
} from '../api/_lib/lemonSqueezySignature';
import { verifySessionToken } from './auth';
import { getCollections, isMongoConfigured } from './db';
import { SESSION_COOKIE_NAME } from './oauth';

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
  const appUrl = (process.env['APP_URL'] || '').trim();
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return appUrl.replace(/\/+$/, '');
  }
  const originHeader = req.headers?.['origin'];
  if (typeof originHeader === 'string' && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, '');
  }
  const hostHeader = req.headers?.['x-forwarded-host'] || req.headers?.['host'];
  const protoHeader = req.headers?.['x-forwarded-proto'] || 'https';
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  const proto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader;
  if (host) {
    return `${proto}://${host}`.replace(/\/+$/, '');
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

export async function handleCreateLemonSqueezyCheckout(req: Request | any, res: Response | any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const lemonApiKey = (process.env['LEMON_SQUEEZY_API_KEY'] || '').trim();
  const storeId = (
    process.env['LEMON_SQUEEZY_STORE_ID'] ||
    process.env['VITE_LEMON_SQUEEZY_STORE_ID'] ||
    ''
  ).trim();
  const variantId = (process.env['LEMON_SQUEEZY_VARIANT_ID'] || '').trim();

  if (!isMongoConfigured() || !lemonApiKey || !storeId || !variantId) {
    return res.status(500).json({
      error:
        'Server configuration incomplete. Ensure MONGODB_URI, LEMON_SQUEEZY_API_KEY, VITE_LEMON_SQUEEZY_STORE_ID, and LEMON_SQUEEZY_VARIANT_ID are set.',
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
    const fallbackPrice = Number(settingsDoc?.sale_price ?? process.env['VITE_LIFETIME_PRICE'] ?? 9);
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
  const isRepeatSupport = Boolean(userDoc.is_lifetime);

  const safeStr = (val: unknown) => (typeof val === 'string' ? val.trim().slice(0, 120) || null : null);

  await cols.transactions.insertOne({
    id: crypto.randomUUID(),
    user_id: userDoc.id,
    order_id: orderId,
    amount: usdAmount,
    status: 'pending',
    payment_type: 'lemonsqueezy',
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

  const checkoutPayload = {
    data: {
      type: 'checkouts',
      attributes: {
        custom_price: unitAmountCents,
        product_options: {
          name: isRepeatSupport ? 'MathTricks Creator Support' : 'MathTricks Lifetime Access',
          description: isRepeatSupport
            ? 'Voluntary USD support to help fund new daily MathTricks video lessons.'
            : 'One-time Pay-What-You-Want support for lifetime access to all MathTricks video lessons.',
          redirect_url: successUrl,
          receipt_button_text: 'Open MathTricks',
          receipt_link_url: successUrl,
          enabled_variants: [Number(variantId)],
        },
        checkout_options: {
          embed: false,
          media: false,
          logo: true,
          desc: true,
          discount: false,
          dark: true,
          subscription_preview: false,
        },
        checkout_data: {
          email: userDoc.email || undefined,
          name: userDoc.full_name || undefined,
          custom: {
            order_id: orderId,
            user_id: userDoc.id,
            amount_usd: usdAmount.toFixed(2),
          },
        },
      },
      relationships: {
        store: {
          data: {
            type: 'stores',
            id: String(storeId),
          },
        },
        variant: {
          data: {
            type: 'variants',
            id: String(variantId),
          },
        },
      },
    },
  };

  try {
    const lsResponse = await fetch('https://api.lemonsqueezy.com/v1/checkouts', {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
        Authorization: `Bearer ${lemonApiKey}`,
      },
      body: JSON.stringify(checkoutPayload),
    });

    const lsData = (await lsResponse.json()) as {
      data?: {
        id?: string;
        attributes?: {
          url?: string;
        };
      };
      errors?: Array<{ detail?: string; title?: string }>;
    };

    const checkoutUrl = lsData.data?.attributes?.url;
    const checkoutId = lsData.data?.id;

    if (!lsResponse.ok || !checkoutUrl || !checkoutId) {
      await cols.transactions.updateOne({ order_id: orderId }, { $set: { status: 'failed' } });
      const apiErr = lsData.errors?.[0]?.detail || lsData.errors?.[0]?.title;
      return res.status(502).json({
        error: apiErr || 'Unable to create Lemon Squeezy checkout session.',
      });
    }

    await cols.transactions.updateOne(
      { order_id: orderId },
      { $set: { checkout_id: checkoutId } }
    );

    return res.status(200).json({
      checkoutUrl,
      checkoutId,
      orderId,
      amount: usdAmount,
      currency: 'USD',
    });
  } catch (err) {
    await cols.transactions.updateOne({ order_id: orderId }, { $set: { status: 'failed' } });
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Network error connecting to Lemon Squeezy.',
    });
  }
}

export async function handleLemonSqueezyWebhook(req: Request | any, res: Response | any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const webhookSecret = (process.env['LEMON_SQUEEZY_WEBHOOK_SECRET'] || '').trim();
  if (!isMongoConfigured() || !webhookSecret) {
    return res
      .status(500)
      .json({ error: 'MongoDB or Lemon Squeezy webhook environment variables are not configured.' });
  }

  const rawBody = await readRawBody(req);
  const sigHeader = req.headers?.['x-signature'];
  const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;

  if (!rawBody || !signature || !verifyLemonSqueezySignature(rawBody, signature, webhookSecret)) {
    return res.status(400).json({ error: 'Invalid Lemon Squeezy webhook signature.' });
  }

  let event: {
    meta?: {
      event_name?: string;
      custom_data?: Record<string, string>;
    };
    data?: {
      id?: string;
      attributes?: {
        status?: string;
        subtotal_usd?: number;
        total_usd?: number;
        currency?: string;
        refunded?: boolean;
      };
    };
  };

  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: 'Invalid JSON webhook payload.' });
  }

  const eventHeader = req.headers?.['x-event-name'];
  const headerEventName = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;
  const eventName = event.meta?.event_name || headerEventName || '';
  const attributes = event.data?.attributes;

  if (!attributes) {
    return res.status(200).json({ received: true, ignored: true });
  }

  const orderId = event.meta?.custom_data?.['order_id'] || '';
  if (!orderId || typeof orderId !== 'string') {
    return res.status(200).json({ received: true, ignored: 'missing_order_id' });
  }

  const nextStatus = resolveLemonSqueezyPaymentStatus(
    eventName,
    attributes.refunded ? 'refunded' : attributes.status
  );

  const cols = await getCollections();
  const existingTx = await cols.transactions.findOne({ order_id: orderId });
  if (!existingTx) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  if (nextStatus === 'paid') {
    const expectedCents = Math.round(Number(existingTx.amount) * 100);
    const paidCents =
      typeof attributes.subtotal_usd === 'number'
        ? attributes.subtotal_usd
        : typeof attributes.total_usd === 'number'
          ? attributes.total_usd
          : null;

    if (paidCents !== null && paidCents < expectedCents) {
      return res.status(400).json({
        error: `Amount mismatch: expected at least ${expectedCents} USD cents, received ${paidCents} cents.`,
      });
    }
  }

  const updateFields: Record<string, unknown> = {
    status: nextStatus,
    payment_type: 'lemonsqueezy',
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

import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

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
  const originHeader = req.headers?.origin;
  if (typeof originHeader === 'string' && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, '');
  }
  const hostHeader = req.headers?.['x-forwarded-host'] || req.headers?.host;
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

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

  if (!supabaseUrl || !serviceRoleKey || !stripeSecretKey) {
    return res.status(500).json({
      error:
        'Server configuration incomplete. Ensure VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and STRIPE_SECRET_KEY are set.',
    });
  }

  const authHeader = req.headers?.authorization || '';
  const jwt = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!jwt) {
    return res.status(401).json({ error: 'Authentication required. Please sign in first.' });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(jwt);
  if (userError || !userData?.user) {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }

  const user = userData.user;
  const body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}) as CreateCheckoutBody;

  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('full_name, email, is_lifetime')
    .eq('id', user.id)
    .maybeSingle();

  const rawAmount = Number(body.amount);
  let usdAmount = roundUsd(Number.isFinite(rawAmount) ? rawAmount : 0);

  if (!usdAmount || usdAmount < MIN_USD_AMOUNT) {
    // Fallback to configured app_settings sale price if not specified
    const { data: settings } = await supabaseAdmin
      .from('app_settings')
      .select('sale_price, original_price')
      .eq('id', 1)
      .maybeSingle();

    const fallbackPrice = Number(settings?.sale_price ?? process.env.VITE_LIFETIME_PRICE ?? 9);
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
  const isRepeatSupport = Boolean(profile?.is_lifetime);

  const { error: insertError } = await supabaseAdmin.from('transactions').insert({
    user_id: user.id,
    order_id: orderId,
    amount: usdAmount,
    status: 'pending',
    payment_type: 'card',
    utm_source: body.utmSource ?? null,
    utm_campaign: body.utmCampaign ?? null,
    utm_content: body.utmContent ?? null,
    referrer_id: body.referrerId ?? null,
  });

  if (insertError) {
    return res.status(500).json({ error: 'Failed to create pending order record.' });
  }

  const baseOrigin = getBaseUrl(req);
  const safeReturnUrl = sanitizeReturnUrl(body.returnUrl, baseOrigin);
  const successUrl = appendQueryParam(
    appendQueryParam(safeReturnUrl, 'checkout', 'success'),
    'order_id',
    orderId,
  );
  const cancelUrl = appendQueryParam(safeReturnUrl, 'checkout', 'cancelled');

  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('success_url', successUrl);
  params.set('cancel_url', cancelUrl);
  params.set('client_reference_id', orderId);
  if (user.email || profile?.email) {
    params.set('customer_email', user.email || profile?.email || '');
  }
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', 'usd');
  params.set('line_items[0][price_data][unit_amount]', String(unitAmountCents));
  params.set(
    'line_items[0][price_data][product_data][name]',
    isRepeatSupport ? 'MathTricks Creator Support' : 'MathTricks Lifetime Access',
  );
  params.set(
    'line_items[0][price_data][product_data][description]',
    isRepeatSupport
      ? 'Voluntary support to help fund new daily MathTricks video lessons.'
      : 'Pay what you want once for lifetime access to all MathTricks short video lessons.',
  );
  params.set('metadata[order_id]', orderId);
  params.set('metadata[user_id]', user.id);
  params.set('metadata[amount_usd]', usdAmount.toFixed(2));
  params.set('payment_intent_data[metadata][order_id]', orderId);
  params.set('payment_intent_data[metadata][user_id]', user.id);

  try {
    const stripeResponse = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const stripeData = (await stripeResponse.json()) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };

    if (!stripeResponse.ok || !stripeData.url || !stripeData.id) {
      await supabaseAdmin.from('transactions').update({ status: 'failed' }).eq('order_id', orderId);
      return res.status(502).json({
        error: stripeData.error?.message || 'Unable to create Stripe Checkout session.',
      });
    }

    await supabaseAdmin
      .from('transactions')
      .update({ stripe_session_id: stripeData.id })
      .eq('order_id', orderId);

    return res.status(200).json({
      checkoutUrl: stripeData.url,
      sessionId: stripeData.id,
      orderId,
      amount: usdAmount,
      currency: 'USD',
    });
  } catch (err) {
    await supabaseAdmin.from('transactions').update({ status: 'failed' }).eq('order_id', orderId);
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Network error connecting to Stripe.',
    });
  }
}

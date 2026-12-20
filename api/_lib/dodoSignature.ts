import crypto from 'node:crypto';

export type DodoPaymentStatus = 'paid' | 'failed' | 'pending';

const DEFAULT_TOLERANCE_SECONDS = 300; // 5 minutes replay protection window

/**
 * Decodes a Standard Webhooks signing secret.
 * Secrets prefixed with `whsec_` are Base64-encoded after the prefix per Standard Webhooks spec.
 */
export function decodeDodoWebhookSecret(webhookSecret: string): Buffer {
  const trimmed = webhookSecret.trim();
  if (trimmed.startsWith('whsec_')) {
    return Buffer.from(trimmed.slice(6), 'base64');
  }
  return Buffer.from(trimmed, 'utf8');
}

/**
 * Computes the Standard Webhooks `v1,<base64>` HMAC-SHA256 signature for Dodo Payments.
 */
export function computeDodoWebhookSignature(
  webhookId: string,
  webhookTimestamp: string,
  rawPayload: string,
  webhookSecret: string
): string {
  const signedContent = `${webhookId}.${webhookTimestamp}.${rawPayload}`;
  const keyBytes = decodeDodoWebhookSecret(webhookSecret);
  const digest = crypto
    .createHmac('sha256', keyBytes)
    .update(signedContent, 'utf8')
    .digest('base64');
  return `v1,${digest}`;
}

/**
 * Verifies Dodo Payments Standard Webhooks headers (`webhook-id`, `webhook-timestamp`, `webhook-signature`)
 * using constant-time comparison and replay-window validation.
 */
export function verifyDodoWebhookSignature(params: {
  webhookId: string;
  webhookTimestamp: string;
  webhookSignature: string;
  rawPayload: string;
  webhookSecret: string;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): boolean {
  const {
    webhookId,
    webhookTimestamp,
    webhookSignature,
    rawPayload,
    webhookSecret,
    nowSeconds = Math.floor(Date.now() / 1000),
    toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
  } = params;

  if (!webhookId || !webhookTimestamp || !webhookSignature || !rawPayload || !webhookSecret) {
    return false;
  }

  const parsedTs = Number(webhookTimestamp);
  if (!Number.isFinite(parsedTs) || Math.abs(nowSeconds - parsedTs) > toleranceSeconds) {
    return false;
  }

  const expectedEntry = computeDodoWebhookSignature(
    webhookId,
    webhookTimestamp,
    rawPayload,
    webhookSecret
  );
  const expectedSig = expectedEntry.slice(3); // after "v1,"
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  const candidates = webhookSignature
    .trim()
    .split(/\s+/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    const commaIdx = candidate.indexOf(',');
    if (commaIdx <= 0) continue;
    const version = candidate.slice(0, commaIdx);
    const sigValue = candidate.slice(commaIdx + 1);
    if (version !== 'v1' || !sigValue) continue;

    const providedBuf = Buffer.from(sigValue, 'utf8');
    if (
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Maps Dodo Payments webhook event type + payment status to our internal transaction status.
 */
export function resolveDodoPaymentStatus(
  eventType: string,
  paymentStatus?: string
): DodoPaymentStatus {
  const evt = (eventType || '').trim().toLowerCase();
  const status = (paymentStatus || '').trim().toLowerCase();

  if (evt === 'refund.succeeded' || status === 'refunded') {
    return 'failed';
  }
  if (evt === 'payment.succeeded' || status === 'succeeded') {
    return 'paid';
  }
  if (
    evt === 'payment.failed' ||
    evt === 'payment.cancelled' ||
    status === 'failed' ||
    status === 'cancelled'
  ) {
    return 'failed';
  }
  return 'pending';
}

/**
 * Resolves the Dodo Payments API base URL for test_mode vs live_mode.
 */
export function getDodoApiBaseUrl(apiKey: string, envOverride?: string): string {
  const normalizedEnv = (envOverride || '').trim().toLowerCase();
  if (normalizedEnv === 'live_mode' || normalizedEnv === 'live' || normalizedEnv === 'production') {
    return 'https://live.dodopayments.com';
  }
  if (normalizedEnv === 'test_mode' || normalizedEnv === 'test' || normalizedEnv === 'sandbox') {
    return 'https://test.dodopayments.com';
  }
  if (apiKey.trim().startsWith('dodo_live_')) {
    return 'https://live.dodopayments.com';
  }
  return 'https://test.dodopayments.com';
}

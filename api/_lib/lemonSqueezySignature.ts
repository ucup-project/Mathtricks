import crypto from 'node:crypto';

export type LemonSqueezyPaymentStatus = 'paid' | 'failed' | 'pending';

/**
 * Computes the hex HMAC-SHA256 signature expected in Lemon Squeezy's X-Signature header.
 */
export function computeLemonSqueezySignature(rawPayload: string, webhookSecret: string): string {
  return crypto.createHmac('sha256', webhookSecret).update(rawPayload, 'utf8').digest('hex');
}

/**
 * Verifies a Lemon Squeezy webhook X-Signature header using constant-time comparison.
 */
export function verifyLemonSqueezySignature(
  rawPayload: string,
  signatureHeader: string,
  webhookSecret: string,
): boolean {
  if (!rawPayload || !signatureHeader || !webhookSecret) return false;

  const normalizedSig = signatureHeader.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalizedSig)) {
    return false;
  }

  const expected = computeLemonSqueezySignature(rawPayload, webhookSecret);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const candidateBuf = Buffer.from(normalizedSig, 'utf8');

  if (candidateBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

/**
 * Maps Lemon Squeezy webhook event name + order status to our internal transaction status.
 */
export function resolveLemonSqueezyPaymentStatus(
  eventName: string,
  orderStatus?: string,
): LemonSqueezyPaymentStatus {
  const normalizedEvent = (eventName || '').trim().toLowerCase();
  const normalizedStatus = (orderStatus || '').trim().toLowerCase();

  if (normalizedEvent === 'order_refunded') {
    return 'failed';
  }

  if (normalizedEvent === 'order_created') {
    if (normalizedStatus === 'paid') {
      return 'paid';
    }
    if (normalizedStatus === 'failed' || normalizedStatus === 'refunded') {
      return 'failed';
    }
    return 'pending';
  }

  return 'pending';
}

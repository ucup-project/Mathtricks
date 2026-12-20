import crypto from 'node:crypto';

export type StripePaymentStatus = 'paid' | 'failed' | 'pending';

export interface ParsedStripeSignature {
  timestamp: number;
  signatures: string[];
}

export function parseStripeSignatureHeader(header: string): ParsedStripeSignature | null {
  if (!header || typeof header !== 'string') return null;

  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const rawPart of header.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (!value) continue;

    if (key === 't') {
      const parsed = Number.parseInt(value, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        timestamp = parsed;
      }
    } else if (key === 'v1') {
      signatures.push(value);
    }
  }

  if (timestamp === null || signatures.length === 0) return null;
  return { timestamp, signatures };
}

export function computeStripeSignature(
  timestamp: number | string,
  rawPayload: string,
  webhookSecret: string,
): string {
  return crypto
    .createHmac('sha256', webhookSecret)
    .update(`${timestamp}.${rawPayload}`, 'utf8')
    .digest('hex');
}

export function verifyStripeWebhookSignature(
  rawPayload: string,
  signatureHeader: string,
  webhookSecret: string,
  options?: {
    toleranceSeconds?: number;
    nowSeconds?: number;
  },
): boolean {
  if (!rawPayload || !signatureHeader || !webhookSecret) return false;

  const parsed = parseStripeSignatureHeader(signatureHeader);
  if (!parsed) return false;

  const toleranceSeconds = options?.toleranceSeconds ?? 300;
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (toleranceSeconds > 0 && Math.abs(nowSeconds - parsed.timestamp) > toleranceSeconds) {
    return false;
  }

  const expected = computeStripeSignature(parsed.timestamp, rawPayload, webhookSecret);
  const expectedBuf = Buffer.from(expected, 'utf8');

  return parsed.signatures.some((candidate) => {
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (candidateBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, candidateBuf);
  });
}

export function resolveStripePaymentStatus(
  eventType: string,
  paymentStatus?: string,
): StripePaymentStatus {
  if (eventType === 'checkout.session.async_payment_succeeded') {
    return 'paid';
  }
  if (eventType === 'checkout.session.completed') {
    if (paymentStatus === 'paid' || paymentStatus === 'no_payment_required') {
      return 'paid';
    }
    return 'pending';
  }
  if (
    eventType === 'checkout.session.expired' ||
    eventType === 'checkout.session.async_payment_failed'
  ) {
    return 'failed';
  }
  return 'pending';
}

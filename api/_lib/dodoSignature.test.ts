import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDodoWebhookSignature,
  getDodoApiBaseUrl,
  resolveDodoPaymentStatus,
  verifyDodoWebhookSignature,
} from './dodoSignature';

test('verifyDodoWebhookSignature accepts valid whsec_ base64 secret and rotated multi-signature headers', () => {
  const secret = 'whsec_' + Buffer.from('dodo-super-secret-signing-key-32b').toString('base64');
  const webhookId = 'msg_2abc123def456';
  const webhookTimestamp = '1760000000';
  const payload = JSON.stringify({
    type: 'payment.succeeded',
    data: { payment_id: 'pay_123', total_amount: 900, metadata: { order_id: 'MT-1001' } },
  });

  const sig = computeDodoWebhookSignature(webhookId, webhookTimestamp, payload, secret);
  assert.ok(sig.startsWith('v1,'));

  assert.equal(
    verifyDodoWebhookSignature({
      webhookId,
      webhookTimestamp,
      webhookSignature: sig,
      rawPayload: payload,
      webhookSecret: secret,
      nowSeconds: 1760000020,
    }),
    true
  );

  // Supports space-separated rotated signatures
  assert.equal(
    verifyDodoWebhookSignature({
      webhookId,
      webhookTimestamp,
      webhookSignature: `v1,invalidSignatureBase64== ${sig}`,
      rawPayload: payload,
      webhookSecret: secret,
      nowSeconds: 1760000020,
    }),
    true
  );
});

test('verifyDodoWebhookSignature rejects tampered payload, wrong secret, and expired timestamps', () => {
  const secret = 'whsec_' + Buffer.from('dodo-super-secret-signing-key-32b').toString('base64');
  const webhookId = 'msg_2abc123def456';
  const webhookTimestamp = '1760000000';
  const payload = '{"type":"payment.succeeded"}';
  const sig = computeDodoWebhookSignature(webhookId, webhookTimestamp, payload, secret);

  // Tampered body
  assert.equal(
    verifyDodoWebhookSignature({
      webhookId,
      webhookTimestamp,
      webhookSignature: sig,
      rawPayload: '{"type":"payment.tampered"}',
      webhookSecret: secret,
      nowSeconds: 1760000010,
    }),
    false
  );

  // Wrong secret
  assert.equal(
    verifyDodoWebhookSignature({
      webhookId,
      webhookTimestamp,
      webhookSignature: sig,
      rawPayload: payload,
      webhookSecret: 'whsec_' + Buffer.from('wrong-secret').toString('base64'),
      nowSeconds: 1760000010,
    }),
    false
  );

  // Replay attack outside 300s tolerance
  assert.equal(
    verifyDodoWebhookSignature({
      webhookId,
      webhookTimestamp,
      webhookSignature: sig,
      rawPayload: payload,
      webhookSecret: secret,
      nowSeconds: 1760000600,
    }),
    false
  );
});

test('resolveDodoPaymentStatus maps Dodo webhook event types accurately', () => {
  assert.equal(resolveDodoPaymentStatus('payment.succeeded', 'succeeded'), 'paid');
  assert.equal(resolveDodoPaymentStatus('payment.processing', 'processing'), 'pending');
  assert.equal(resolveDodoPaymentStatus('payment.failed', 'failed'), 'failed');
  assert.equal(resolveDodoPaymentStatus('payment.cancelled', 'cancelled'), 'failed');
  assert.equal(resolveDodoPaymentStatus('refund.succeeded', 'succeeded'), 'failed');
});

test('getDodoApiBaseUrl switches cleanly between test_mode and live_mode', () => {
  assert.equal(getDodoApiBaseUrl('dodo_test_123'), 'https://test.dodopayments.com');
  assert.equal(getDodoApiBaseUrl('dodo_live_123'), 'https://live.dodopayments.com');
  assert.equal(getDodoApiBaseUrl('any_key', 'live_mode'), 'https://live.dodopayments.com');
  assert.equal(getDodoApiBaseUrl('dodo_live_123', 'test_mode'), 'https://test.dodopayments.com');
});

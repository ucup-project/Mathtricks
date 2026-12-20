import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeStripeSignature,
  parseStripeSignatureHeader,
  resolveStripePaymentStatus,
  verifyStripeWebhookSignature,
} from './stripeSignature';

test('parseStripeSignatureHeader parses timestamp and multiple v1 signatures', () => {
  const parsed = parseStripeSignatureHeader('t=1700000000,v1=abc123,v0=ignored,v1=def456');
  assert.deepEqual(parsed, {
    timestamp: 1700000000,
    signatures: ['abc123', 'def456'],
  });
});

test('parseStripeSignatureHeader returns null on malformed headers', () => {
  assert.equal(parseStripeSignatureHeader(''), null);
  assert.equal(parseStripeSignatureHeader('t=1700000000'), null);
  assert.equal(parseStripeSignatureHeader('v1=abc123'), null);
});

test('verifyStripeWebhookSignature accepts valid signature within tolerance', () => {
  const secret = 'whsec_test_secret_key';
  const payload = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed' });
  const timestamp = 1700000000;
  const sig = computeStripeSignature(timestamp, payload, secret);
  const header = `t=${timestamp},v1=${sig}`;

  assert.equal(
    verifyStripeWebhookSignature(payload, header, secret, {
      nowSeconds: timestamp + 30,
      toleranceSeconds: 300,
    }),
    true,
  );
});

test('verifyStripeWebhookSignature rejects tampered payload, wrong secret, or stale timestamp', () => {
  const secret = 'whsec_test_secret_key';
  const payload = JSON.stringify({ id: 'evt_1', amount_total: 900 });
  const timestamp = 1700000000;
  const sig = computeStripeSignature(timestamp, payload, secret);
  const header = `t=${timestamp},v1=${sig}`;

  // Tampered payload
  assert.equal(
    verifyStripeWebhookSignature(
      JSON.stringify({ id: 'evt_1', amount_total: 100 }),
      header,
      secret,
      { nowSeconds: timestamp + 10 },
    ),
    false,
  );

  // Wrong secret
  assert.equal(
    verifyStripeWebhookSignature(payload, header, 'whsec_wrong_secret', {
      nowSeconds: timestamp + 10,
    }),
    false,
  );

  // Expired timestamp
  assert.equal(
    verifyStripeWebhookSignature(payload, header, secret, {
      nowSeconds: timestamp + 601,
      toleranceSeconds: 300,
    }),
    false,
  );
});

test('resolveStripePaymentStatus maps checkout session events correctly', () => {
  assert.equal(resolveStripePaymentStatus('checkout.session.completed', 'paid'), 'paid');
  assert.equal(resolveStripePaymentStatus('checkout.session.completed', 'unpaid'), 'pending');
  assert.equal(resolveStripePaymentStatus('checkout.session.async_payment_succeeded', 'paid'), 'paid');
  assert.equal(resolveStripePaymentStatus('checkout.session.expired', 'unpaid'), 'failed');
  assert.equal(resolveStripePaymentStatus('checkout.session.async_payment_failed', 'unpaid'), 'failed');
  assert.equal(resolveStripePaymentStatus('payment_intent.created', 'unpaid'), 'pending');
});

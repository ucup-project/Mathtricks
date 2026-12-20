import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLemonSqueezySignature,
  resolveLemonSqueezyPaymentStatus,
  verifyLemonSqueezySignature,
} from './lemonSqueezySignature';

test('verifyLemonSqueezySignature accepts valid HMAC-SHA256 signature', () => {
  const secret = 'ls_whsec_test_123456';
  const payload = JSON.stringify({
    meta: { event_name: 'order_created', custom_data: { order_id: 'MT-1001' } },
    data: { attributes: { status: 'paid', subtotal_usd: 900 } },
  });
  const sig = computeLemonSqueezySignature(payload, secret);

  assert.equal(verifyLemonSqueezySignature(payload, sig, secret), true);
  assert.equal(verifyLemonSqueezySignature(payload, sig.toUpperCase(), secret), true);
});

test('verifyLemonSqueezySignature rejects tampered payload, wrong secret, or malformed signature', () => {
  const secret = 'ls_whsec_test_123456';
  const payload = '{"meta":{"event_name":"order_created"}}';
  const sig = computeLemonSqueezySignature(payload, secret);

  assert.equal(verifyLemonSqueezySignature('{"meta":{"event_name":"tampered"}}', sig, secret), false);
  assert.equal(verifyLemonSqueezySignature(payload, sig, 'ls_whsec_wrong'), false);
  assert.equal(verifyLemonSqueezySignature(payload, 'not-a-hex-digest', secret), false);
  assert.equal(verifyLemonSqueezySignature(payload, '', secret), false);
  assert.equal(verifyLemonSqueezySignature('', sig, secret), false);
});

test('resolveLemonSqueezyPaymentStatus maps order events accurately', () => {
  assert.equal(resolveLemonSqueezyPaymentStatus('order_created', 'paid'), 'paid');
  assert.equal(resolveLemonSqueezyPaymentStatus('order_created', 'pending'), 'pending');
  assert.equal(resolveLemonSqueezyPaymentStatus('order_created', 'failed'), 'failed');
  assert.equal(resolveLemonSqueezyPaymentStatus('order_created', 'refunded'), 'failed');
  assert.equal(resolveLemonSqueezyPaymentStatus('order_refunded', 'refunded'), 'failed');
  assert.equal(resolveLemonSqueezyPaymentStatus('subscription_created', 'active'), 'pending');
});

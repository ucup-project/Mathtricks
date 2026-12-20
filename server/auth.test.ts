import assert from 'node:assert/strict';
import test from 'node:test';
import {
  asSafeString,
  hashPassword,
  isValidEmail,
  serializeUser,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type UserDoc,
} from './auth';
import { consumeOAuthState, createOAuthState } from './oauth';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const hash = hashPassword('MathTricks2026!');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('MathTricks2026!', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
  assert.equal(verifyPassword('', hash), false);
  assert.equal(verifyPassword('MathTricks2026!', 'invalid-hash-format'), false);
});

test('JWT session token round-trip, tamper detection, and expiration', () => {
  const secret = 'test-jwt-secret-key-at-least-32-chars-long';
  const token = signSessionToken('user-123', 'learner@example.com', secret, 3600);
  const payload = verifySessionToken(token, secret);
  assert.ok(payload);
  assert.equal(payload.sub, 'user-123');
  assert.equal(payload.email, 'learner@example.com');

  // Wrong secret rejected
  assert.equal(verifySessionToken(token, 'different-secret-key-value-here'), null);

  // Tampered payload rejected
  const parts = token.split('.');
  const fakePayload = Buffer.from(
    JSON.stringify({ sub: 'admin-999', email: 'attacker@evil.com', iat: 1, exp: 9999999999 }),
    'utf8'
  ).toString('base64url');
  assert.equal(verifySessionToken(`${parts[0]}.${fakePayload}.${parts[2]}`, secret), null);

  // Expired token rejected
  const expired = signSessionToken('user-123', 'learner@example.com', secret, -10);
  assert.equal(verifySessionToken(expired, secret), null);
});

test('OAuth state & browser-bound nonce are single-use and reject mismatch', () => {
  const { state, nonce } = createOAuthState();
  assert.equal(consumeOAuthState(state, 'wrong-nonce'), false);
  // Single-use: even valid nonce fails after failed consume attempt deleted state
  assert.equal(consumeOAuthState(state, nonce), false);

  const fresh = createOAuthState();
  assert.equal(consumeOAuthState(fresh.state, fresh.nonce), true);
  // Replay rejected
  assert.equal(consumeOAuthState(fresh.state, fresh.nonce), false);
});

test('serializeUser strips password_hash and google_sub', () => {
  const doc: UserDoc = {
    id: 'u-1',
    email: 'test@example.com',
    full_name: 'Test User',
    avatar_url: null,
    role: 'user',
    is_lifetime: true,
    password_hash: 'scrypt$salt$secret',
    google_sub: '123456789',
    created_at: '2026-01-01T00:00:00.000Z',
  };
  const safe = serializeUser(doc) as unknown as Record<string, unknown>;
  assert.equal(safe['id'], 'u-1');
  assert.equal(safe['is_lifetime'], true);
  assert.equal('password_hash' in safe, false);
  assert.equal('google_sub' in safe, false);
});

test('input validation rejects non-string NoSQL operator payloads', () => {
  assert.equal(asSafeString({ $gt: '' }), '');
  assert.equal(asSafeString('  hello  '), 'hello');
  assert.equal(isValidEmail('student@mathtricks.app'), true);
  assert.equal(isValidEmail('not-an-email'), false);
});

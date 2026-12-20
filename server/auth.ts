import crypto from 'node:crypto';
import type { Profile, UserRole } from '../src/types';

export interface UserDoc {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  is_lifetime: boolean;
  has_ebook?: boolean;
  password_hash?: string | null;
  google_sub?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface SessionPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
}

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const SCRYPT_KEYLEN = 64;

const globalAuth = globalThis as typeof globalThis & {
  __mtEphemeralJwtSecret?: string;
};

export function getJwtSecret(): string {
  const configured = (process.env['JWT_SECRET'] || '').trim();
  if (configured.length >= 16) {
    return configured;
  }
  if (!globalAuth.__mtEphemeralJwtSecret) {
    globalAuth.__mtEphemeralJwtSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalAuth.__mtEphemeralJwtSecret;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signSessionToken(
  userId: string,
  email: string,
  secretOverride?: string,
  ttlSeconds = SESSION_TTL_SECONDS
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: userId,
      email,
      iat: nowSec,
      exp: nowSec + ttlSeconds,
    } satisfies SessionPayload)
  );
  const signingInput = `${header}.${payload}`;
  const sig = crypto
    .createHmac('sha256', secretOverride || getJwtSecret())
    .update(signingInput, 'utf8')
    .digest();
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  secretOverride?: string
): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const signingInput = `${headerB64}.${payloadB64}`;
    const expectedSig = crypto
      .createHmac('sha256', secretOverride || getJwtSecret())
      .update(signingInput, 'utf8')
      .digest();
    const providedSig = base64UrlDecode(sigB64);
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const decoded = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Partial<SessionPayload>;
    if (
      typeof decoded.sub !== 'string' ||
      typeof decoded.email !== 'string' ||
      typeof decoded.exp !== 'number' ||
      typeof decoded.iat !== 'number'
    ) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (decoded.exp <= nowSec) return null;

    return {
      sub: decoded.sub,
      email: decoded.email,
      iat: decoded.iat,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export function isConfiguredAdminEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  if (!clean) return false;
  const rawList = process.env['ADMIN_EMAIL'] || 'sinemus.screen@gmail.com';
  const allowed = rawList
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(clean);
}

export function deriveDisplayName(email: string, providedName?: string): string {
  const clean = (providedName ?? '').trim();
  if (clean) return clean.slice(0, 80);
  const prefix = email.split('@')[0]?.trim();
  if (!prefix) return 'Learner';
  return prefix
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 60);
}

export function serializeUser(doc: UserDoc): Profile {
  return {
    id: doc.id,
    email: doc.email,
    full_name: doc.full_name,
    avatar_url: doc.avatar_url ?? null,
    role: doc.role === 'admin' ? 'admin' : 'user',
    is_lifetime: Boolean(doc.is_lifetime),
    has_ebook: Boolean(doc.has_ebook),
    created_at: doc.created_at,
  };
}

export function asSafeString(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

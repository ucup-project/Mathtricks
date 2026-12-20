import crypto from 'node:crypto';
import { getJwtSecret } from './auth.ts';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_USED_JTIS = 2000;

const globalOAuth = globalThis as typeof globalThis & {
  __mtOAuthUsedJtis?: Map<string, number>;
};

const usedJtis = (globalOAuth.__mtOAuthUsedJtis ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'mt_session';

function isPlaceholderUrl(raw: string): boolean {
  const upper = raw.toUpperCase();
  return (
    upper.includes('ISI-DOMAIN') ||
    upper.includes('YOUR_') ||
    upper.includes('YOUR-') ||
    upper.includes('<') ||
    upper.includes('>') ||
    upper.includes('EXAMPLE.COM')
  );
}

export function getAppUrl(req?: {
  headers?: Record<string, string | string[] | undefined>;
  secure?: boolean;
}): string {
  if (req?.headers) {
    const fwdHost = req.headers['x-forwarded-host'] || req.headers['host'];
    const fwdProto = req.headers['x-forwarded-proto'];
    const rawHost = Array.isArray(fwdHost) ? fwdHost[0] : fwdHost;
    const rawProto = Array.isArray(fwdProto) ? fwdProto[0] : fwdProto;
    const host = rawHost ? rawHost.split(',')[0].trim() : '';
    const proto = rawProto ? rawProto.split(',')[0].trim() : req.secure ? 'https' : 'http';
    if (host && !host.startsWith('0.0.0.0')) {
      return `${proto}://${host}`.replace(/\/+$/, '');
    }
  }

  const configured = (process.env['APP_URL'] || '').trim();
  if (configured && /^https?:\/\//i.test(configured) && !isPlaceholderUrl(configured)) {
    return configured.replace(/\/+$/, '');
  }

  return 'http://localhost:3000';
}

export function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function isAllowedRequestOrigin(
  originHeader: string | undefined,
  forwardedHost?: string | string[],
  hostHeader?: string | string[]
): boolean {
  if (!originHeader || typeof originHeader !== 'string') return false;
  if (originHeader === getExpectedOrigin()) return true;

  try {
    const parsedOrigin = new URL(originHeader);
    const rawHost = Array.isArray(forwardedHost)
      ? forwardedHost[0]
      : forwardedHost || (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader);
    if (rawHost && parsedOrigin.host === rawHost) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

export function getRedirectUri(
  callbackPath = '/auth/callback',
  req?: { headers?: Record<string, string | string[] | undefined>; secure?: boolean }
): string {
  return `${getAppUrl(req)}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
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

function markJtiUsed(jti: string, expiresAt: number): void {
  const now = Date.now();
  for (const [key, exp] of usedJtis.entries()) {
    if (exp <= now) usedJtis.delete(key);
  }
  while (usedJtis.size >= MAX_USED_JTIS) {
    const oldestKey = usedJtis.keys().next().value;
    if (!oldestKey) break;
    usedJtis.delete(oldestKey);
  }
  usedJtis.set(jti, expiresAt);
}

/**
 * Creates a stateless, HMAC-signed, browser-cookie-bound OAuth state token.
 * Works reliably across both Node servers and multi-instance Vercel serverless functions.
 */
export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  const nonce = crypto.randomBytes(32).toString('hex');
  const jti = crypto.randomBytes(16).toString('hex');
  const payload = {
    jti,
    nonceHash: sha256Hex(nonce),
    exp: now + STATE_TTL_MS,
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`oauth_state.${payloadB64}`, 'utf8')
    .digest();
  return {
    state: `${payloadB64}.${base64UrlEncode(sig)}`,
    nonce,
  };
}

/**
 * Verifies the HMAC-signed OAuth state against the browser-bound cookie nonce,
 * enforcing single-use replay rejection and expiry window.
 */
export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const parts = incomingState.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getJwtSecret())
      .update(`oauth_state.${payloadB64}`, 'utf8')
      .digest();
    const providedSig = base64UrlDecode(sigB64);
    if (expectedSig.length !== providedSig.length) return false;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return false;

    const decoded = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
      jti?: string;
      nonceHash?: string;
      exp?: number;
    };
    if (
      typeof decoded.jti !== 'string' ||
      typeof decoded.nonceHash !== 'string' ||
      typeof decoded.exp !== 'number'
    ) {
      return false;
    }

    if (usedJtis.has(decoded.jti)) return false;
    // Mark single-use immediately before checking nonce so failed attempts cannot be retried
    markJtiUsed(decoded.jti, decoded.exp);

    if (decoded.exp <= Date.now()) return false;

    const expectedBuf = Buffer.from(decoded.nonceHash, 'utf8');
    const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
    return (
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf)
    );
  } catch {
    return false;
  }
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Google authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Signed in to MathTricks. Redirecting...'
    : 'Sign-in could not be completed. You can close this window and try again.';
  const fallbackHref = success
    ? '/learn'
    : `/?auth_error=${encodeURIComponent(errorMessage || 'Google authentication failed')}`;
  const safeFallbackHref = JSON.stringify(fallbackHref).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>MathTricks Sign-In</title>
  </head>
  <body style="background:#09090b;color:#f4f4f5;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = ${safeFallbackHref};
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

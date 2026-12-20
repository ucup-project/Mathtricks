import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

const globalOAuth = globalThis as typeof globalThis & {
  __mtOAuthPendingStates?: Map<string, PendingStateEntry>;
};

const pendingStates = (globalOAuth.__mtOAuthPendingStates ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'mt_session';

export function getAppUrl(req?: {
  headers?: Record<string, string | string[] | undefined>;
  secure?: boolean;
}): string {
  const configured = (process.env['APP_URL'] || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }

  if (req?.headers) {
    const fwdHost = req.headers['x-forwarded-host'] || req.headers['host'];
    const fwdProto = req.headers['x-forwarded-proto'];
    const host = Array.isArray(fwdHost) ? fwdHost[0] : fwdHost;
    const proto = Array.isArray(fwdProto)
      ? fwdProto[0]
      : fwdProto || (req.secure ? 'https' : 'http');
    if (host) {
      return `${proto}://${host}`.replace(/\/+$/, '');
    }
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

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Google authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Signed in to MathTricks. This window will close automatically.'
    : 'Sign-in could not be completed. You can close this window and try again.';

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
          window.location.href = '/learn';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

import type { UtmAttribution } from '../types';

const UTM_STORAGE_KEY = 'mt_utm_attribution_v1';
const UTM_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

type FbqFn = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[];
  push?: (...args: unknown[]) => void;
  loaded?: boolean;
  version?: string;
};

interface TtqInstance {
  load?: (pixelId: string) => void;
  page?: () => void;
  track?: (event: string, payload?: Record<string, unknown>) => void;
  _i?: Record<string, unknown>;
}

declare global {
  interface Window {
    fbq?: FbqFn;
    _fbq?: FbqFn;
    ttq?: TtqInstance;
  }
}

let pixelsInitialized = false;

function sanitizeUtmValue(raw: string | null, maxLength = 80): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/[^\w\-.:/@ ]+/g, '').slice(0, maxLength).trim();
  return cleaned || undefined;
}

export function parseUtmSearch(search: string, nowMs = Date.now()): UtmAttribution | null {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const utm_source = sanitizeUtmValue(params.get('utm_source'), 60);
  const utm_medium = sanitizeUtmValue(params.get('utm_medium'), 60);
  const utm_campaign = sanitizeUtmValue(params.get('utm_campaign'), 80);
  const utm_content = sanitizeUtmValue(params.get('utm_content'), 80);
  const ref = sanitizeUtmValue(params.get('ref'), 80);

  if (!utm_source && !utm_medium && !utm_campaign && !utm_content && !ref) {
    return null;
  }

  return {
    ...(utm_source ? { utm_source } : {}),
    ...(utm_medium ? { utm_medium } : {}),
    ...(utm_campaign ? { utm_campaign } : {}),
    ...(utm_content ? { utm_content } : {}),
    ...(ref ? { ref } : {}),
    captured_at: nowMs,
  };
}

export function isUtmExpired(attribution: UtmAttribution, nowMs = Date.now()): boolean {
  if (!Number.isFinite(attribution.captured_at)) return true;
  return nowMs - attribution.captured_at > UTM_TTL_MS;
}

export function getStoredUtm(nowMs = Date.now()): UtmAttribution | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(UTM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UtmAttribution;
    if (!parsed || typeof parsed !== 'object' || isUtmExpired(parsed, nowMs)) {
      window.localStorage.removeItem(UTM_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function captureUtmFromUrl(search?: string, nowMs = Date.now()): UtmAttribution | null {
  if (typeof window === 'undefined') return null;
  const rawSearch = search !== undefined ? search : window.location.search;
  const parsed = parseUtmSearch(rawSearch, nowMs);

  if (!parsed) {
    return getStoredUtm(nowMs);
  }

  const existing = getStoredUtm(nowMs);
  const merged: UtmAttribution = {
    ...(existing ?? {}),
    ...parsed,
    captured_at: nowMs,
  };

  try {
    window.localStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }

  return merged;
}

function isSafePixelId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{4,64}$/.test(id);
}

/**
 * Lazily initializes Meta Pixel (fbq) and TikTok Pixel (ttq) only if valid IDs
 * are configured via environment variables. Uses safe DOM script injection.
 */
export function initTrackingPixels(config: { metaPixelId?: string; tiktokPixelId?: string }): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (pixelsInitialized) return;
  pixelsInitialized = true;

  const metaId = (config.metaPixelId ?? '').trim();
  if (metaId && isSafePixelId(metaId) && !window.fbq) {
    const queue: unknown[] = [];
    const fbqStub: FbqFn = (...args: unknown[]) => {
      if (fbqStub.callMethod) {
        fbqStub.callMethod(...args);
      } else {
        queue.push(args);
      }
    };
    fbqStub.push = fbqStub;
    fbqStub.loaded = true;
    fbqStub.version = '2.0';
    fbqStub.queue = queue;
    window.fbq = fbqStub;
    window._fbq = fbqStub;

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);

    window.fbq('init', metaId);
    window.fbq('track', 'PageView');
  }

  const tiktokId = (config.tiktokPixelId ?? '').trim();
  if (tiktokId && isSafePixelId(tiktokId) && !window.ttq) {
    const ttqQueue: Array<unknown[]> = [];
    const ttqStub: TtqInstance & { _q?: Array<unknown[]> } = {
      _q: ttqQueue,
      load: (id: string) => {
        ttqQueue.push(['load', id]);
      },
      page: () => {
        ttqQueue.push(['page']);
      },
      track: (event: string, payload?: Record<string, unknown>) => {
        ttqQueue.push(['track', event, payload]);
      },
    };
    window.ttq = ttqStub;

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(tiktokId)}&lib=ttq`;
    document.head.appendChild(script);

    window.ttq.load?.(tiktokId);
    window.ttq.page?.();
  }
}

export function trackViewContent(params?: { contentName?: string; contentCategory?: string }): void {
  if (typeof window === 'undefined') return;
  const payload = {
    content_name: params?.contentName || 'MathTricks',
    content_category: params?.contentCategory || 'Math Tricks',
  };
  try {
    window.fbq?.('track', 'ViewContent', payload);
  } catch {
    // Ignore pixel errors
  }
  try {
    window.ttq?.track?.('ViewContent', payload);
  } catch {
    // Ignore pixel errors
  }
}

export function trackInitiateCheckout(params: {
  value: number;
  currency?: string;
  contentName?: string;
}): void {
  if (typeof window === 'undefined') return;
  const payload = {
    value: Math.round(params.value * 100) / 100,
    currency: params.currency || 'USD',
    content_name: params.contentName || 'MathTricks Lifetime Access',
  };
  try {
    window.fbq?.('track', 'InitiateCheckout', payload);
  } catch {
    // Ignore pixel errors
  }
  try {
    window.ttq?.track?.('InitiateCheckout', payload);
  } catch {
    // Ignore pixel errors
  }
}

export function trackPurchase(params: {
  value: number;
  currency?: string;
  contentName?: string;
  orderId?: string;
}): void {
  if (typeof window === 'undefined') return;
  const payload = {
    value: Math.round(params.value * 100) / 100,
    currency: params.currency || 'USD',
    content_name: params.contentName || 'MathTricks Lifetime Access',
    ...(params.orderId ? { order_id: params.orderId } : {}),
  };
  try {
    window.fbq?.('track', 'Purchase', payload);
  } catch {
    // Ignore pixel errors
  }
  try {
    window.ttq?.track?.('CompletePayment', payload);
  } catch {
    // Ignore pixel errors
  }
}

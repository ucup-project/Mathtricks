const env = import.meta.env;

function sanitizeEnv(val: unknown): string {
  return typeof val === 'string' ? val.trim().replace(/^["']|["']$/g, '').trim() : '';
}

function sanitizePixelId(val: unknown): string {
  const raw = sanitizeEnv(val);
  return /^[a-zA-Z0-9_-]{4,64}$/.test(raw) ? raw : '';
}

export const APP_CONFIG = {
  lemonSqueezyStoreId: sanitizeEnv(env.VITE_LEMON_SQUEEZY_STORE_ID),
  lifetimePrice: Number(sanitizeEnv(env.VITE_LIFETIME_PRICE)) || 9,
  originalPrice: Number(sanitizeEnv(env.VITE_ORIGINAL_PRICE)) || 29,
  metaPixelId: sanitizePixelId(env.VITE_META_PIXEL_ID),
  tiktokPixelId: sanitizePixelId(env.VITE_TIKTOK_PIXEL_ID),
};

export const IS_LEMON_SQUEEZY_CONFIGURED = Boolean(APP_CONFIG.lemonSqueezyStoreId);

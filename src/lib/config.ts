const env = import.meta.env;

function sanitizeEnv(val: unknown): string {
  return typeof val === 'string' ? val.trim().replace(/^["']|["']$/g, '').trim() : '';
}

function sanitizePixelId(val: unknown): string {
  const raw = sanitizeEnv(val);
  return /^[a-zA-Z0-9_-]{4,64}$/.test(raw) ? raw : '';
}

export const APP_CONFIG = {
  supabaseUrl: sanitizeEnv(env.VITE_SUPABASE_URL),
  supabaseAnonKey: sanitizeEnv(env.VITE_SUPABASE_ANON_KEY),
  stripePublishableKey: sanitizeEnv(env.VITE_STRIPE_PUBLISHABLE_KEY),
  lifetimePrice: Number(sanitizeEnv(env.VITE_LIFETIME_PRICE)) || 9,
  originalPrice: Number(sanitizeEnv(env.VITE_ORIGINAL_PRICE)) || 29,
  metaPixelId: sanitizePixelId(env.VITE_META_PIXEL_ID),
  tiktokPixelId: sanitizePixelId(env.VITE_TIKTOK_PIXEL_ID),
};

export const IS_SUPABASE_CONFIGURED = Boolean(
  APP_CONFIG.supabaseUrl && APP_CONFIG.supabaseAnonKey
);

export const IS_STRIPE_CONFIGURED = Boolean(APP_CONFIG.stripePublishableKey);

export const IS_LOCAL_PREVIEW = !IS_SUPABASE_CONFIGURED;

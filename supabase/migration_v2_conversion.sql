-- ============================================================================
-- MathTricks — Migration v2 (Global USD / Stripe / Attribution / Stats)
-- Safe and idempotent to run on an existing Supabase database.
-- ============================================================================

-- 1. Add E-Book flag on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS has_ebook BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Add Stripe session, paid timestamp, and attribution columns on transactions
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS stripe_session_id TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS includes_ebook BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS utm_source TEXT,
  ADD COLUMN IF NOT EXISTS utm_campaign TEXT,
  ADD COLUMN IF NOT EXISTS utm_content TEXT,
  ADD COLUMN IF NOT EXISTS referrer_id TEXT;

-- Ensure USD decimal precision on transactions and app_settings
ALTER TABLE public.transactions
  ALTER COLUMN amount TYPE NUMERIC(10, 2) USING amount::NUMERIC(10, 2),
  ALTER COLUMN amount SET DEFAULT 9.00;

ALTER TABLE public.app_settings
  DROP CONSTRAINT IF EXISTS app_settings_original_price_check,
  DROP CONSTRAINT IF EXISTS app_settings_sale_price_check;

ALTER TABLE public.app_settings
  ALTER COLUMN original_price TYPE NUMERIC(10, 2) USING original_price::NUMERIC(10, 2),
  ALTER COLUMN sale_price TYPE NUMERIC(10, 2) USING sale_price::NUMERIC(10, 2),
  ALTER COLUMN original_price SET DEFAULT 29.00,
  ALTER COLUMN sale_price SET DEFAULT 9.00,
  ALTER COLUMN discount_label SET DEFAULT 'Special Offer';

ALTER TABLE public.app_settings
  ADD CONSTRAINT app_settings_original_price_check CHECK (original_price >= 1),
  ADD CONSTRAINT app_settings_sale_price_check CHECK (sale_price >= 1);

-- Migrate feedback category constraint to English keys
ALTER TABLE public.user_feedback
  DROP CONSTRAINT IF EXISTS user_feedback_category_check;

UPDATE public.user_feedback
SET category = CASE category
  WHEN 'masukan' THEN 'suggestion'
  WHEN 'keluhan' THEN 'issue'
  WHEN 'lainnya' THEN 'other'
  ELSE category
END
WHERE category IN ('masukan', 'keluhan', 'lainnya');

ALTER TABLE public.user_feedback
  ALTER COLUMN category SET DEFAULT 'suggestion',
  ADD CONSTRAINT user_feedback_category_check CHECK (category IN ('suggestion', 'issue', 'bug', 'other'));

CREATE INDEX IF NOT EXISTS idx_transactions_utm_source ON public.transactions(utm_source);

-- 3. Update handle_new_user trigger for Email Auth & Google OAuth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  derived_name TEXT;
  derived_avatar TEXT;
BEGIN
  derived_name := COALESCE(
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), ''),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'name', '')), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'User'
  );

  derived_avatar := COALESCE(
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', '')), ''),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'picture', '')), '')
  );

  INSERT INTO public.profiles (id, email, full_name, avatar_url, role, is_lifetime, has_ebook)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    derived_name,
    derived_avatar,
    'user',
    FALSE,
    FALSE
  )
  ON CONFLICT (id) DO UPDATE SET
    email = COALESCE(NULLIF(EXCLUDED.email, ''), public.profiles.email),
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url);

  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  WITH CHECK (
    auth.uid() = id
    AND role = 'user'
    AND is_lifetime = FALSE
    AND has_ebook = FALSE
  );

-- 4. Public RPC for dynamic social proof stats without leaking PII
CREATE OR REPLACE FUNCTION public.get_public_stats()
RETURNS TABLE (
  total_lifetime_members INTEGER,
  total_tricks INTEGER
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    (SELECT COUNT(*)::INTEGER FROM public.profiles WHERE is_lifetime = TRUE) AS total_lifetime_members,
    (SELECT COUNT(*)::INTEGER FROM public.tricks) AS total_tricks;
$$;

REVOKE ALL ON FUNCTION public.get_public_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_stats() TO anon, authenticated;

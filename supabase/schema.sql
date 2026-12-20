-- ============================================================================
-- MathTricks — PostgreSQL Database Schema, Triggers & Row Level Security
-- Run this file in Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. UUID Extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 2. Core Tables
-- ============================================================================

-- User profiles (automatically synced with auth.users via Email or Google OAuth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_lifetime BOOLEAN NOT NULL DEFAULT FALSE,
  has_ebook BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS has_ebook BOOLEAN NOT NULL DEFAULT FALSE;

-- Math module categories
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Math tricks catalog
CREATE TABLE IF NOT EXISTS public.tricks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  youtube_url TEXT NOT NULL,
  is_free BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  correct_answer TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.tricks
  ADD COLUMN IF NOT EXISTS correct_answer TEXT NOT NULL DEFAULT '';

-- Pricing & discount countdown settings in USD (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  original_price NUMERIC(10, 2) NOT NULL DEFAULT 29.00 CHECK (original_price >= 1),
  sale_price NUMERIC(10, 2) NOT NULL DEFAULT 9.00 CHECK (sale_price >= 1),
  discount_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  discount_end_at TIMESTAMPTZ,
  discount_label TEXT NOT NULL DEFAULT 'Special Offer',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.app_settings (id, original_price, sale_price, discount_enabled, discount_end_at, discount_label)
VALUES (1, 29.00, 9.00, TRUE, NOW() + INTERVAL '2 days', 'Special Offer')
ON CONFLICT (id) DO NOTHING;

-- User learning progress per trick
CREATE TABLE IF NOT EXISTS public.user_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  trick_id UUID NOT NULL REFERENCES public.tricks(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, trick_id)
);

-- Stripe USD payment transaction history
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL DEFAULT 9.00 CHECK (amount > 0),
  payment_type TEXT,
  stripe_session_id TEXT,
  paid_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  includes_ebook BOOLEAN NOT NULL DEFAULT FALSE,
  utm_source TEXT,
  utm_campaign TEXT,
  utm_content TEXT,
  referrer_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS stripe_session_id TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS includes_ebook BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS utm_source TEXT,
  ADD COLUMN IF NOT EXISTS utm_campaign TEXT,
  ADD COLUMN IF NOT EXISTS utm_content TEXT,
  ADD COLUMN IF NOT EXISTS referrer_id TEXT;

-- User feedback & bug reports submitted via the Feedback widget
CREATE TABLE IF NOT EXISTS public.user_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL DEFAULT '',
  sender_email TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'suggestion' CHECK (category IN ('suggestion', 'issue', 'bug', 'other')),
  message TEXT NOT NULL CHECK (char_length(trim(message)) >= 5),
  page_path TEXT NOT NULL DEFAULT '/',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_tricks_category_order ON public.tricks(category_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_progress_user ON public.user_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON public.transactions(status);
CREATE INDEX IF NOT EXISTS idx_transactions_utm_source ON public.transactions(utm_source);
CREATE INDEX IF NOT EXISTS idx_user_feedback_created_at ON public.user_feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_feedback_status ON public.user_feedback(status);

-- ============================================================================
-- 3. Helper Functions & Triggers
-- ============================================================================

-- SECURITY DEFINER helper to check admin role without RLS recursion
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Trigger to automatically create a profiles row on Email or Google OAuth sign-up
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Public RPC for social proof stats without leaking PII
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

-- ============================================================================
-- 4. Row Level Security (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tricks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_feedback ENABLE ROW LEVEL SECURITY;

-- ---- app_settings ----
DROP POLICY IF EXISTS "app_settings_select_all" ON public.app_settings;
CREATE POLICY "app_settings_select_all"
  ON public.app_settings FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "app_settings_admin_update" ON public.app_settings;
CREATE POLICY "app_settings_admin_update"
  ON public.app_settings FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "app_settings_admin_insert" ON public.app_settings;
CREATE POLICY "app_settings_admin_insert"
  ON public.app_settings FOR INSERT
  WITH CHECK (public.is_admin());

-- ---- categories ----
DROP POLICY IF EXISTS "categories_select_all" ON public.categories;
CREATE POLICY "categories_select_all"
  ON public.categories FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "categories_admin_insert" ON public.categories;
CREATE POLICY "categories_admin_insert"
  ON public.categories FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "categories_admin_update" ON public.categories;
CREATE POLICY "categories_admin_update"
  ON public.categories FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "categories_admin_delete" ON public.categories;
CREATE POLICY "categories_admin_delete"
  ON public.categories FOR DELETE
  USING (public.is_admin());

-- ---- tricks ----
DROP POLICY IF EXISTS "tricks_select_all" ON public.tricks;
CREATE POLICY "tricks_select_all"
  ON public.tricks FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "tricks_admin_insert" ON public.tricks;
CREATE POLICY "tricks_admin_insert"
  ON public.tricks FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "tricks_admin_update" ON public.tricks;
CREATE POLICY "tricks_admin_update"
  ON public.tricks FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "tricks_admin_delete" ON public.tricks;
CREATE POLICY "tricks_admin_delete"
  ON public.tricks FOR DELETE
  USING (public.is_admin());

-- ---- profiles ----
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  WITH CHECK (
    auth.uid() = id
    AND role = 'user'
    AND is_lifetime = FALSE
    AND has_ebook = FALSE
  );

-- Only admins (or service_role via Stripe webhook) can update is_lifetime/role
DROP POLICY IF EXISTS "profiles_update_admin_only" ON public.profiles;
CREATE POLICY "profiles_update_admin_only"
  ON public.profiles FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ---- user_progress ----
DROP POLICY IF EXISTS "progress_select_own" ON public.user_progress;
CREATE POLICY "progress_select_own"
  ON public.user_progress FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "progress_insert_own" ON public.user_progress;
CREATE POLICY "progress_insert_own"
  ON public.user_progress FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "progress_delete_own" ON public.user_progress;
CREATE POLICY "progress_delete_own"
  ON public.user_progress FOR DELETE
  USING (auth.uid() = user_id);

-- ---- transactions ----
DROP POLICY IF EXISTS "transactions_select_own_or_admin" ON public.transactions;
CREATE POLICY "transactions_select_own_or_admin"
  ON public.transactions FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

-- ---- user_feedback ----
DROP POLICY IF EXISTS "feedback_insert_any" ON public.user_feedback;
CREATE POLICY "feedback_insert_any"
  ON public.user_feedback FOR INSERT
  WITH CHECK (
    (auth.uid() IS NULL AND user_id IS NULL)
    OR (auth.uid() IS NOT NULL AND (user_id IS NULL OR auth.uid() = user_id))
  );

DROP POLICY IF EXISTS "feedback_select_admin_or_own" ON public.user_feedback;
CREATE POLICY "feedback_select_admin_or_own"
  ON public.user_feedback FOR SELECT
  USING (public.is_admin() OR (auth.uid() IS NOT NULL AND auth.uid() = user_id));

DROP POLICY IF EXISTS "feedback_update_admin_only" ON public.user_feedback;
CREATE POLICY "feedback_update_admin_only"
  ON public.user_feedback FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "feedback_delete_admin_only" ON public.user_feedback;
CREATE POLICY "feedback_delete_admin_only"
  ON public.user_feedback FOR DELETE
  USING (public.is_admin());

-- ============================================================================
-- 5. Schema & Table Grants for PostgREST
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON public.categories, public.tricks, public.app_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories, public.tricks TO authenticated;
GRANT INSERT, UPDATE ON public.app_settings TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.user_progress TO authenticated;
GRANT SELECT ON public.transactions TO authenticated;
GRANT INSERT ON public.user_feedback TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.user_feedback TO authenticated;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- ============================================================================
-- 6. Sync Existing Auth Users Created Before Trigger Setup
-- ============================================================================

INSERT INTO public.profiles (id, email, full_name, avatar_url, role, is_lifetime)
SELECT
  u.id,
  COALESCE(u.email, ''),
  COALESCE(
    u.raw_user_meta_data ->> 'full_name',
    u.raw_user_meta_data ->> 'name',
    split_part(COALESCE(u.email, 'User'), '@', 1)
  ),
  COALESCE(
    u.raw_user_meta_data ->> 'avatar_url',
    u.raw_user_meta_data ->> 'picture'
  ),
  'user',
  FALSE
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- NOTE: Promote Your Account to Admin After Signing In:
-- UPDATE public.profiles
-- SET role = 'admin', is_lifetime = true
-- WHERE email = 'admin@mathtricks.app';
-- ============================================================================

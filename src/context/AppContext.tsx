import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User as SupabaseAuthUser } from '@supabase/supabase-js';
import { APP_CONFIG, IS_LOCAL_PREVIEW, IS_STRIPE_CONFIGURED } from '../lib/config';
import { supabase } from '../lib/supabase';
import {
  createDefaultAppSettings,
  PREVIEW_PROFILES,
  SEED_CATEGORIES,
  SEED_FEEDBACKS,
  SEED_MEMBERS,
  SEED_TRANSACTIONS,
  SEED_TRICKS,
} from '../data/seedData';
import type {
  AppSettings,
  Category,
  FeedbackCategory,
  FeedbackStatus,
  PreviewRolePreset,
  Profile,
  PublicStats,
  ToastMessage,
  Transaction,
  Trick,
  UserFeedback,
} from '../types';
import { formatUsd, slugify } from '../utils/course';
import { getEffectivePricing, type EffectivePricing } from '../utils/pricing';
import {
  captureUtmFromUrl,
  getStoredUtm,
  initTrackingPixels,
  trackInitiateCheckout,
  trackPurchase,
} from '../utils/tracking';

const STORAGE_KEYS = {
  categories: 'mt_preview_categories_v2',
  tricks: 'mt_preview_tricks_v2',
  members: 'mt_preview_members_v2',
  transactions: 'mt_preview_transactions_v2',
  feedbacks: 'mt_preview_feedbacks_v2',
  progress: 'mt_preview_progress_v2', // Record<userId, string[]>
  activeUserId: 'mt_preview_active_user_v2',
  settings: 'mt_preview_settings_v2',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

function deriveNameFromEmail(email: string, providedName?: string): string {
  const cleanName = (providedName ?? '').trim();
  if (cleanName) return cleanName;
  const prefix = email.split('@')[0]?.trim();
  if (!prefix) return 'User';
  return prefix
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 60);
}

function buildFallbackProfile(authUser: SupabaseAuthUser): Profile {
  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const email = authUser.email ?? '';
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    deriveNameFromEmail(email);
  const rawAvatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
    (typeof meta.picture === 'string' && meta.picture.trim()) ||
    null;

  return {
    id: authUser.id,
    email,
    full_name: rawName,
    avatar_url: rawAvatar,
    role: 'user',
    is_lifetime: false,
    has_ebook: false,
    created_at: authUser.created_at ?? new Date().toISOString(),
  };
}

interface TrickInput {
  category_id: string;
  title: string;
  description: string;
  youtube_url: string;
  is_free: boolean;
  sort_order?: number;
  correct_answer?: string;
}

export interface BulkTrickImportInput {
  title: string;
  categoryName: string;
  youtubeUrl: string;
  correctAnswer: string;
  isFree: boolean;
  sortOrder?: number;
}

export interface PaymentStartOptions {
  amount: number;
}

interface AppContextValue {
  isLocalPreview: boolean;
  loading: boolean;
  user: Profile | null;
  categories: Category[];
  tricks: Trick[];
  completedTrickIds: Set<string>;
  members: Profile[];
  transactions: Transaction[];
  feedbacks: UserFeedback[];
  settings: AppSettings;
  pricing: EffectivePricing;
  publicStats: PublicStats;

  // Modals
  authModalOpen: boolean;
  authRedirectPath: string;
  setAuthModalOpen: (open: boolean) => void;
  openAuthModal: (redirectPath?: string) => void;
  checkoutOpen: boolean;
  setCheckoutOpen: (open: boolean) => void;
  openCheckoutFlow: () => void;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Auth
  signInWithGoogle: (redirectPath?: string) => Promise<void>;
  signInWithEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName?: string
  ) => Promise<{ ok: boolean; needsConfirmation?: boolean; error?: string }>;
  signInWithMagicLink: (
    email: string,
    redirectPath?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  switchPreviewRole: (preset: PreviewRolePreset) => void;
  refreshProfile: () => Promise<void>;

  // Learning actions
  toggleTrickCompleted: (trickId: string) => Promise<void>;

  // Feedback
  submitFeedback: (input: {
    category: FeedbackCategory;
    message: string;
    senderName?: string;
    senderEmail?: string;
    pagePath?: string;
  }) => Promise<boolean>;

  // Payment (Stripe Checkout USD — Cards, Apple Pay & Google Pay)
  startPayment: (input: number | PaymentStartOptions) => Promise<boolean>;

  // Admin CRUD
  updateSettings: (next: AppSettings) => Promise<boolean>;
  createCategory: (name: string) => Promise<Category | null>;
  updateCategory: (id: string, updates: { name?: string; sort_order?: number }) => Promise<boolean>;
  deleteCategory: (id: string) => Promise<{ ok: boolean; error?: string }>;
  createTrick: (input: TrickInput) => Promise<boolean>;
  bulkImportTricks: (
    items: BulkTrickImportInput[]
  ) => Promise<{ ok: boolean; importedCount: number; createdCategoriesCount: number }>;
  updateTrick: (id: string, input: Partial<TrickInput>) => Promise<boolean>;
  deleteTrick: (id: string) => Promise<boolean>;
  toggleMemberLifetime: (memberId: string, nextLifetime: boolean) => Promise<boolean>;
  updateFeedbackStatus: (feedbackId: string, status: FeedbackStatus) => Promise<boolean>;
  deleteFeedback: (feedbackId: string) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState<boolean>(!IS_LOCAL_PREVIEW);
  const [categories, setCategories] = useState<Category[]>(() =>
    IS_LOCAL_PREVIEW ? readStorage(STORAGE_KEYS.categories, SEED_CATEGORIES) : []
  );
  const [tricks, setTricks] = useState<Trick[]>(() => {
    if (!IS_LOCAL_PREVIEW) return [];
    const stored = readStorage(STORAGE_KEYS.tricks, SEED_TRICKS);
    const seedAnswerMap = new Map(SEED_TRICKS.map((t) => [t.id, t.correct_answer ?? '']));
    return stored.map((t) => ({
      ...t,
      correct_answer:
        t.correct_answer !== undefined ? t.correct_answer : seedAnswerMap.get(t.id) ?? '',
    }));
  });
  const [members, setMembers] = useState<Profile[]>(() =>
    IS_LOCAL_PREVIEW ? readStorage(STORAGE_KEYS.members, SEED_MEMBERS) : []
  );
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    IS_LOCAL_PREVIEW ? readStorage(STORAGE_KEYS.transactions, SEED_TRANSACTIONS) : []
  );
  const [feedbacks, setFeedbacks] = useState<UserFeedback[]>(() =>
    IS_LOCAL_PREVIEW ? readStorage(STORAGE_KEYS.feedbacks, SEED_FEEDBACKS) : []
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    IS_LOCAL_PREVIEW
      ? readStorage<AppSettings>(STORAGE_KEYS.settings, createDefaultAppSettings())
      : {
          original_price: APP_CONFIG.originalPrice,
          sale_price: APP_CONFIG.lifetimePrice,
          discount_enabled: APP_CONFIG.lifetimePrice < APP_CONFIG.originalPrice,
          discount_end_at: null,
          discount_label: 'Special Offer',
        }
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [remotePublicStats, setRemotePublicStats] = useState<PublicStats | null>(null);

  // Active user in Preview Mode starts as null (guest) unless stored in localStorage
  const [previewUserId, setPreviewUserId] = useState<string | null>(() =>
    IS_LOCAL_PREVIEW ? readStorage<string | null>(STORAGE_KEYS.activeUserId, null) : null
  );
  const [supabaseUser, setSupabaseUser] = useState<Profile | null>(null);

  const [progressMap, setProgressMap] = useState<Record<string, string[]>>(() =>
    IS_LOCAL_PREVIEW
      ? readStorage<Record<string, string[]>>(STORAGE_KEYS.progress, {
          [PREVIEW_PROFILES.lifetime.id]: [
            '22222222-2222-4222-8222-222222222201',
            '22222222-2222-4222-8222-222222222202',
          ],
        })
      : {}
  );
  const [supabaseCompletedIds, setSupabaseCompletedIds] = useState<string[]>([]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authRedirectPath, setAuthRedirectPath] = useState('/learn');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Capture UTM / referral parameters & initialize Meta/TikTok Pixels on boot
  useEffect(() => {
    captureUtmFromUrl();
    initTrackingPixels({
      metaPixelId: APP_CONFIG.metaPixelId,
      tiktokPixelId: APP_CONFIG.tiktokPixelId,
    });
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = generateLocalId('toast');
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const openAuthModal = useCallback((redirectPath = '/learn') => {
    setAuthRedirectPath(redirectPath);
    setAuthModalOpen(true);
  }, []);

  const openCheckoutFlow = useCallback(() => {
    setCheckoutOpen(true);
  }, []);

  // Derive current active profile
  const user: Profile | null = useMemo(() => {
    if (!IS_LOCAL_PREVIEW) return supabaseUser;
    if (!previewUserId) return null;
    return members.find((m) => m.id === previewUserId) ?? null;
  }, [members, previewUserId, supabaseUser]);

  // Derive dynamic social proof stats
  const publicStats: PublicStats = useMemo(() => {
    if (!IS_LOCAL_PREVIEW && remotePublicStats) {
      return {
        total_lifetime_members: remotePublicStats.total_lifetime_members,
        total_tricks: remotePublicStats.total_tricks || tricks.length,
      };
    }
    const localLifetime = members.filter((m) => m.is_lifetime).length;
    return {
      total_lifetime_members: IS_LOCAL_PREVIEW ? Math.max(localLifetime, 128) : localLifetime,
      total_tricks: tricks.length,
    };
  }, [members, remotePublicStats, tricks.length]);

  // Persist local preview state
  useEffect(() => {
    if (!IS_LOCAL_PREVIEW) return;
    writeStorage(STORAGE_KEYS.categories, categories);
  }, [categories]);

  useEffect(() => {
    if (!IS_LOCAL_PREVIEW) return;
    writeStorage(STORAGE_KEYS.tricks, tricks);
  }, [tricks]);

  useEffect(() => {
    if (!IS_LOCAL_PREVIEW) return;
    writeStorage(STORAGE_KEYS.members, members);
  }, [members]);

  useEffect(() => {
    if (!IS_LOCAL_PREVIEW) return;
    writeStorage(STORAGE_KEYS.transactions, transactions);
  }, [transactions]);

  useEffect(() => {
    if (!IS_LOCAL_PREVIEW) return;
    writeStorage(STORAGE_KEYS.feedbacks, feedbacks);
  }, [feedbacks]);

  useEffect(() => {
    if (!IS_LOCAL_PREVIEW) return;
    writeStorage(STORAGE_KEYS.progress, progressMap);
  }, [progressMap]);

  useEffect(() => {
    if (!IS_LOCAL_PREVIEW) return;
    writeStorage(STORAGE_KEYS.activeUserId, previewUserId);
  }, [previewUserId]);

  useEffect(() => {
    if (!IS_LOCAL_PREVIEW) return;
    writeStorage(STORAGE_KEYS.settings, settings);
  }, [settings]);

  // Live 1-second tick for discount countdown when deadline is configured
  useEffect(() => {
    if (!settings.discount_enabled || !settings.discount_end_at) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [settings.discount_enabled, settings.discount_end_at]);

  const pricing = useMemo(() => getEffectivePricing(settings, nowMs), [settings, nowMs]);

  const completedTrickIds = useMemo(() => {
    if (!IS_LOCAL_PREVIEW) {
      return new Set(supabaseCompletedIds);
    }
    const key = user?.id ?? 'guest';
    return new Set(progressMap[key] ?? []);
  }, [progressMap, supabaseCompletedIds, user]);

  // =========================================================================
  // Supabase Live Sync (when VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY exist)
  // =========================================================================
  const loadSupabaseCatalog = useCallback(async () => {
    if (!supabase) return;
    const [catRes, trickRes, settingsRes, statsRes] = await Promise.all([
      supabase.from('categories').select('*').order('sort_order', { ascending: true }),
      supabase.from('tricks').select('*').order('sort_order', { ascending: true }),
      supabase.from('app_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.rpc('get_public_stats'),
    ]);
    if (catRes.data) setCategories(catRes.data as Category[]);
    if (trickRes.data) setTricks(trickRes.data as Trick[]);
    if (settingsRes.data) {
      setSettings({
        original_price: Number(settingsRes.data.original_price) || APP_CONFIG.originalPrice,
        sale_price: Number(settingsRes.data.sale_price) || APP_CONFIG.lifetimePrice,
        discount_enabled: Boolean(settingsRes.data.discount_enabled),
        discount_end_at: settingsRes.data.discount_end_at
          ? String(settingsRes.data.discount_end_at)
          : null,
        discount_label: String(settingsRes.data.discount_label || 'Special Offer'),
      });
    }
    if (!statsRes.error && statsRes.data) {
      const row = Array.isArray(statsRes.data) ? statsRes.data[0] : statsRes.data;
      if (row && typeof row === 'object') {
        const statsRow = row as {
          total_lifetime_members?: unknown;
          total_tricks?: unknown;
        };
        setRemotePublicStats({
          total_lifetime_members: Number(statsRow.total_lifetime_members) || 0,
          total_tricks: Number(statsRow.total_tricks) || (trickRes.data?.length ?? 0),
        });
      }
    }
  }, []);

  const loadSupabaseAdminData = useCallback(async () => {
    if (!supabase) return;
    const [membersRes, txRes, feedbackRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase
        .from('transactions')
        .select('*, profiles:user_id(full_name, email)')
        .order('created_at', { ascending: false }),
      supabase.from('user_feedback').select('*').order('created_at', { ascending: false }),
    ]);

    if (membersRes.data) {
      setMembers(membersRes.data as Profile[]);
    }
    if (txRes.data) {
      const mapped = (txRes.data as Array<Record<string, unknown>>).map((row) => {
        const prof = row.profiles as { full_name?: string; email?: string } | null;
        return {
          id: String(row.id),
          order_id: String(row.order_id),
          user_id: String(row.user_id),
          amount: Number(row.amount),
          payment_type: row.payment_type ? String(row.payment_type) : null,
          status: row.status as Transaction['status'],
          includes_ebook: Boolean(row.includes_ebook),
          utm_source: row.utm_source ? String(row.utm_source) : null,
          utm_campaign: row.utm_campaign ? String(row.utm_campaign) : null,
          utm_content: row.utm_content ? String(row.utm_content) : null,
          referrer_id: row.referrer_id ? String(row.referrer_id) : null,
          created_at: String(row.created_at),
          user_name: prof?.full_name || 'User',
          user_email: prof?.email || '-',
        };
      });
      setTransactions(mapped);
    }
    if (feedbackRes.data) {
      setFeedbacks(feedbackRes.data as UserFeedback[]);
    }
  }, []);

  const syncSupabaseUser = useCallback(
    async (authUser: SupabaseAuthUser | null) => {
      if (!supabase) return;
      if (!authUser) {
        setSupabaseUser(null);
        setSupabaseCompletedIds([]);
        setMembers([]);
        setTransactions([]);
        setFeedbacks([]);
        return;
      }

      const fallbackProfile = buildFallbackProfile(authUser);

      const initialRes = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      let profileData = initialRes.data;

      // Self-heal if trigger didn't create the profile row yet
      if (!profileData && !initialRes.error) {
        const insertRes = await supabase
          .from('profiles')
          .insert({
            id: fallbackProfile.id,
            email: fallbackProfile.email,
            full_name: fallbackProfile.full_name,
            avatar_url: fallbackProfile.avatar_url,
            role: 'user',
            is_lifetime: false,
            has_ebook: false,
          })
          .select('*')
          .maybeSingle();

        if (insertRes.data) {
          profileData = insertRes.data;
        } else {
          const fallbackInsert = await supabase
            .from('profiles')
            .insert({
              id: fallbackProfile.id,
              email: fallbackProfile.email,
              full_name: fallbackProfile.full_name,
              avatar_url: fallbackProfile.avatar_url,
              role: 'user',
              is_lifetime: false,
            })
            .select('*')
            .maybeSingle();

          if (fallbackInsert.data) {
            profileData = fallbackInsert.data;
          } else {
            await new Promise((r) => window.setTimeout(r, 500));
            const retryRes = await supabase
              .from('profiles')
              .select('*')
              .eq('id', authUser.id)
              .maybeSingle();
            profileData = retryRes.data;
          }
        }
      }

      if (profileData) {
        const profile = {
          ...(profileData as Profile),
          full_name:
            (profileData as Profile).full_name?.trim() || fallbackProfile.full_name,
          has_ebook: Boolean((profileData as Profile).has_ebook),
        };
        setSupabaseUser(profile);

        const { data: progressRows } = await supabase
          .from('user_progress')
          .select('trick_id')
          .eq('user_id', authUser.id);

        setSupabaseCompletedIds((progressRows ?? []).map((r) => String(r.trick_id)));

        if (profile.role === 'admin') {
          await loadSupabaseAdminData();
        }
      } else {
        setSupabaseUser(fallbackProfile);
      }
    },
    [loadSupabaseAdminData]
  );

  const refreshProfile = useCallback(async () => {
    if (IS_LOCAL_PREVIEW || !supabase) return;
    const { data } = await supabase.auth.getSession();
    await syncSupabaseUser(data.session?.user ?? null);
  }, [syncSupabaseUser]);

  // Handle Stripe Checkout return query params (?checkout=success or ?checkout=cancelled)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const checkoutStatus = params.get('checkout');
    const orderId = params.get('order_id') ?? undefined;
    if (!checkoutStatus) return;

    params.delete('checkout');
    params.delete('order_id');
    const cleanQuery = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    if (checkoutStatus === 'success') {
      void (async () => {
        if (!IS_LOCAL_PREVIEW && supabase) {
          for (let attempt = 0; attempt < 5; attempt += 1) {
            await refreshProfile();
            await new Promise((r) => window.setTimeout(r, 1000));
          }
        }
        pushToast({
          type: 'success',
          title: 'Payment confirmed! Welcome to MathTricks Lifetime',
          description: orderId
            ? `Order ${orderId} is complete. Every math trick is now unlocked for your account.`
            : 'Every math trick and daily update is now unlocked for your account.',
        });
      })();
    } else if (checkoutStatus === 'cancelled') {
      pushToast({
        type: 'info',
        title: 'Checkout cancelled',
        description: 'No charges were made. You can unlock lifetime access whenever you are ready.',
      });
    }
  }, [pushToast, refreshProfile]);

  useEffect(() => {
    if (IS_LOCAL_PREVIEW || !supabase) return;

    let active = true;
    (async () => {
      setLoading(true);
      try {
        await loadSupabaseCatalog();
        const { data } = await supabase.auth.getSession();
        if (active) {
          await syncSupabaseUser(data.session?.user ?? null);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      if (event === 'SIGNED_IN') {
        void loadSupabaseCatalog();
      }
      void syncSupabaseUser(session?.user ?? null);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadSupabaseCatalog, syncSupabaseUser]);

  // =========================================================================
  // Auth Actions (Google OAuth + Email Password + Email Magic Link / OTP)
  // =========================================================================
  const signInWithGoogle = useCallback(
    async (redirectPath = '/learn') => {
      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: `${window.location.origin}${redirectPath}`,
          },
        });
        if (error) {
          pushToast({
            type: 'error',
            title: 'Google sign-in failed',
            description: error.message,
          });
        }
        return;
      }

      // Local Preview Mode: sign in as Free User (Emma Carter)
      setPreviewUserId(PREVIEW_PROFILES.free.id);
      setAuthModalOpen(false);
      pushToast({
        type: 'success',
        title: 'Signed in with Google',
        description: `Welcome, ${PREVIEW_PROFILES.free.full_name} (Local Preview Mode).`,
      });
    },
    [pushToast]
  );

  const signInWithLocalPreviewEmail = useCallback(
    (email: string, fullName?: string) => {
      const cleanEmail = email.trim().toLowerCase();
      const existing = members.find((m) => m.email.toLowerCase() === cleanEmail);
      if (existing) {
        setPreviewUserId(existing.id);
        setAuthModalOpen(false);
        pushToast({
          type: 'success',
          title: 'Signed in with Email',
          description: `Welcome back, ${existing.full_name} (Local Preview Mode).`,
        });
        return;
      }

      const newProfile: Profile = {
        id: generateLocalId('user'),
        email: cleanEmail,
        full_name: deriveNameFromEmail(cleanEmail, fullName),
        avatar_url: null,
        role: 'user',
        is_lifetime: false,
        has_ebook: false,
        created_at: new Date().toISOString(),
      };
      setMembers((prev) => [newProfile, ...prev]);
      setPreviewUserId(newProfile.id);
      setAuthModalOpen(false);
      pushToast({
        type: 'success',
        title: 'Account ready',
        description: `Welcome, ${newProfile.full_name} (Local Preview Mode).`,
      });
    },
    [members, pushToast]
  );

  const signInWithEmail = useCallback(
    async (
      rawEmail: string,
      password: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const email = rawEmail.trim().toLowerCase();
      if (!email || !email.includes('@')) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (!password || password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          const msg = /invalid login credentials/i.test(error.message)
            ? 'Incorrect email or password. Need an account? Switch to the Sign Up tab.'
            : /email not confirmed/i.test(error.message)
              ? 'Your email is not confirmed yet. Check your inbox/spam or use Email Link.'
              : error.message;
          return { ok: false, error: msg };
        }
        if (data.user) {
          await syncSupabaseUser(data.user);
        }
        setAuthModalOpen(false);
        pushToast({
          type: 'success',
          title: 'Signed in!',
          description: 'Welcome back to MathTricks.',
        });
        return { ok: true };
      }

      signInWithLocalPreviewEmail(email);
      return { ok: true };
    },
    [pushToast, signInWithLocalPreviewEmail, syncSupabaseUser]
  );

  const signUpWithEmail = useCallback(
    async (
      rawEmail: string,
      password: string,
      fullName?: string
    ): Promise<{ ok: boolean; needsConfirmation?: boolean; error?: string }> => {
      const email = rawEmail.trim().toLowerCase();
      if (!email || !email.includes('@')) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (!password || password.length < 6) {
        return { ok: false, error: 'Create a password with at least 6 characters.' };
      }

      const displayName = deriveNameFromEmail(email, fullName);

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: displayName },
            emailRedirectTo: `${window.location.origin}${authRedirectPath}`,
          },
        });
        if (error) {
          const msg = /already registered/i.test(error.message)
            ? 'This email is already registered. Please sign in on the Sign In tab.'
            : error.message;
          return { ok: false, error: msg };
        }

        if (data.session && data.user) {
          await syncSupabaseUser(data.user);
          setAuthModalOpen(false);
          pushToast({
            type: 'success',
            title: 'Account created!',
            description: `Welcome to MathTricks, ${displayName}.`,
          });
          return { ok: true, needsConfirmation: false };
        }

        pushToast({
          type: 'info',
          title: 'Check your email to confirm',
          description: `We sent an activation link to ${email}.`,
        });
        return { ok: true, needsConfirmation: true };
      }

      signInWithLocalPreviewEmail(email, displayName);
      return { ok: true, needsConfirmation: false };
    },
    [authRedirectPath, pushToast, signInWithLocalPreviewEmail, syncSupabaseUser]
  );

  const signInWithMagicLink = useCallback(
    async (
      rawEmail: string,
      redirectPath = '/learn'
    ): Promise<{ ok: boolean; error?: string }> => {
      const email = rawEmail.trim().toLowerCase();
      if (!email || !email.includes('@')) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: `${window.location.origin}${redirectPath}`,
            data: { full_name: deriveNameFromEmail(email) },
          },
        });
        if (error) {
          return { ok: false, error: error.message };
        }
        pushToast({
          type: 'success',
          title: 'Sign-in link sent!',
          description: `Open ${email} and click the link to sign in instantly.`,
        });
        return { ok: true };
      }

      signInWithLocalPreviewEmail(email);
      return { ok: true };
    },
    [pushToast, signInWithLocalPreviewEmail]
  );

  const signOut = useCallback(async () => {
    if (!IS_LOCAL_PREVIEW && supabase) {
      await supabase.auth.signOut();
      setSupabaseUser(null);
      setSupabaseCompletedIds([]);
    } else {
      setPreviewUserId(null);
    }
    pushToast({
      type: 'info',
      title: 'You have been signed out',
    });
  }, [pushToast]);

  const switchPreviewRole = useCallback(
    (preset: PreviewRolePreset) => {
      if (!IS_LOCAL_PREVIEW) return;
      if (preset === 'guest') {
        setPreviewUserId(null);
        pushToast({ type: 'info', title: 'Switched to Guest Mode (Signed Out)' });
        return;
      }
      const target = PREVIEW_PROFILES[preset];
      setPreviewUserId(target.id);
      const label =
        preset === 'admin'
          ? 'Admin'
          : preset === 'lifetime'
            ? 'Lifetime Member'
            : 'Free User';
      pushToast({
        type: 'info',
        title: `Switched role to ${label}`,
        description: `${target.full_name} (${target.email})`,
      });
    },
    [pushToast]
  );

  // =========================================================================
  // Learning Progress
  // =========================================================================
  const toggleTrickCompleted = useCallback(
    async (trickId: string) => {
      const isDone = completedTrickIds.has(trickId);

      if (!IS_LOCAL_PREVIEW && supabase && user) {
        if (isDone) {
          const { error } = await supabase
            .from('user_progress')
            .delete()
            .eq('user_id', user.id)
            .eq('trick_id', trickId);
          if (!error) {
            setSupabaseCompletedIds((prev) => prev.filter((id) => id !== trickId));
            pushToast({ type: 'info', title: 'Marked as incomplete' });
          }
        } else {
          const { error } = await supabase
            .from('user_progress')
            .insert({ user_id: user.id, trick_id: trickId });
          if (!error) {
            setSupabaseCompletedIds((prev) => [...prev, trickId]);
            pushToast({ type: 'success', title: 'Trick marked as completed!' });
          }
        }
        return;
      }

      // Local Preview Mode
      const key = user?.id ?? 'guest';
      setProgressMap((prev) => {
        const current = new Set(prev[key] ?? []);
        if (current.has(trickId)) {
          current.delete(trickId);
        } else {
          current.add(trickId);
        }
        return { ...prev, [key]: Array.from(current) };
      });
      pushToast({
        type: isDone ? 'info' : 'success',
        title: isDone ? 'Marked as incomplete' : 'Nice! Trick marked as completed',
      });
    },
    [completedTrickIds, pushToast, user]
  );

  // =========================================================================
  // Payment (Stripe Checkout USD Live + Local Preview Instant Simulation)
  // =========================================================================
  const startPayment = useCallback(
    async (input: number | PaymentStartOptions): Promise<boolean> => {
      if (!user) {
        openAuthModal('/learn');
        pushToast({
          type: 'info',
          title: 'Please sign in first',
          description: 'Your lifetime access will be permanently linked to your account.',
        });
        return false;
      }

      const opts: PaymentStartOptions =
        typeof input === 'number' ? { amount: input } : input;
      const wasAlreadyLifetime = Boolean(user.is_lifetime || user.role === 'admin');
      const totalAmount = roundUsd(Number(opts.amount));

      if (!Number.isFinite(totalAmount) || totalAmount < 1) {
        pushToast({
          type: 'error',
          title: 'Invalid support amount',
          description: 'Please enter at least $1 USD to continue.',
        });
        return false;
      }

      if (totalAmount > 10_000) {
        pushToast({
          type: 'error',
          title: 'Amount exceeds limit',
          description: 'Maximum support amount per transaction is $10,000 USD.',
        });
        return false;
      }

      const utm = getStoredUtm();
      const safeReferrerId = utm?.ref && utm.ref !== user.id ? utm.ref : null;

      trackInitiateCheckout({
        value: totalAmount,
        currency: 'USD',
      });

      // Live Supabase + Stripe Checkout Flow
      if (!IS_LOCAL_PREVIEW) {
        if (!IS_STRIPE_CONFIGURED || !supabase) {
          pushToast({
            type: 'error',
            title: 'Payment setup incomplete',
            description:
              'Stripe environment variables are not configured on the server yet. Please contact support.',
          });
          return false;
        }
        const sb = supabase;

        try {
          const { data: sessionData } = await sb.auth.getSession();
          const accessToken = sessionData.session?.access_token;
          if (!accessToken) {
            throw new Error('Your session expired. Please sign in again.');
          }

          const res = await fetch('/api/stripe/create-checkout-session', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              amount: totalAmount,
              returnUrl: `${window.location.origin}/learn`,
              utmSource: utm?.utm_source ?? undefined,
              utmCampaign: utm?.utm_campaign ?? undefined,
              utmContent: utm?.utm_content ?? undefined,
              referrerId: safeReferrerId ?? undefined,
            }),
          });

          const payload = (await res.json()) as {
            checkoutUrl?: string;
            orderId?: string;
            error?: string;
          };
          if (!res.ok || !payload.checkoutUrl) {
            throw new Error(payload.error || 'Unable to start Stripe Checkout.');
          }

          window.location.assign(payload.checkoutUrl);
          return true;
        } catch (err) {
          pushToast({
            type: 'error',
            title: 'Could not start checkout',
            description: err instanceof Error ? err.message : 'Network error occurred.',
          });
          return false;
        }
      }

      // Local Preview Mode: Instant Stripe USD Payment Simulation
      const orderId = `MT-${Math.floor(Date.now() / 1000)}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

      const newTx: Transaction = {
        id: generateLocalId('tx'),
        order_id: orderId,
        user_id: user.id,
        user_name: user.full_name,
        user_email: user.email,
        amount: totalAmount,
        payment_type: 'card',
        status: 'paid',
        utm_source: utm?.utm_source ?? 'direct',
        utm_campaign: utm?.utm_campaign ?? null,
        utm_content: utm?.utm_content ?? null,
        referrer_id: safeReferrerId,
        created_at: new Date().toISOString(),
      };

      setTransactions((prev) => [newTx, ...prev]);
      setMembers((prev) =>
        prev.map((m) =>
          m.id === user.id
            ? {
                ...m,
                is_lifetime: true,
              }
            : m
        )
      );
      trackPurchase({
        value: totalAmount,
        currency: 'USD',
        orderId,
        contentName: 'MathTricks Lifetime Access',
      });
      setCheckoutOpen(false);
      pushToast({
        type: 'success',
        title: wasAlreadyLifetime
          ? `Thank you for your ${formatUsd(totalAmount)} support!`
          : `${formatUsd(totalAmount)} payment confirmed!`,
        description:
          'Welcome to MathTricks Lifetime! Every module and math trick is now unlocked forever.',
      });
      return true;
    },
    [openAuthModal, pushToast, user]
  );

  // =========================================================================
  // Admin CRUD Actions
  // =========================================================================
  const updateSettings = useCallback(
    async (next: AppSettings): Promise<boolean> => {
      const clean: AppSettings = {
        original_price: Math.max(1, roundUsd(Number(next.original_price) || 29)),
        sale_price: Math.max(1, roundUsd(Number(next.sale_price) || 9)),
        discount_enabled: Boolean(next.discount_enabled),
        discount_end_at: next.discount_end_at ? new Date(next.discount_end_at).toISOString() : null,
        discount_label: next.discount_label?.trim() || 'Special Offer',
        updated_at: new Date().toISOString(),
      };

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase.from('app_settings').upsert({
          id: 1,
          original_price: clean.original_price,
          sale_price: clean.sale_price,
          discount_enabled: clean.discount_enabled,
          discount_end_at: clean.discount_end_at,
          discount_label: clean.discount_label,
          updated_at: clean.updated_at,
        });
        if (error) {
          pushToast({
            type: 'error',
            title: 'Failed to save pricing & discount settings',
            description: error.message,
          });
          return false;
        }
      }

      setSettings(clean);
      setNowMs(Date.now());
      pushToast({
        type: 'success',
        title: 'Pricing & countdown settings saved',
        description: 'Changes are live immediately on the landing page and checkout.',
      });
      return true;
    },
    [pushToast]
  );

  const createCategory = useCallback(
    async (name: string): Promise<Category | null> => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const nextOrder =
        categories.reduce((max, c) => Math.max(max, c.sort_order), 0) + 1;
      const baseSlug = slugify(trimmed) || `module-${Date.now()}`;
      const uniqueSlug = categories.some((c) => c.slug === baseSlug)
        ? `${baseSlug}-${Date.now().toString().slice(-4)}`
        : baseSlug;

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { data, error } = await supabase
          .from('categories')
          .insert({ name: trimmed, slug: uniqueSlug, sort_order: nextOrder })
          .select('*')
          .single();
        if (error || !data) {
          pushToast({
            type: 'error',
            title: 'Failed to add category',
            description: error?.message,
          });
          return null;
        }
        const created = data as Category;
        setCategories((prev) => [...prev, created]);
        pushToast({ type: 'success', title: `Category "${trimmed}" added` });
        return created;
      }

      const created: Category = {
        id: generateLocalId('cat'),
        name: trimmed,
        slug: uniqueSlug,
        sort_order: nextOrder,
        created_at: new Date().toISOString(),
      };
      setCategories((prev) => [...prev, created]);
      pushToast({ type: 'success', title: `Category "${trimmed}" added` });
      return created;
    },
    [categories, pushToast]
  );

  const updateCategory = useCallback(
    async (id: string, updates: { name?: string; sort_order?: number }): Promise<boolean> => {
      const payload: Partial<Category> = {};
      if (updates.name !== undefined) {
        const trimmed = updates.name.trim();
        if (!trimmed) return false;
        payload.name = trimmed;
        payload.slug = slugify(trimmed) || `module-${Date.now()}`;
      }
      if (updates.sort_order !== undefined) {
        payload.sort_order = updates.sort_order;
      }

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase.from('categories').update(payload).eq('id', id);
        if (error) {
          pushToast({ type: 'error', title: 'Failed to update category', description: error.message });
          return false;
        }
      }

      setCategories((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...payload } : c))
      );
      pushToast({ type: 'success', title: 'Category updated' });
      return true;
    },
    [pushToast]
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      const count = tricks.filter((t) => t.category_id === id).length;
      if (count > 0) {
        const errorMsg = `This category still contains ${count} trick${count === 1 ? '' : 's'}. Move or delete them first.`;
        pushToast({ type: 'error', title: 'Cannot delete category', description: errorMsg });
        return { ok: false, error: errorMsg };
      }

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase.from('categories').delete().eq('id', id);
        if (error) {
          pushToast({ type: 'error', title: 'Failed to delete category', description: error.message });
          return { ok: false, error: error.message };
        }
      }

      setCategories((prev) => prev.filter((c) => c.id !== id));
      pushToast({ type: 'success', title: 'Category deleted' });
      return { ok: true };
    },
    [pushToast, tricks]
  );

  const createTrick = useCallback(
    async (input: TrickInput): Promise<boolean> => {
      const catTricks = tricks.filter((t) => t.category_id === input.category_id);
      const nextOrder =
        input.sort_order ?? catTricks.reduce((max, t) => Math.max(max, t.sort_order), 0) + 1;

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { data, error } = await supabase
          .from('tricks')
          .insert({
            category_id: input.category_id,
            title: input.title.trim(),
            description: input.description.trim(),
            youtube_url: input.youtube_url.trim(),
            is_free: input.is_free,
            sort_order: nextOrder,
            correct_answer: (input.correct_answer ?? '').trim(),
          })
          .select('*')
          .single();
        if (error || !data) {
          pushToast({ type: 'error', title: 'Failed to add trick', description: error?.message });
          return false;
        }
        setTricks((prev) => [...prev, data as Trick]);
        pushToast({ type: 'success', title: 'New trick saved' });
        return true;
      }

      const created: Trick = {
        id: generateLocalId('trick'),
        category_id: input.category_id,
        title: input.title.trim(),
        description: input.description.trim(),
        youtube_url: input.youtube_url.trim(),
        is_free: input.is_free,
        sort_order: nextOrder,
        correct_answer: (input.correct_answer ?? '').trim(),
        created_at: new Date().toISOString(),
      };
      setTricks((prev) => [...prev, created]);
      pushToast({ type: 'success', title: 'New trick added' });
      return true;
    },
    [pushToast, tricks]
  );

  const bulkImportTricks = useCallback(
    async (
      items: BulkTrickImportInput[]
    ): Promise<{ ok: boolean; importedCount: number; createdCategoriesCount: number }> => {
      if (items.length === 0) {
        return { ok: false, importedCount: 0, createdCategoriesCount: 0 };
      }

      const categoryByKey = new Map<string, Category>();
      const usedSlugs = new Set<string>();
      let nextCatOrder = 1;

      categories.forEach((cat) => {
        categoryByKey.set(cat.name.trim().toLowerCase(), cat);
        usedSlugs.add(cat.slug);
        if (cat.sort_order >= nextCatOrder) {
          nextCatOrder = cat.sort_order + 1;
        }
      });

      const missingCategoryNames: string[] = [];
      items.forEach((item) => {
        const cleanName = item.categoryName.trim();
        const key = cleanName.toLowerCase();
        if (cleanName && !categoryByKey.has(key)) {
          if (!missingCategoryNames.some((n) => n.toLowerCase() === key)) {
            missingCategoryNames.push(cleanName);
          }
        }
      });

      let createdCategories: Category[] = [];
      if (missingCategoryNames.length > 0) {
        const newCatPayloads = missingCategoryNames.map((name, idx) => {
          const baseSlug = slugify(name) || `module-${Date.now()}-${idx + 1}`;
          let uniqueSlug = baseSlug;
          let suffix = 2;
          while (usedSlugs.has(uniqueSlug)) {
            uniqueSlug = `${baseSlug}-${suffix}`;
            suffix += 1;
          }
          usedSlugs.add(uniqueSlug);
          return {
            name,
            slug: uniqueSlug,
            sort_order: nextCatOrder + idx,
          };
        });

        if (!IS_LOCAL_PREVIEW && supabase) {
          const { data, error } = await supabase
            .from('categories')
            .insert(newCatPayloads)
            .select('*');
          if (error || !data) {
            pushToast({
              type: 'error',
              title: 'Failed to create new categories during import',
              description: error?.message,
            });
            return { ok: false, importedCount: 0, createdCategoriesCount: 0 };
          }
          createdCategories = data as Category[];
        } else {
          createdCategories = newCatPayloads.map((payload) => ({
            id: generateLocalId('cat'),
            name: payload.name,
            slug: payload.slug,
            sort_order: payload.sort_order,
            created_at: new Date().toISOString(),
          }));
        }

        createdCategories.forEach((cat) => {
          categoryByKey.set(cat.name.trim().toLowerCase(), cat);
        });
        setCategories((prev) => [...prev, ...createdCategories]);
      }

      const catMaxOrder = new Map<string, number>();
      tricks.forEach((t) => {
        const prevMax = catMaxOrder.get(t.category_id) ?? 0;
        if (t.sort_order > prevMax) {
          catMaxOrder.set(t.category_id, t.sort_order);
        }
      });

      const trickPayloads = items.map((item) => {
        const cat = categoryByKey.get(item.categoryName.trim().toLowerCase());
        const targetCategoryId = cat?.id ?? categories[0]?.id ?? '';
        const currentMax = catMaxOrder.get(targetCategoryId) ?? 0;
        const resolvedOrder =
          item.sortOrder !== undefined ? item.sortOrder : currentMax + 1;
        if (resolvedOrder > currentMax) {
          catMaxOrder.set(targetCategoryId, resolvedOrder);
        }

        return {
          category_id: targetCategoryId,
          title: item.title.trim(),
          description: '',
          youtube_url: item.youtubeUrl.trim(),
          is_free: item.isFree,
          sort_order: resolvedOrder,
          correct_answer: item.correctAnswer.trim(),
        };
      });

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { data, error } = await supabase
          .from('tricks')
          .insert(trickPayloads)
          .select('*');
        if (error || !data) {
          pushToast({
            type: 'error',
            title: 'Failed to import tricks from spreadsheet',
            description: error?.message,
          });
          return {
            ok: false,
            importedCount: 0,
            createdCategoriesCount: createdCategories.length,
          };
        }
        setTricks((prev) => [...prev, ...(data as Trick[])]);
      } else {
        const nowIso = new Date().toISOString();
        const createdTricks: Trick[] = trickPayloads.map((payload) => ({
          id: generateLocalId('trick'),
          category_id: payload.category_id,
          title: payload.title,
          description: payload.description,
          youtube_url: payload.youtube_url,
          is_free: payload.is_free,
          sort_order: payload.sort_order,
          correct_answer: payload.correct_answer,
          created_at: nowIso,
        }));
        setTricks((prev) => [...prev, ...createdTricks]);
      }

      pushToast({
        type: 'success',
        title: `Imported ${items.length} new trick${items.length === 1 ? '' : 's'}`,
        description:
          createdCategories.length > 0
            ? `${createdCategories.length} new module categor${createdCategories.length === 1 ? 'y was' : 'ies were'} created automatically.`
            : 'All spreadsheet rows have been added to the catalog.',
      });

      return {
        ok: true,
        importedCount: items.length,
        createdCategoriesCount: createdCategories.length,
      };
    },
    [categories, pushToast, tricks]
  );

  const updateTrick = useCallback(
    async (id: string, input: Partial<TrickInput>): Promise<boolean> => {
      const clean: Partial<Trick> = {};
      if (input.category_id !== undefined) clean.category_id = input.category_id;
      if (input.title !== undefined) clean.title = input.title.trim();
      if (input.description !== undefined) clean.description = input.description.trim();
      if (input.youtube_url !== undefined) clean.youtube_url = input.youtube_url.trim();
      if (input.is_free !== undefined) clean.is_free = input.is_free;
      if (input.sort_order !== undefined) clean.sort_order = input.sort_order;
      if (input.correct_answer !== undefined) clean.correct_answer = input.correct_answer.trim();

      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase.from('tricks').update(clean).eq('id', id);
        if (error) {
          pushToast({ type: 'error', title: 'Failed to update trick', description: error.message });
          return false;
        }
      }

      setTricks((prev) => prev.map((t) => (t.id === id ? { ...t, ...clean } : t)));
      pushToast({ type: 'success', title: 'Trick changes saved' });
      return true;
    },
    [pushToast]
  );

  const deleteTrick = useCallback(
    async (id: string): Promise<boolean> => {
      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase.from('tricks').delete().eq('id', id);
        if (error) {
          pushToast({ type: 'error', title: 'Failed to delete trick', description: error.message });
          return false;
        }
      }

      setTricks((prev) => prev.filter((t) => t.id !== id));
      pushToast({ type: 'info', title: 'Trick deleted' });
      return true;
    },
    [pushToast]
  );

  const toggleMemberLifetime = useCallback(
    async (memberId: string, nextLifetime: boolean): Promise<boolean> => {
      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase
          .from('profiles')
          .update({ is_lifetime: nextLifetime })
          .eq('id', memberId);
        if (error) {
          pushToast({
            type: 'error',
            title: 'Failed to update member status',
            description: error.message,
          });
          return false;
        }
      }

      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, is_lifetime: nextLifetime } : m))
      );
      if (supabaseUser && supabaseUser.id === memberId) {
        setSupabaseUser({ ...supabaseUser, is_lifetime: nextLifetime });
      }
      pushToast({
        type: 'success',
        title: nextLifetime ? 'Status changed to Lifetime Member' : 'Status changed to Free User',
      });
      return true;
    },
    [pushToast, supabaseUser]
  );

  const submitFeedback = useCallback(
    async (input: {
      category: FeedbackCategory;
      message: string;
      senderName?: string;
      senderEmail?: string;
      pagePath?: string;
    }): Promise<boolean> => {
      const cleanMessage = input.message.trim();
      if (cleanMessage.length < 5) {
        pushToast({
          type: 'error',
          title: 'Message is too short',
          description: 'Please write at least 5 characters so we can understand your feedback.',
        });
        return false;
      }

      const senderName =
        (user?.full_name || input.senderName || '').trim() || 'Guest';
      const senderEmail = (user?.email || input.senderEmail || '').trim();
      const pagePath =
        input.pagePath ||
        (typeof window !== 'undefined' ? window.location.pathname : '/');

      if (!IS_LOCAL_PREVIEW && supabase) {
        const payload = {
          user_id: user?.id ?? null,
          sender_name: senderName,
          sender_email: senderEmail,
          category: input.category,
          message: cleanMessage,
          page_path: pagePath,
          status: 'new' as const,
        };

        let { error } = await supabase.from('user_feedback').insert(payload);

        if (error && error.code === '23503' && payload.user_id) {
          const retry = await supabase
            .from('user_feedback')
            .insert({ ...payload, user_id: null });
          error = retry.error;
        }

        if (error) {
          pushToast({
            type: 'error',
            title: 'Failed to send feedback',
            description:
              error.code === '42P01'
                ? 'The user_feedback table is missing in Supabase. Re-run supabase/schema.sql.'
                : error.message,
          });
          return false;
        }

        if (user?.role === 'admin') {
          await loadSupabaseAdminData();
        }
      } else {
        const created: UserFeedback = {
          id: generateLocalId('fb'),
          user_id: user?.id ?? null,
          sender_name: senderName,
          sender_email: senderEmail,
          category: input.category,
          message: cleanMessage,
          page_path: pagePath,
          status: 'new',
          created_at: new Date().toISOString(),
        };
        setFeedbacks((prev) => [created, ...prev]);
      }

      pushToast({
        type: 'success',
        title: 'Thank you for your feedback!',
        description: 'We received your message and will review it shortly.',
      });
      return true;
    },
    [loadSupabaseAdminData, pushToast, user]
  );

  const updateFeedbackStatus = useCallback(
    async (feedbackId: string, status: FeedbackStatus): Promise<boolean> => {
      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase
          .from('user_feedback')
          .update({ status })
          .eq('id', feedbackId);
        if (error) {
          pushToast({
            type: 'error',
            title: 'Failed to update feedback status',
            description: error.message,
          });
          return false;
        }
      }

      setFeedbacks((prev) =>
        prev.map((item) => (item.id === feedbackId ? { ...item, status } : item))
      );
      pushToast({
        type: 'success',
        title: 'Feedback status updated',
      });
      return true;
    },
    [pushToast]
  );

  const deleteFeedback = useCallback(
    async (feedbackId: string): Promise<boolean> => {
      if (!IS_LOCAL_PREVIEW && supabase) {
        const { error } = await supabase.from('user_feedback').delete().eq('id', feedbackId);
        if (error) {
          pushToast({
            type: 'error',
            title: 'Failed to delete feedback',
            description: error.message,
          });
          return false;
        }
      }

      setFeedbacks((prev) => prev.filter((item) => item.id !== feedbackId));
      pushToast({ type: 'info', title: 'Feedback deleted' });
      return true;
    },
    [pushToast]
  );

  const value: AppContextValue = {
    isLocalPreview: IS_LOCAL_PREVIEW,
    loading,
    user,
    categories,
    tricks,
    completedTrickIds,
    members,
    transactions,
    feedbacks,
    settings,
    pricing,
    publicStats,
    authModalOpen,
    authRedirectPath,
    setAuthModalOpen,
    openAuthModal,
    checkoutOpen,
    setCheckoutOpen,
    openCheckoutFlow,
    toasts,
    pushToast,
    dismissToast,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signInWithMagicLink,
    signOut,
    switchPreviewRole,
    refreshProfile,
    toggleTrickCompleted,
    submitFeedback,
    startPayment,
    updateSettings,
    createCategory,
    updateCategory,
    deleteCategory,
    createTrick,
    bulkImportTricks,
    updateTrick,
    deleteTrick,
    toggleMemberLifetime,
    updateFeedbackStatus,
    deleteFeedback,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider.');
  }
  return ctx;
}

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, setInMemoryAuthToken } from '../lib/api';
import { APP_CONFIG } from '../lib/config';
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
  progress: 'mt_preview_progress_v2',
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
  if (!prefix) return 'Learner';
  return prefix
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 60);
}

interface BootstrapResponse {
  mode: 'mongodb' | 'local_preview';
  googleOAuthEnabled?: boolean;
  lemonSqueezyEnabled?: boolean;
  categories?: Category[];
  tricks?: Trick[];
  settings?: AppSettings;
  publicStats?: PublicStats;
  user?: Profile | null;
  completedTrickIds?: string[];
}

interface AdminOverviewResponse {
  members: Profile[];
  transactions: Transaction[];
  feedbacks: UserFeedback[];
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
  googleOAuthEnabled: boolean;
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

  // Payment (Lemon Squeezy USD — Cards, PayPal, Apple Pay & Google Pay)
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

function loadInitialPreviewTricks(): Trick[] {
  const stored = readStorage(STORAGE_KEYS.tricks, SEED_TRICKS);
  const seedAnswerMap = new Map(SEED_TRICKS.map((t) => [t.id, t.correct_answer ?? '']));
  return stored.map((t) => ({
    ...t,
    correct_answer:
      t.correct_answer !== undefined ? t.correct_answer : seedAnswerMap.get(t.id) ?? '',
  }));
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [backendMode, setBackendMode] = useState<'loading' | 'mongodb' | 'local_preview'>('loading');
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState<boolean>(false);
  const [lemonSqueezyEnabled, setLemonSqueezyEnabled] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const isLocalPreview = backendMode === 'local_preview';

  const [categories, setCategories] = useState<Category[]>(() =>
    readStorage(STORAGE_KEYS.categories, SEED_CATEGORIES)
  );
  const [tricks, setTricks] = useState<Trick[]>(() => loadInitialPreviewTricks());
  const [members, setMembers] = useState<Profile[]>(() =>
    readStorage(STORAGE_KEYS.members, SEED_MEMBERS)
  );
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    readStorage(STORAGE_KEYS.transactions, SEED_TRANSACTIONS)
  );
  const [feedbacks, setFeedbacks] = useState<UserFeedback[]>(() =>
    readStorage(STORAGE_KEYS.feedbacks, SEED_FEEDBACKS)
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    readStorage<AppSettings>(STORAGE_KEYS.settings, createDefaultAppSettings())
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [remotePublicStats, setRemotePublicStats] = useState<PublicStats | null>(null);

  const [previewUserId, setPreviewUserId] = useState<string | null>(() =>
    readStorage<string | null>(STORAGE_KEYS.activeUserId, null)
  );
  const [remoteUser, setRemoteUser] = useState<Profile | null>(null);

  const [progressMap, setProgressMap] = useState<Record<string, string[]>>(() =>
    readStorage<Record<string, string[]>>(STORAGE_KEYS.progress, {
      [PREVIEW_PROFILES.lifetime.id]: [
        '22222222-2222-4222-8222-222222222201',
        '22222222-2222-4222-8222-222222222202',
      ],
    })
  );
  const [remoteCompletedIds, setRemoteCompletedIds] = useState<string[]>([]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authRedirectPath, setAuthRedirectPath] = useState('/learn');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const oauthPopupRef = useRef<Window | null>(null);
  const oauthPollRef = useRef<number | null>(null);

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

  const loadAdminOverview = useCallback(async () => {
    const res = await apiRequest<AdminOverviewResponse>('/api/admin/overview');
    if (res.ok) {
      setMembers(res.data.members);
      setTransactions(res.data.transactions);
      setFeedbacks(res.data.feedbacks);
    }
  }, []);

  const loadBootstrap = useCallback(async (): Promise<BootstrapResponse | null> => {
    const res = await apiRequest<BootstrapResponse>('/api/bootstrap');
    if (!res.ok) {
      setBackendMode('local_preview');
      return null;
    }

    const data = res.data;
    setGoogleOAuthEnabled(Boolean(data.googleOAuthEnabled));
    setLemonSqueezyEnabled(Boolean(data.lemonSqueezyEnabled));

    if (data.mode === 'mongodb') {
      setBackendMode('mongodb');
      setCategories(data.categories ?? []);
      setTricks(data.tricks ?? []);
      if (data.settings) setSettings(data.settings);
      if (data.publicStats) setRemotePublicStats(data.publicStats);
      setRemoteUser(data.user ?? null);
      setRemoteCompletedIds(data.completedTrickIds ?? []);

      if (data.user?.role === 'admin') {
        await loadAdminOverview();
      } else {
        setMembers([]);
        setTransactions([]);
        setFeedbacks([]);
      }
    } else {
      setBackendMode('local_preview');
    }

    return data;
  }, [loadAdminOverview]);

  // Initial bootstrap on mount
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        await loadBootstrap();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadBootstrap]);

  // Derive current active profile
  const user: Profile | null = useMemo(() => {
    if (!isLocalPreview) return remoteUser;
    if (!previewUserId) return null;
    return members.find((m) => m.id === previewUserId) ?? null;
  }, [isLocalPreview, members, previewUserId, remoteUser]);

  // Derive dynamic social proof stats
  const publicStats: PublicStats = useMemo(() => {
    if (!isLocalPreview && remotePublicStats) {
      return {
        total_lifetime_members: remotePublicStats.total_lifetime_members,
        total_tricks: remotePublicStats.total_tricks || tricks.length,
      };
    }
    const localLifetime = members.filter((m) => m.is_lifetime).length;
    return {
      total_lifetime_members: isLocalPreview ? Math.max(localLifetime, 128) : localLifetime,
      total_tricks: tricks.length,
    };
  }, [isLocalPreview, members, remotePublicStats, tricks.length]);

  // Persist local preview state only when in local_preview mode
  useEffect(() => {
    if (!isLocalPreview) return;
    writeStorage(STORAGE_KEYS.categories, categories);
  }, [categories, isLocalPreview]);

  useEffect(() => {
    if (!isLocalPreview) return;
    writeStorage(STORAGE_KEYS.tricks, tricks);
  }, [tricks, isLocalPreview]);

  useEffect(() => {
    if (!isLocalPreview) return;
    writeStorage(STORAGE_KEYS.members, members);
  }, [members, isLocalPreview]);

  useEffect(() => {
    if (!isLocalPreview) return;
    writeStorage(STORAGE_KEYS.transactions, transactions);
  }, [transactions, isLocalPreview]);

  useEffect(() => {
    if (!isLocalPreview) return;
    writeStorage(STORAGE_KEYS.feedbacks, feedbacks);
  }, [feedbacks, isLocalPreview]);

  useEffect(() => {
    if (!isLocalPreview) return;
    writeStorage(STORAGE_KEYS.progress, progressMap);
  }, [progressMap, isLocalPreview]);

  useEffect(() => {
    if (!isLocalPreview) return;
    writeStorage(STORAGE_KEYS.activeUserId, previewUserId);
  }, [previewUserId, isLocalPreview]);

  useEffect(() => {
    if (!isLocalPreview) return;
    writeStorage(STORAGE_KEYS.settings, settings);
  }, [settings, isLocalPreview]);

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
    if (!isLocalPreview) {
      return new Set(remoteCompletedIds);
    }
    const key = user?.id ?? 'guest';
    return new Set(progressMap[key] ?? []);
  }, [isLocalPreview, progressMap, remoteCompletedIds, user]);

  const refreshProfile = useCallback(async () => {
    if (isLocalPreview) return;
    await loadBootstrap();
  }, [isLocalPreview, loadBootstrap]);

  // Handle Lemon Squeezy checkout return query params (?checkout=success or ?checkout=cancelled)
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
        if (!isLocalPreview) {
          for (let attempt = 0; attempt < 5; attempt += 1) {
            await loadBootstrap();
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
  }, [isLocalPreview, loadBootstrap, pushToast]);

  // Google OAuth popup message listener (strictly validates exact origin + popup source)
  const stopOAuthPolling = useCallback(() => {
    if (oauthPollRef.current !== null) {
      window.clearInterval(oauthPollRef.current);
      oauthPollRef.current = null;
    }
  }, []);

  useEffect(() => {
    const handleOAuthMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!oauthPopupRef.current || event.source !== oauthPopupRef.current) return;

      const data = event.data as { type?: string; error?: string } | null;
      if (data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopOAuthPolling();
        oauthPopupRef.current = null;
        void (async () => {
          await loadBootstrap();
          setAuthModalOpen(false);
          pushToast({
            type: 'success',
            title: 'Signed in with Google',
            description: 'Welcome to MathTricks!',
          });
        })();
      } else if (data?.type === 'OAUTH_AUTH_ERROR') {
        stopOAuthPolling();
        oauthPopupRef.current = null;
        pushToast({
          type: 'error',
          title: 'Google sign-in failed',
          description: data.error || 'Please try again.',
        });
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => {
      window.removeEventListener('message', handleOAuthMessage);
      stopOAuthPolling();
    };
  }, [loadBootstrap, pushToast, stopOAuthPolling]);

  // =========================================================================
  // Auth Actions (MongoDB Email/Password + Google OAuth Popup + Preview Mode)
  // =========================================================================
  const signInWithGoogle = useCallback(
    async (_redirectPath = '/learn') => {
      if (!isLocalPreview) {
        const res = await apiRequest<{ url: string }>('/api/auth/google/url');
        if (!res.ok || !res.data.url) {
          pushToast({
            type: 'error',
            title: 'Google sign-in unavailable',
            description: !res.ok
              ? res.error
              : 'Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET or sign in with Email.',
          });
          return;
        }

        const popup = window.open(res.data.url, 'google_oauth_popup', 'width=540,height=680');
        if (!popup) {
          pushToast({
            type: 'error',
            title: 'Popup blocked',
            description: 'Please allow popups for this site to continue with Google.',
          });
          return;
        }

        oauthPopupRef.current = popup;
        stopOAuthPolling();
        oauthPollRef.current = window.setInterval(async () => {
          if (!popup.closed) return;
          stopOAuthPolling();
          oauthPopupRef.current = null;
          const booted = await loadBootstrap();
          if (booted?.user) {
            setAuthModalOpen(false);
            pushToast({
              type: 'success',
              title: 'Signed in with Google',
              description: `Welcome, ${booted.user.full_name}.`,
            });
          }
        }, 500);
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
    [isLocalPreview, loadBootstrap, pushToast, stopOAuthPolling]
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

      if (!isLocalPreview) {
        const res = await apiRequest<{ user: Profile; token?: string }>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        if (!res.ok) {
          return { ok: false, error: res.error };
        }
        if (res.data.token) {
          setInMemoryAuthToken(res.data.token);
        }
        await loadBootstrap();
        setAuthModalOpen(false);
        pushToast({
          type: 'success',
          title: 'Signed in!',
          description: `Welcome back, ${res.data.user.full_name}.`,
        });
        return { ok: true };
      }

      signInWithLocalPreviewEmail(email);
      return { ok: true };
    },
    [isLocalPreview, loadBootstrap, pushToast, signInWithLocalPreviewEmail]
  );

  const signUpWithEmail = useCallback(
    async (
      rawEmail: string,
      password: string,
      fullName?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const email = rawEmail.trim().toLowerCase();
      if (!email || !email.includes('@')) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (!password || password.length < 6) {
        return { ok: false, error: 'Create a password with at least 6 characters.' };
      }

      const displayName = deriveNameFromEmail(email, fullName);

      if (!isLocalPreview) {
        const res = await apiRequest<{ user: Profile; token?: string }>('/api/auth/signup', {
          method: 'POST',
          body: { email, password, fullName: displayName },
        });
        if (!res.ok) {
          return { ok: false, error: res.error };
        }
        if (res.data.token) {
          setInMemoryAuthToken(res.data.token);
        }
        await loadBootstrap();
        setAuthModalOpen(false);
        pushToast({
          type: 'success',
          title: 'Account created!',
          description: `Welcome to MathTricks, ${res.data.user.full_name}.`,
        });
        return { ok: true };
      }

      signInWithLocalPreviewEmail(email, displayName);
      return { ok: true };
    },
    [isLocalPreview, loadBootstrap, pushToast, signInWithLocalPreviewEmail]
  );

  const signOut = useCallback(async () => {
    if (!isLocalPreview) {
      await apiRequest('/api/auth/logout', { method: 'POST' });
      setInMemoryAuthToken(null);
      setRemoteUser(null);
      setRemoteCompletedIds([]);
      setMembers([]);
      setTransactions([]);
      setFeedbacks([]);
      await loadBootstrap();
    } else {
      setPreviewUserId(null);
    }
    pushToast({
      type: 'info',
      title: 'You have been signed out',
    });
  }, [isLocalPreview, loadBootstrap, pushToast]);

  const switchPreviewRole = useCallback(
    (preset: PreviewRolePreset) => {
      if (!isLocalPreview) return;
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
    [isLocalPreview, pushToast]
  );

  // =========================================================================
  // Learning Progress
  // =========================================================================
  const toggleTrickCompleted = useCallback(
    async (trickId: string) => {
      const isDone = completedTrickIds.has(trickId);

      if (!isLocalPreview && user) {
        const res = await apiRequest<{ completed: boolean }>('/api/progress/toggle', {
          method: 'POST',
          body: { trickId },
        });
        if (!res.ok) {
          pushToast({ type: 'error', title: 'Failed to update progress', description: res.error });
          return;
        }
        if (res.data.completed) {
          setRemoteCompletedIds((prev) => (prev.includes(trickId) ? prev : [...prev, trickId]));
          pushToast({ type: 'success', title: 'Trick marked as completed!' });
        } else {
          setRemoteCompletedIds((prev) => prev.filter((id) => id !== trickId));
          pushToast({ type: 'info', title: 'Marked as incomplete' });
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
    [completedTrickIds, isLocalPreview, pushToast, user]
  );

  // =========================================================================
  // Payment (Lemon Squeezy USD Live + Local Preview Instant Simulation)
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

      // Live MongoDB + Lemon Squeezy Checkout Flow
      if (!isLocalPreview) {
        if (!lemonSqueezyEnabled) {
          pushToast({
            type: 'error',
            title: 'Payment setup incomplete',
            description:
              'Lemon Squeezy environment variables are not configured on the server yet. Please contact support.',
          });
          return false;
        }

        const res = await apiRequest<{
          checkoutUrl?: string;
          orderId?: string;
        }>('/api/lemonsqueezy/create-checkout', {
          method: 'POST',
          body: {
            amount: totalAmount,
            returnUrl: `${window.location.origin}/learn`,
            utmSource: utm?.utm_source ?? undefined,
            utmCampaign: utm?.utm_campaign ?? undefined,
            utmContent: utm?.utm_content ?? undefined,
            referrerId: safeReferrerId ?? undefined,
          },
        });

        if (!res.ok || !res.data.checkoutUrl) {
          pushToast({
            type: 'error',
            title: 'Could not start checkout',
            description: !res.ok ? res.error : 'Unable to start Lemon Squeezy checkout.',
          });
          return false;
        }

        window.location.assign(res.data.checkoutUrl);
        return true;
      }

      // Local Preview Mode: Instant Lemon Squeezy USD Payment Simulation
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
        prev.map((m) => (m.id === user.id ? { ...m, is_lifetime: true } : m))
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
    [isLocalPreview, lemonSqueezyEnabled, openAuthModal, pushToast, user]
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

      if (!isLocalPreview) {
        const res = await apiRequest<{ settings: AppSettings }>('/api/admin/settings', {
          method: 'PUT',
          body: clean,
        });
        if (!res.ok) {
          pushToast({
            type: 'error',
            title: 'Failed to save pricing & discount settings',
            description: res.error,
          });
          return false;
        }
        setSettings(res.data.settings);
      } else {
        setSettings(clean);
      }

      setNowMs(Date.now());
      pushToast({
        type: 'success',
        title: 'Pricing & countdown settings saved',
        description: 'Changes are live immediately on the landing page and checkout.',
      });
      return true;
    },
    [isLocalPreview, pushToast]
  );

  const createCategory = useCallback(
    async (name: string): Promise<Category | null> => {
      const trimmed = name.trim();
      if (!trimmed) return null;

      if (!isLocalPreview) {
        const res = await apiRequest<{ category: Category }>('/api/admin/categories', {
          method: 'POST',
          body: { name: trimmed },
        });
        if (!res.ok) {
          pushToast({ type: 'error', title: 'Failed to add category', description: res.error });
          return null;
        }
        setCategories((prev) => [...prev, res.data.category]);
        pushToast({ type: 'success', title: `Category "${trimmed}" added` });
        return res.data.category;
      }

      const nextOrder = categories.reduce((max, c) => Math.max(max, c.sort_order), 0) + 1;
      const baseSlug = slugify(trimmed) || `module-${Date.now()}`;
      const uniqueSlug = categories.some((c) => c.slug === baseSlug)
        ? `${baseSlug}-${Date.now().toString().slice(-4)}`
        : baseSlug;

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
    [categories, isLocalPreview, pushToast]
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

      if (!isLocalPreview) {
        const res = await apiRequest<{ updates: Partial<Category> }>(
          `/api/admin/categories/${encodeURIComponent(id)}`,
          {
            method: 'PATCH',
            body: updates,
          }
        );
        if (!res.ok) {
          pushToast({ type: 'error', title: 'Failed to update category', description: res.error });
          return false;
        }
      }

      setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...payload } : c)));
      pushToast({ type: 'success', title: 'Category updated' });
      return true;
    },
    [isLocalPreview, pushToast]
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      const count = tricks.filter((t) => t.category_id === id).length;
      if (count > 0) {
        const errorMsg = `This category still contains ${count} trick${count === 1 ? '' : 's'}. Move or delete them first.`;
        pushToast({ type: 'error', title: 'Cannot delete category', description: errorMsg });
        return { ok: false, error: errorMsg };
      }

      if (!isLocalPreview) {
        const res = await apiRequest(`/api/admin/categories/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          pushToast({ type: 'error', title: 'Failed to delete category', description: res.error });
          return { ok: false, error: res.error };
        }
      }

      setCategories((prev) => prev.filter((c) => c.id !== id));
      pushToast({ type: 'success', title: 'Category deleted' });
      return { ok: true };
    },
    [isLocalPreview, pushToast, tricks]
  );

  const createTrick = useCallback(
    async (input: TrickInput): Promise<boolean> => {
      if (!isLocalPreview) {
        const res = await apiRequest<{ trick: Trick }>('/api/admin/tricks', {
          method: 'POST',
          body: input,
        });
        if (!res.ok) {
          pushToast({ type: 'error', title: 'Failed to add trick', description: res.error });
          return false;
        }
        setTricks((prev) => [...prev, res.data.trick]);
        pushToast({ type: 'success', title: 'New trick saved' });
        return true;
      }

      const catTricks = tricks.filter((t) => t.category_id === input.category_id);
      const nextOrder =
        input.sort_order ?? catTricks.reduce((max, t) => Math.max(max, t.sort_order), 0) + 1;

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
    [isLocalPreview, pushToast, tricks]
  );

  const bulkImportTricks = useCallback(
    async (
      items: BulkTrickImportInput[]
    ): Promise<{ ok: boolean; importedCount: number; createdCategoriesCount: number }> => {
      if (items.length === 0) {
        return { ok: false, importedCount: 0, createdCategoriesCount: 0 };
      }

      if (!isLocalPreview) {
        const res = await apiRequest<{
          createdCategories: Category[];
          createdTricks: Trick[];
        }>('/api/admin/tricks/bulk', {
          method: 'POST',
          body: { items },
        });
        if (!res.ok) {
          pushToast({
            type: 'error',
            title: 'Failed to import tricks from spreadsheet',
            description: res.error,
          });
          return { ok: false, importedCount: 0, createdCategoriesCount: 0 };
        }
        const { createdCategories, createdTricks } = res.data;
        if (createdCategories.length > 0) {
          setCategories((prev) => [...prev, ...createdCategories]);
        }
        if (createdTricks.length > 0) {
          setTricks((prev) => [...prev, ...createdTricks]);
        }
        pushToast({
          type: 'success',
          title: `Imported ${createdTricks.length} new trick${createdTricks.length === 1 ? '' : 's'}`,
          description:
            createdCategories.length > 0
              ? `${createdCategories.length} new module categor${createdCategories.length === 1 ? 'y was' : 'ies were'} created automatically.`
              : 'All spreadsheet rows have been added to the catalog.',
        });
        return {
          ok: true,
          importedCount: createdTricks.length,
          createdCategoriesCount: createdCategories.length,
        };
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

      const createdCategories: Category[] = [];
      const nowIso = new Date().toISOString();

      items.forEach((item) => {
        const cleanName = item.categoryName.trim();
        const key = cleanName.toLowerCase();
        if (cleanName && !categoryByKey.has(key)) {
          const baseSlug = slugify(cleanName) || `module-${Date.now()}`;
          let uniqueSlug = baseSlug;
          let suffix = 2;
          while (usedSlugs.has(uniqueSlug)) {
            uniqueSlug = `${baseSlug}-${suffix}`;
            suffix += 1;
          }
          usedSlugs.add(uniqueSlug);
          const createdCat: Category = {
            id: generateLocalId('cat'),
            name: cleanName,
            slug: uniqueSlug,
            sort_order: nextCatOrder,
            created_at: nowIso,
          };
          nextCatOrder += 1;
          categoryByKey.set(key, createdCat);
          createdCategories.push(createdCat);
        }
      });

      if (createdCategories.length > 0) {
        setCategories((prev) => [...prev, ...createdCategories]);
      }

      const catMaxOrder = new Map<string, number>();
      tricks.forEach((t) => {
        const prevMax = catMaxOrder.get(t.category_id) ?? 0;
        if (t.sort_order > prevMax) catMaxOrder.set(t.category_id, t.sort_order);
      });

      const createdTricks: Trick[] = items.map((item) => {
        const cat = categoryByKey.get(item.categoryName.trim().toLowerCase());
        const targetCategoryId = cat?.id ?? categories[0]?.id ?? '';
        const currentMax = catMaxOrder.get(targetCategoryId) ?? 0;
        const resolvedOrder =
          item.sortOrder !== undefined ? item.sortOrder : currentMax + 1;
        if (resolvedOrder > currentMax) {
          catMaxOrder.set(targetCategoryId, resolvedOrder);
        }

        return {
          id: generateLocalId('trick'),
          category_id: targetCategoryId,
          title: item.title.trim(),
          description: '',
          youtube_url: item.youtubeUrl.trim(),
          is_free: item.isFree,
          sort_order: resolvedOrder,
          correct_answer: item.correctAnswer.trim(),
          created_at: nowIso,
        };
      });

      setTricks((prev) => [...prev, ...createdTricks]);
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
    [categories, isLocalPreview, pushToast, tricks]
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

      if (!isLocalPreview) {
        const res = await apiRequest(`/api/admin/tricks/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: clean,
        });
        if (!res.ok) {
          pushToast({ type: 'error', title: 'Failed to update trick', description: res.error });
          return false;
        }
      }

      setTricks((prev) => prev.map((t) => (t.id === id ? { ...t, ...clean } : t)));
      pushToast({ type: 'success', title: 'Trick changes saved' });
      return true;
    },
    [isLocalPreview, pushToast]
  );

  const deleteTrick = useCallback(
    async (id: string): Promise<boolean> => {
      if (!isLocalPreview) {
        const res = await apiRequest(`/api/admin/tricks/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          pushToast({ type: 'error', title: 'Failed to delete trick', description: res.error });
          return false;
        }
      }

      setTricks((prev) => prev.filter((t) => t.id !== id));
      pushToast({ type: 'info', title: 'Trick deleted' });
      return true;
    },
    [isLocalPreview, pushToast]
  );

  const toggleMemberLifetime = useCallback(
    async (memberId: string, nextLifetime: boolean): Promise<boolean> => {
      if (!isLocalPreview) {
        const res = await apiRequest(
          `/api/admin/members/${encodeURIComponent(memberId)}/lifetime`,
          {
            method: 'PATCH',
            body: { is_lifetime: nextLifetime },
          }
        );
        if (!res.ok) {
          pushToast({
            type: 'error',
            title: 'Failed to update member status',
            description: res.error,
          });
          return false;
        }
      }

      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, is_lifetime: nextLifetime } : m))
      );
      if (remoteUser && remoteUser.id === memberId) {
        setRemoteUser({ ...remoteUser, is_lifetime: nextLifetime });
      }
      pushToast({
        type: 'success',
        title: nextLifetime ? 'Status changed to Lifetime Member' : 'Status changed to Free User',
      });
      return true;
    },
    [isLocalPreview, pushToast, remoteUser]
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

      const senderName = (user?.full_name || input.senderName || '').trim() || 'Guest';
      const senderEmail = (user?.email || input.senderEmail || '').trim();
      const pagePath =
        input.pagePath || (typeof window !== 'undefined' ? window.location.pathname : '/');

      if (!isLocalPreview) {
        const res = await apiRequest<{ feedback: UserFeedback }>('/api/feedback', {
          method: 'POST',
          body: {
            category: input.category,
            message: cleanMessage,
            senderName,
            senderEmail,
            pagePath,
          },
        });
        if (!res.ok) {
          pushToast({
            type: 'error',
            title: 'Failed to send feedback',
            description: res.error,
          });
          return false;
        }
        if (user?.role === 'admin') {
          setFeedbacks((prev) => [res.data.feedback, ...prev]);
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
    [isLocalPreview, pushToast, user]
  );

  const updateFeedbackStatus = useCallback(
    async (feedbackId: string, status: FeedbackStatus): Promise<boolean> => {
      if (!isLocalPreview) {
        const res = await apiRequest(`/api/admin/feedback/${encodeURIComponent(feedbackId)}`, {
          method: 'PATCH',
          body: { status },
        });
        if (!res.ok) {
          pushToast({
            type: 'error',
            title: 'Failed to update feedback status',
            description: res.error,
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
    [isLocalPreview, pushToast]
  );

  const deleteFeedback = useCallback(
    async (feedbackId: string): Promise<boolean> => {
      if (!isLocalPreview) {
        const res = await apiRequest(`/api/admin/feedback/${encodeURIComponent(feedbackId)}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          pushToast({
            type: 'error',
            title: 'Failed to delete feedback',
            description: res.error,
          });
          return false;
        }
      }

      setFeedbacks((prev) => prev.filter((item) => item.id !== feedbackId));
      pushToast({ type: 'info', title: 'Feedback deleted' });
      return true;
    },
    [isLocalPreview, pushToast]
  );

  const value: AppContextValue = {
    isLocalPreview,
    googleOAuthEnabled,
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

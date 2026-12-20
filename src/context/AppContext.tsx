import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, setInMemoryAuthToken } from '../lib/api';
import { APP_CONFIG } from '../lib/config';
import type {
  AppSettings,
  Category,
  FeedbackCategory,
  FeedbackStatus,
  Profile,
  PublicStats,
  ToastMessage,
  Transaction,
  Trick,
  UserFeedback,
} from '../types';
import { slugify } from '../utils/course';
import { getEffectivePricing, type EffectivePricing } from '../utils/pricing';
import {
  captureUtmFromUrl,
  getStoredUtm,
  initTrackingPixels,
  trackInitiateCheckout,
} from '../utils/tracking';

function createDefaultAppSettings(): AppSettings {
  return {
    original_price: APP_CONFIG.originalPrice,
    sale_price: APP_CONFIG.lifetimePrice,
    discount_enabled: APP_CONFIG.lifetimePrice < APP_CONFIG.originalPrice,
    discount_end_at: null,
    discount_label: 'Special Offer',
  };
}

function generateToastId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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
  dbConfigured?: boolean;
  googleOAuthEnabled?: boolean;
  dodoPaymentsEnabled?: boolean;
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

  // Payment (Dodo Payments USD — Cards, Apple Pay, Google Pay & Global Methods)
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
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState<boolean>(false);
  const [dodoPaymentsEnabled, setDodoPaymentsEnabled] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const [categories, setCategories] = useState<Category[]>([]);
  const [tricks, setTricks] = useState<Trick[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [feedbacks, setFeedbacks] = useState<UserFeedback[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => createDefaultAppSettings());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [remotePublicStats, setRemotePublicStats] = useState<PublicStats>({
    total_lifetime_members: 0,
    total_tricks: 0,
  });

  const [user, setUser] = useState<Profile | null>(null);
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
    const id = generateToastId();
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
      return null;
    }

    const data = res.data;
    setGoogleOAuthEnabled(Boolean(data.googleOAuthEnabled));
    setDodoPaymentsEnabled(Boolean(data.dodoPaymentsEnabled));
    setCategories(data.categories ?? []);
    setTricks(data.tricks ?? []);
    if (data.settings) setSettings(data.settings);
    if (data.publicStats) setRemotePublicStats(data.publicStats);
    setUser(data.user ?? null);
    setRemoteCompletedIds(data.completedTrickIds ?? []);

    if (data.user?.role === 'admin') {
      await loadAdminOverview();
    } else {
      setMembers([]);
      setTransactions([]);
      setFeedbacks([]);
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

  // Derive live public stats
  const publicStats: PublicStats = useMemo(
    () => ({
      total_lifetime_members: remotePublicStats.total_lifetime_members,
      total_tricks: remotePublicStats.total_tricks || tricks.length,
    }),
    [remotePublicStats, tricks.length]
  );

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

  const completedTrickIds = useMemo(
    () => new Set(remoteCompletedIds),
    [remoteCompletedIds]
  );

  const refreshProfile = useCallback(async () => {
    await loadBootstrap();
  }, [loadBootstrap]);

  // Handle Dodo Payments checkout return (?checkout=...) & Google OAuth error (?auth_error=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const checkoutStatus = params.get('checkout');
    const orderId = params.get('order_id') ?? undefined;
    const authError = params.get('auth_error');
    if (!checkoutStatus && !authError) return;

    params.delete('checkout');
    params.delete('order_id');
    params.delete('auth_error');
    const cleanQuery = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    if (authError) {
      pushToast({
        type: 'error',
        title: 'Google sign-in failed',
        description: authError,
      });
    }

    if (checkoutStatus === 'success') {
      void (async () => {
        for (let attempt = 0; attempt < 5; attempt += 1) {
          await loadBootstrap();
          await new Promise((r) => window.setTimeout(r, 1000));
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
  }, [loadBootstrap, pushToast]);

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
  // Auth Actions (MongoDB Email/Password + Google OAuth)
  // =========================================================================
  const signInWithGoogle = useCallback(
    async (_redirectPath = '/learn') => {
      const isInIframe = (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();

      // Inside iframes (e.g. preview), open popup synchronously during user click so Safari does not block it
      let popup: Window | null = null;
      if (isInIframe) {
        popup = window.open('about:blank', 'google_oauth_popup', 'width=540,height=680');
        if (!popup) {
          pushToast({
            type: 'error',
            title: 'Popup blocked',
            description: 'Please allow popups for this site to continue with Google.',
          });
          return;
        }
      }

      const res = await apiRequest<{ url: string }>('/api/auth/google/url');
      if (!res.ok || !res.data.url) {
        if (popup && !popup.closed) popup.close();
        pushToast({
          type: 'error',
          title: 'Google sign-in unavailable',
          description: !res.ok
            ? res.error
            : 'Google Sign-In is not configured on this server. Please sign in with Email.',
        });
        return;
      }

      // Standalone browser tab (Safari iOS/iPadOS/macOS, Chrome, Vercel production): direct redirect avoids popup blockers
      if (!isInIframe) {
        window.location.assign(res.data.url);
        return;
      }

      if (popup) {
        popup.location.href = res.data.url;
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
      }
    },
    [loadBootstrap, pushToast, stopOAuthPolling]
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

      const res = await apiRequest<{ user?: Profile; token?: string }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      if (!res.ok || !res.data.user) {
        return {
          ok: false,
          error: !res.ok ? res.error : 'Unable to sign in. Please check server configuration.',
        };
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
    },
    [loadBootstrap, pushToast]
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

      const res = await apiRequest<{ user?: Profile; token?: string }>('/api/auth/signup', {
        method: 'POST',
        body: { email, password, fullName: displayName },
      });
      if (!res.ok || !res.data.user) {
        return {
          ok: false,
          error: !res.ok ? res.error : 'Unable to create account. Please check server configuration.',
        };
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
    },
    [loadBootstrap, pushToast]
  );

  const signOut = useCallback(async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setInMemoryAuthToken(null);
    setUser(null);
    setRemoteCompletedIds([]);
    setMembers([]);
    setTransactions([]);
    setFeedbacks([]);
    await loadBootstrap();
    pushToast({
      type: 'info',
      title: 'You have been signed out',
    });
  }, [loadBootstrap, pushToast]);

  // =========================================================================
  // Learning Progress
  // =========================================================================
  const toggleTrickCompleted = useCallback(
    async (trickId: string) => {
      if (!user) return;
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
    },
    [pushToast, user]
  );

  // =========================================================================
  // Payment (Dodo Payments USD Live Checkout)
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

      if (!dodoPaymentsEnabled) {
        pushToast({
          type: 'error',
          title: 'Payment setup incomplete',
          description:
            'Dodo Payments environment variables are not configured on the server yet. Please contact support.',
        });
        return false;
      }

      const utm = getStoredUtm();
      const safeReferrerId = utm?.ref && utm.ref !== user.id ? utm.ref : null;

      trackInitiateCheckout({
        value: totalAmount,
        currency: 'USD',
      });

      const res = await apiRequest<{
        checkoutUrl?: string;
        orderId?: string;
      }>('/api/dodo/create-checkout', {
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
          description: !res.ok ? res.error : 'Unable to start Dodo Payments checkout.',
        });
        return false;
      }

      window.location.assign(res.data.checkoutUrl);
      return true;
    },
    [dodoPaymentsEnabled, openAuthModal, pushToast, user]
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
    },
    [pushToast]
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

      setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...payload } : c)));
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

      const res = await apiRequest(`/api/admin/categories/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        pushToast({ type: 'error', title: 'Failed to delete category', description: res.error });
        return { ok: false, error: res.error };
      }

      setCategories((prev) => prev.filter((c) => c.id !== id));
      pushToast({ type: 'success', title: 'Category deleted' });
      return { ok: true };
    },
    [pushToast, tricks]
  );

  const createTrick = useCallback(
    async (input: TrickInput): Promise<boolean> => {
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
    },
    [pushToast]
  );

  const bulkImportTricks = useCallback(
    async (
      items: BulkTrickImportInput[]
    ): Promise<{ ok: boolean; importedCount: number; createdCategoriesCount: number }> => {
      if (items.length === 0) {
        return { ok: false, importedCount: 0, createdCategoriesCount: 0 };
      }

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
    },
    [pushToast]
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

      const res = await apiRequest(`/api/admin/tricks/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: clean,
      });
      if (!res.ok) {
        pushToast({ type: 'error', title: 'Failed to update trick', description: res.error });
        return false;
      }

      setTricks((prev) => prev.map((t) => (t.id === id ? { ...t, ...clean } : t)));
      pushToast({ type: 'success', title: 'Trick changes saved' });
      return true;
    },
    [pushToast]
  );

  const deleteTrick = useCallback(
    async (id: string): Promise<boolean> => {
      const res = await apiRequest(`/api/admin/tricks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        pushToast({ type: 'error', title: 'Failed to delete trick', description: res.error });
        return false;
      }

      setTricks((prev) => prev.filter((t) => t.id !== id));
      pushToast({ type: 'info', title: 'Trick deleted' });
      return true;
    },
    [pushToast]
  );

  const toggleMemberLifetime = useCallback(
    async (memberId: string, nextLifetime: boolean): Promise<boolean> => {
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

      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, is_lifetime: nextLifetime } : m))
      );
      if (user && user.id === memberId) {
        setUser({ ...user, is_lifetime: nextLifetime });
      }
      pushToast({
        type: 'success',
        title: nextLifetime ? 'Status changed to Lifetime Member' : 'Status changed to Free User',
      });
      return true;
    },
    [pushToast, user]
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

      pushToast({
        type: 'success',
        title: 'Thank you for your feedback!',
        description: 'We received your message and will review it shortly.',
      });
      return true;
    },
    [pushToast, user]
  );

  const updateFeedbackStatus = useCallback(
    async (feedbackId: string, status: FeedbackStatus): Promise<boolean> => {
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

      setFeedbacks((prev) => prev.filter((item) => item.id !== feedbackId));
      pushToast({ type: 'info', title: 'Feedback deleted' });
      return true;
    },
    [pushToast]
  );

  const value: AppContextValue = {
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

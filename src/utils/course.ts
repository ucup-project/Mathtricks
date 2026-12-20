import type { Category, Profile, Transaction, Trick, TrickFilterMode } from '../types';

export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  const isWhole = Math.abs(safe - Math.round(safe)) < 1e-9;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function calculateDiscountPercent(originalPrice: number, salePrice: number): number {
  if (originalPrice <= 0 || salePrice >= originalPrice) return 0;
  return Math.round(((originalPrice - salePrice) / originalPrice) * 100);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function sortCategories(categories: Category[]): Category[] {
  return [...categories].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

export function getOrderedTricks(categories: Category[], tricks: Trick[]): Trick[] {
  const orderedCats = sortCategories(categories);
  const categoryOrder = new Map<string, number>();
  orderedCats.forEach((cat, idx) => categoryOrder.set(cat.id, idx));

  return [...tricks].sort((a, b) => {
    const catA = categoryOrder.get(a.category_id) ?? Number.MAX_SAFE_INTEGER;
    const catB = categoryOrder.get(b.category_id) ?? Number.MAX_SAFE_INTEGER;
    if (catA !== catB) return catA - catB;
    return a.sort_order - b.sort_order || a.title.localeCompare(b.title);
  });
}

export function filterTricks(
  tricks: Trick[],
  options: {
    query: string;
    filterMode: TrickFilterMode;
    completedTrickIds: Set<string>;
  }
): Trick[] {
  const normalizedQuery = options.query.trim().toLowerCase();

  return tricks.filter((trick) => {
    if (options.filterMode === 'free' && !trick.is_free) {
      return false;
    }
    if (options.filterMode === 'completed' && !options.completedTrickIds.has(trick.id)) {
      return false;
    }
    if (normalizedQuery) {
      const hay = `${trick.title} ${trick.description}`.toLowerCase();
      if (!hay.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });
}

export function canAccessTrick(trick: Trick, profile: Profile | null): boolean {
  if (trick.is_free) return true;
  if (!profile) return false;
  return profile.is_lifetime || profile.role === 'admin';
}

export function getAdjacentTricks(
  orderedTricks: Trick[],
  currentTrickId: string | null
): { prevTrick: Trick | null; nextTrick: Trick | null; currentIndex: number } {
  if (!currentTrickId || orderedTricks.length === 0) {
    return { prevTrick: null, nextTrick: null, currentIndex: -1 };
  }
  const idx = orderedTricks.findIndex((t) => t.id === currentTrickId);
  if (idx === -1) {
    return { prevTrick: null, nextTrick: null, currentIndex: -1 };
  }
  return {
    prevTrick: idx > 0 ? orderedTricks[idx - 1] : null,
    nextTrick: idx < orderedTricks.length - 1 ? orderedTricks[idx + 1] : null,
    currentIndex: idx,
  };
}

export interface AdminKpiSummary {
  totalTricks: number;
  freeTricks: number;
  lockedTricks: number;
  totalCategories: number;
  totalMembers: number;
  lifetimeMembers: number;
  totalRevenue: number;
  paidTransactionsCount: number;
}

export function computeAdminKpis(
  categories: Category[],
  tricks: Trick[],
  members: Profile[],
  transactions: Transaction[]
): AdminKpiSummary {
  const freeTricks = tricks.filter((t) => t.is_free).length;
  const lockedTricks = tricks.length - freeTricks;
  const lifetimeMembers = members.filter((m) => m.is_lifetime).length;
  const paidTx = transactions.filter((tx) => tx.status === 'paid');
  const totalRevenue =
    Math.round(paidTx.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0) * 100) / 100;

  return {
    totalTricks: tricks.length,
    freeTricks,
    lockedTricks,
    totalCategories: categories.length,
    totalMembers: members.length,
    lifetimeMembers,
    totalRevenue,
    paidTransactionsCount: paidTx.length,
  };
}

export function formatDate(isoString: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

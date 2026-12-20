import type { AppSettings } from '../types';
import { calculateDiscountPercent } from './course';

export interface CountdownParts {
  hasDeadline: boolean;
  expired: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export interface EffectivePricing {
  originalPrice: number;
  activePrice: number;
  discountActive: boolean;
  discountPercent: number;
  savings: number;
  discountLabel: string;
  countdown: CountdownParts;
}

export function getCountdownParts(
  endAtIso: string | null | undefined,
  nowMs: number = Date.now()
): CountdownParts {
  if (!endAtIso) {
    return {
      hasDeadline: false,
      expired: false,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  const targetMs = new Date(endAtIso).getTime();
  if (!Number.isFinite(targetMs)) {
    return {
      hasDeadline: false,
      expired: false,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return {
      hasDeadline: true,
      expired: true,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    hasDeadline: true,
    expired: false,
    totalMs: diff,
    days,
    hours,
    minutes,
    seconds,
  };
}

function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getEffectivePricing(
  settings: AppSettings,
  nowMs: number = Date.now()
): EffectivePricing {
  const originalPrice = Math.max(1, roundUsd(Number(settings.original_price) || 29));
  const rawSalePrice = Math.max(1, roundUsd(Number(settings.sale_price) || originalPrice));
  const countdown = getCountdownParts(settings.discount_end_at, nowMs);

  const hasValidDiscountPrice = rawSalePrice < originalPrice;
  const discountActive =
    Boolean(settings.discount_enabled) &&
    hasValidDiscountPrice &&
    (!countdown.hasDeadline || !countdown.expired);

  const activePrice = discountActive ? rawSalePrice : originalPrice;
  const savings = discountActive ? roundUsd(originalPrice - rawSalePrice) : 0;
  const discountPercent = discountActive
    ? calculateDiscountPercent(originalPrice, rawSalePrice)
    : 0;

  return {
    originalPrice,
    activePrice,
    discountActive,
    discountPercent,
    savings,
    discountLabel: settings.discount_label?.trim() || 'Special Offer',
    countdown,
  };
}

export function padTwo(num: number): string {
  return String(Math.max(0, Math.floor(num))).padStart(2, '0');
}

/**
 * Formats an ISO string into local datetime-local input value (YYYY-MM-DDTHH:mm)
 */
export function toDateTimeLocalValue(isoString: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (!Number.isFinite(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = padTwo(date.getMonth() + 1);
  const dd = padTwo(date.getDate());
  const hh = padTwo(date.getHours());
  const min = padTwo(date.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

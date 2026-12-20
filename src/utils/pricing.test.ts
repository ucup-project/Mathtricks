import test from 'node:test';
import assert from 'node:assert/strict';
import { getCountdownParts, getEffectivePricing, padTwo } from './pricing';
import type { AppSettings } from '../types';

test('getEffectivePricing returns USD sale price and savings while discount is active and before deadline', () => {
  const now = Date.parse('2026-06-01T10:00:00.000Z');
  const settings: AppSettings = {
    original_price: 29,
    sale_price: 9,
    discount_enabled: true,
    discount_end_at: '2026-06-02T12:30:15.000Z',
    discount_label: 'Flash Sale',
  };

  const pricing = getEffectivePricing(settings, now);
  assert.equal(pricing.discountActive, true);
  assert.equal(pricing.activePrice, 9);
  assert.equal(pricing.savings, 20);
  assert.equal(pricing.discountPercent, 69);
  assert.equal(pricing.countdown.expired, false);
  assert.equal(pricing.countdown.days, 1);
  assert.equal(pricing.countdown.hours, 2);
  assert.equal(pricing.countdown.minutes, 30);
  assert.equal(pricing.countdown.seconds, 15);
});

test('getEffectivePricing falls back to original USD price when countdown expires or discount is disabled', () => {
  const now = Date.parse('2026-06-05T10:00:00.000Z');
  const expiredSettings: AppSettings = {
    original_price: 29,
    sale_price: 9,
    discount_enabled: true,
    discount_end_at: '2026-06-02T12:00:00.000Z',
    discount_label: 'Special Offer',
  };

  const expiredPricing = getEffectivePricing(expiredSettings, now);
  assert.equal(expiredPricing.discountActive, false);
  assert.equal(expiredPricing.activePrice, 29);
  assert.equal(expiredPricing.discountPercent, 0);
  assert.equal(expiredPricing.countdown.expired, true);

  const disabledPricing = getEffectivePricing(
    { ...expiredSettings, discount_enabled: false, discount_end_at: '2026-06-10T12:00:00.000Z' },
    now
  );
  assert.equal(disabledPricing.discountActive, false);
  assert.equal(disabledPricing.activePrice, 29);
});

test('getCountdownParts and padTwo handle null deadline cleanly', () => {
  const parts = getCountdownParts(null, Date.now());
  assert.equal(parts.hasDeadline, false);
  assert.equal(parts.expired, false);
  assert.equal(padTwo(5), '05');
  assert.equal(padTwo(12), '12');
});

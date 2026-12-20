import test from 'node:test';
import assert from 'node:assert/strict';
import { isUtmExpired, parseUtmSearch } from './tracking';

test('parseUtmSearch extracts sanitized UTM and ref parameters', () => {
  const now = 1_700_000_000_000;
  const parsed = parseUtmSearch(
    '?utm_source=instagram&utm_medium=autodm&utm_campaign=kuadrat_5&utm_content=reels01&ref=user-123',
    now
  );

  assert.deepEqual(parsed, {
    utm_source: 'instagram',
    utm_medium: 'autodm',
    utm_campaign: 'kuadrat_5',
    utm_content: 'reels01',
    ref: 'user-123',
    captured_at: now,
  });

  assert.equal(parseUtmSearch('?foo=bar', now), null);
});

test('isUtmExpired enforces 7-day attribution TTL', () => {
  const start = 1_700_000_000_000;
  const sixDaysLater = start + 6 * 24 * 60 * 60 * 1000;
  const eightDaysLater = start + 8 * 24 * 60 * 60 * 1000;

  const attr = { utm_source: 'tiktok', captured_at: start };
  assert.equal(isUtmExpired(attr, sixDaysLater), false);
  assert.equal(isUtmExpired(attr, eightDaysLater), true);
});

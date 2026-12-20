import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDiscountPercent,
  canAccessTrick,
  computeAdminKpis,
  filterTricks,
  formatDate,
  formatUsd,
  getAdjacentTricks,
  getInitials,
  getOrderedTricks,
  slugify,
} from './course';
import type { Category, Profile, Transaction, Trick } from '../types';

const categories: Category[] = [
  { id: 'c2', name: 'Algebra', slug: 'algebra', sort_order: 2, created_at: '2026-01-01T00:00:00Z' },
  { id: 'c1', name: 'Mental Arithmetic', slug: 'mental-arithmetic', sort_order: 1, created_at: '2026-01-01T00:00:00Z' },
];

const tricks: Trick[] = [
  {
    id: 't3',
    category_id: 'c2',
    title: 'Fast Quadratic Factoring Without the Formula',
    description: 'Factor quadratic equations mentally in seconds.',
    youtube_url: 'https://youtu.be/M7lc1UVf-VE',
    is_free: false,
    sort_order: 1,
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 't1',
    category_id: 'c1',
    title: 'Squaring Any Number Ending in 5',
    description: 'Compute 45^2 in 3 seconds.',
    youtube_url: 'https://youtu.be/M7lc1UVf-VE',
    is_free: true,
    sort_order: 1,
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 't2',
    category_id: 'c1',
    title: 'Fast Multiplication by 11',
    description: 'Multiply two-digit numbers by 11 mentally without scratch paper.',
    youtube_url: 'https://youtu.be/M7lc1UVf-VE',
    is_free: false,
    sort_order: 2,
    created_at: '2026-01-01T00:00:00Z',
  },
];

test('formatUsd, calculateDiscountPercent, slugify, formatDate, and getInitials work accurately', () => {
  assert.equal(formatUsd(9), '$9');
  assert.equal(formatUsd(29), '$29');
  assert.equal(formatUsd(12.5), '$12.50');
  assert.equal(formatUsd(1250), '$1,250');
  assert.equal(calculateDiscountPercent(29, 9), 69);
  assert.equal(slugify('Fractions & Percentages!'), 'fractions-percentages');
  assert.equal(getInitials('Emma Carter'), 'EC');
  assert.equal(getInitials(''), 'MT');
  assert.ok(formatDate('2026-06-01T10:30:00.000Z').includes('2026'));
});

test('getOrderedTricks and getAdjacentTricks navigate across module boundaries', () => {
  const ordered = getOrderedTricks(categories, tricks);
  assert.deepEqual(
    ordered.map((t) => t.id),
    ['t1', 't2', 't3']
  );

  const atT2 = getAdjacentTricks(ordered, 't2');
  assert.equal(atT2.prevTrick?.id, 't1');
  assert.equal(atT2.nextTrick?.id, 't3');

  const atT1 = getAdjacentTricks(ordered, 't1');
  assert.equal(atT1.prevTrick, null);
  assert.equal(atT1.nextTrick?.id, 't2');
});

test('canAccessTrick allows free preview tricks and unlocks all tricks for lifetime/admin', () => {
  const unpaidUser: Profile = {
    id: 'u1',
    email: 'unpaid@example.com',
    full_name: 'Liam Brooks',
    avatar_url: null,
    role: 'user',
    is_lifetime: false,
    has_ebook: false,
    created_at: '2026-01-01T00:00:00Z',
  };
  const lifetimeUser: Profile = { ...unpaidUser, id: 'u2', is_lifetime: true };
  const adminUser: Profile = { ...unpaidUser, id: 'u3', role: 'admin', is_lifetime: false };

  const freePreviewTrick = tricks[1];
  const paidTrick = tricks[0];

  assert.equal(canAccessTrick(freePreviewTrick, null), true);
  assert.equal(canAccessTrick(freePreviewTrick, unpaidUser), true);
  assert.equal(canAccessTrick(paidTrick, null), false);
  assert.equal(canAccessTrick(paidTrick, unpaidUser), false);
  assert.equal(canAccessTrick(freePreviewTrick, lifetimeUser), true);
  assert.equal(canAccessTrick(paidTrick, lifetimeUser), true);
  assert.equal(canAccessTrick(paidTrick, adminUser), true);
});

test('filterTricks supports free, completed, and search queries', () => {
  const completed = new Set<string>(['t2']);
  assert.equal(filterTricks(tricks, { query: '', filterMode: 'free', completedTrickIds: completed }).length, 1);
  assert.equal(filterTricks(tricks, { query: '', filterMode: 'completed', completedTrickIds: completed }).length, 1);
  assert.equal(
    filterTricks(tricks, { query: 'fast', filterMode: 'all', completedTrickIds: completed }).length,
    2
  );
});

test('computeAdminKpis aggregates USD revenue accurately only from paid transactions', () => {
  const members: Profile[] = [
    { id: 'u1', email: 'a@b.com', full_name: 'A', avatar_url: null, role: 'user', is_lifetime: true, created_at: '' },
    { id: 'u2', email: 'b@b.com', full_name: 'B', avatar_url: null, role: 'user', is_lifetime: false, created_at: '' },
  ];
  const txs: Transaction[] = [
    { id: 'tx1', order_id: 'MT-1', user_id: 'u1', amount: 9.5, payment_type: 'card', status: 'paid', created_at: '' },
    { id: 'tx4', order_id: 'MT-4', user_id: 'u1', amount: 19.25, payment_type: 'apple_pay', status: 'paid', created_at: '' },
    { id: 'tx2', order_id: 'MT-2', user_id: 'u2', amount: 9, payment_type: 'google_pay', status: 'pending', created_at: '' },
    { id: 'tx3', order_id: 'MT-3', user_id: 'u2', amount: 15, payment_type: 'card', status: 'failed', created_at: '' },
  ];

  const kpis = computeAdminKpis(categories, tricks, members, txs);
  assert.equal(kpis.totalTricks, 3);
  assert.equal(kpis.freeTricks, 1);
  assert.equal(kpis.lockedTricks, 2);
  assert.equal(kpis.totalCategories, 2);
  assert.equal(kpis.totalMembers, 2);
  assert.equal(kpis.lifetimeMembers, 1);
  assert.equal(kpis.totalRevenue, 28.75);
  assert.equal(kpis.paidTransactionsCount, 2);
});

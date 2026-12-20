import assert from 'node:assert/strict';
import test from 'node:test';
import type { Category } from '../types';
import {
  buildTemplateCsvContent,
  parseDelimitedText,
  parseFreeBoolean,
  parseGridToImportRows,
} from './sheetImport.ts';

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: 'cat-1',
    name: 'Mental Arithmetic',
    slug: 'mental-arithmetic',
    sort_order: 1,
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cat-2',
    name: 'Algebra',
    slug: 'algebra',
    sort_order: 2,
    created_at: '2026-01-01T00:00:00Z',
  },
];

test('parseDelimitedText parses TSV copied from Google Sheets / Excel', () => {
  const tsv = [
    'Trick Title\tCategory\tYouTube URL\tCorrect Answer\tFree',
    'Fast Multiply by 11\tMental Arithmetic\thttps://youtu.be/dQw4w9WgXcQ\t594\tYes',
    'Factoring Quadratics\tAlgebra\thttps://www.youtube.com/watch?v=M7lc1UVf-VE\t(x+2)(x+3)\tNo',
  ].join('\n');

  const grid = parseDelimitedText(tsv);
  assert.equal(grid.length, 3);
  assert.equal(grid[0][0], 'Trick Title');
  assert.equal(grid[1][3], '594');
  assert.equal(grid[2][4], 'No');
});

test('parseDelimitedText parses semicolon CSV and quoted commas', () => {
  const csv = [
    '\uFEFFTrick Title;Category;YouTube URL;Correct Answer;Free',
    '"Linear Systems; Fast";Algebra;https://youtu.be/dQw4w9WgXcQ;"x=3, y=2";No',
  ].join('\r\n');

  const grid = parseDelimitedText(csv);
  assert.equal(grid.length, 2);
  assert.equal(grid[1][0], 'Linear Systems; Fast');
  assert.equal(grid[1][3], 'x=3, y=2');
});

test('parseFreeBoolean handles English and legacy flags', () => {
  assert.deepEqual(parseFreeBoolean('Yes'), { valid: true, value: true });
  assert.deepEqual(parseFreeBoolean('free'), { valid: true, value: true });
  assert.deepEqual(parseFreeBoolean('1'), { valid: true, value: true });
  assert.deepEqual(parseFreeBoolean('No'), { valid: true, value: false });
  assert.deepEqual(parseFreeBoolean(''), { valid: true, value: false });
  assert.equal(parseFreeBoolean('maybe').valid, false);
});

test('parseGridToImportRows validates rows, matches existing categories, and flags new categories & errors', () => {
  const grid = [
    ['Trick Title', 'Category', 'YouTube URL', 'Correct Answer', 'Free', 'Order'],
    ['Square of 75 Trick', 'mental arithmetic', 'https://youtu.be/dQw4w9WgXcQ', '5625', 'Yes', '4'],
    ['Sine Shortcut', 'Trigonometry', 'https://www.youtube.com/watch?v=M7lc1UVf-VE', '0.5', 'No', ''],
    ['', 'Algebra', 'https://not-a-youtube-link.com/video', '10', 'Yes', 'abc'],
  ];

  const result = parseGridToImportRows(grid, SAMPLE_CATEGORIES);
  assert.equal(result.missingRequiredColumns.length, 0);
  assert.equal(result.rows.length, 3);

  const [row1, row2, row3] = result.rows;
  assert.equal(row1.isValid, true);
  assert.equal(row1.matchedCategoryId, 'cat-1');
  assert.equal(row1.isNewCategory, false);
  assert.equal(row1.isFree, true);
  assert.equal(row1.sortOrder, 4);

  assert.equal(row2.isValid, true);
  assert.equal(row2.matchedCategoryId, null);
  assert.equal(row2.isNewCategory, true);
  assert.equal(row2.categoryName, 'Trigonometry');
  assert.equal(row2.isFree, false);

  assert.equal(row3.isValid, false);
  assert.equal(row3.errors.length, 3);
});

test('buildTemplateCsvContent generates valid English CSV accepted by parser', () => {
  const csv = buildTemplateCsvContent();
  const grid = parseDelimitedText(csv);
  const parsed = parseGridToImportRows(grid, SAMPLE_CATEGORIES);
  assert.equal(parsed.missingRequiredColumns.length, 0);
  assert.equal(parsed.rows.length, 2);
  assert.ok(parsed.rows.every((row) => row.isValid));
});

import * as XLSX from 'xlsx';
import type { Category } from '../types';
import { extractYoutubeId } from './youtube';

export const TEMPLATE_HEADERS = [
  'Trick Title',
  'Category',
  'YouTube URL',
  'Correct Answer',
  'Free',
  'Order',
] as const;

export const TEMPLATE_SAMPLE_ROWS: Array<Array<string | number>> = [
  [
    'Fast Multiplication by 11 (Example)',
    'Mental Arithmetic',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    '495',
    'Yes',
    1,
  ],
  [
    'Quick Discount Percentage Trick (Example)',
    'Fractions & Percentages',
    'https://youtu.be/M7lc1UVf-VE',
    '35',
    'No',
    2,
  ],
];

export type CanonicalColumnKey =
  | 'title'
  | 'category'
  | 'youtubeUrl'
  | 'correctAnswer'
  | 'isFree'
  | 'sortOrder';

const HEADER_ALIAS_MAP = new Map<string, CanonicalColumnKey>([
  // Title
  ['tricktitle', 'title'],
  ['title', 'title'],
  ['trick', 'title'],
  ['name', 'title'],
  ['judul', 'title'],
  ['judultrik', 'title'],
  ['namatrik', 'title'],
  ['trik', 'title'],
  // Category
  ['category', 'category'],
  ['module', 'category'],
  ['modulecategory', 'category'],
  ['kategori', 'category'],
  ['kategorimodul', 'category'],
  ['modul', 'category'],
  // YouTube URL
  ['youtubeurl', 'youtubeUrl'],
  ['youtubelink', 'youtubeUrl'],
  ['youtube', 'youtubeUrl'],
  ['videourl', 'youtubeUrl'],
  ['videolink', 'youtubeUrl'],
  ['link', 'youtubeUrl'],
  ['url', 'youtubeUrl'],
  ['linkyoutube', 'youtubeUrl'],
  ['urlyoutube', 'youtubeUrl'],
  ['linkvideo', 'youtubeUrl'],
  // Correct Answer
  ['correctanswer', 'correctAnswer'],
  ['answer', 'correctAnswer'],
  ['answerkey', 'correctAnswer'],
  ['jawabanbenar', 'correctAnswer'],
  ['jawaban', 'correctAnswer'],
  ['kuncijawaban', 'correctAnswer'],
  // Is Free
  ['free', 'isFree'],
  ['isfree', 'isFree'],
  ['freepreview', 'isFree'],
  ['gratis', 'isFree'],
  ['statusgratis', 'isFree'],
  ['aksesgratis', 'isFree'],
  // Sort Order
  ['order', 'sortOrder'],
  ['sortorder', 'sortOrder'],
  ['no', 'sortOrder'],
  ['urutan', 'sortOrder'],
]);

export interface ParsedImportRow {
  rowNumber: number;
  title: string;
  categoryName: string;
  matchedCategoryId: string | null;
  isNewCategory: boolean;
  youtubeUrl: string;
  youtubeVideoId: string | null;
  correctAnswer: string;
  isFree: boolean;
  sortOrder?: number;
  isValid: boolean;
  errors: string[];
}

export interface SheetParseResult {
  rows: ParsedImportRow[];
  detectedHeaders: string[];
  missingRequiredColumns: string[];
}

function normalizeHeaderToken(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Parses CSV or TSV (e.g. copy-pasted from Google Sheets / Excel) into a 2D string grid.
 * Automatically detects tab, semicolon, or comma delimiter from the first non-empty line.
 */
export function parseDelimitedText(rawText: string): string[][] {
  const cleaned = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!cleaned.trim()) return [];

  const firstLine =
    cleaned
      .split('\n')
      .find((line) => line.trim().length > 0) ?? '';

  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;

  let delimiter = ',';
  if (tabCount > 0 && tabCount >= commaCount && tabCount >= semiCount) {
    delimiter = '\t';
  } else if (semiCount > commaCount) {
    delimiter = ';';
  }

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"' && currentCell === '') {
      inQuotes = true;
      continue;
    }

    if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
      continue;
    }

    if (ch === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      continue;
    }

    currentCell += ch;
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell !== '')) {
    rows.push(currentRow);
  }

  return rows;
}

export function parseFreeBoolean(raw: string): { valid: boolean; value: boolean } {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return { valid: true, value: false };
  if (['yes', 'y', 'true', '1', 'free', 'ya', 'iya', 'gratis'].includes(normalized)) {
    return { valid: true, value: true };
  }
  if (['no', 'n', 'false', '0', 'paid', 'locked', 'tidak', 'tdk', 'terkunci', 'berbayar'].includes(normalized)) {
    return { valid: true, value: false };
  }
  return { valid: false, value: false };
}

export function parseGridToImportRows(
  grid: Array<Array<unknown>>,
  existingCategories: Category[]
): SheetParseResult {
  if (grid.length === 0) {
    return {
      rows: [],
      detectedHeaders: [],
      missingRequiredColumns: ['Trick Title', 'Category', 'YouTube URL'],
    };
  }

  const nonEmptyGrid = grid.filter((row) =>
    row.some((cell) => String(cell ?? '').trim() !== '')
  );

  if (nonEmptyGrid.length === 0) {
    return {
      rows: [],
      detectedHeaders: [],
      missingRequiredColumns: ['Trick Title', 'Category', 'YouTube URL'],
    };
  }

  const headerRow = nonEmptyGrid[0].map((cell) => String(cell ?? '').trim());
  const columnIndexByKey = new Map<CanonicalColumnKey, number>();

  headerRow.forEach((header, idx) => {
    const canonical = HEADER_ALIAS_MAP.get(normalizeHeaderToken(header));
    if (canonical && !columnIndexByKey.has(canonical)) {
      columnIndexByKey.set(canonical, idx);
    }
  });

  const missingRequiredColumns: string[] = [];
  if (!columnIndexByKey.has('title')) missingRequiredColumns.push('Trick Title');
  if (!columnIndexByKey.has('category')) missingRequiredColumns.push('Category');
  if (!columnIndexByKey.has('youtubeUrl')) missingRequiredColumns.push('YouTube URL');

  const categoryMap = new Map<string, Category>();
  existingCategories.forEach((cat) => {
    categoryMap.set(cat.name.trim().toLowerCase(), cat);
  });

  const dataRows = nonEmptyGrid.slice(1);
  const parsedRows: ParsedImportRow[] = dataRows.map((rawCells, idx) => {
    const rowNumber = idx + 2; // 1-indexed spreadsheet row (row 1 is header)
    const getCell = (key: CanonicalColumnKey): string => {
      const colIdx = columnIndexByKey.get(key);
      if (colIdx === undefined) return '';
      return String(rawCells[colIdx] ?? '').trim();
    };

    const title = getCell('title');
    const categoryName = getCell('category');
    const youtubeUrl = getCell('youtubeUrl');
    const correctAnswer = getCell('correctAnswer');
    const rawIsFree = getCell('isFree');
    const rawSortOrder = getCell('sortOrder');

    const errors: string[] = [];

    if (!title) {
      errors.push('Trick Title is required');
    }

    if (!categoryName) {
      errors.push('Category is required');
    }

    const youtubeVideoId = youtubeUrl ? extractYoutubeId(youtubeUrl) : null;
    if (!youtubeUrl) {
      errors.push('YouTube URL is required');
    } else if (!youtubeVideoId) {
      errors.push('Invalid YouTube URL');
    }

    const freeCheck = parseFreeBoolean(rawIsFree);
    if (!freeCheck.valid) {
      errors.push(`Unrecognized Free value ("${rawIsFree}") — use Yes or No`);
    }

    let sortOrder: number | undefined;
    if (rawSortOrder !== '') {
      const parsedNum = Number(rawSortOrder);
      if (!Number.isFinite(parsedNum) || parsedNum < 0 || !Number.isInteger(parsedNum)) {
        errors.push(`Order must be a non-negative integer ("${rawSortOrder}")`);
      } else {
        sortOrder = parsedNum;
      }
    }

    const matchedCat = categoryName
      ? categoryMap.get(categoryName.toLowerCase()) ?? null
      : null;

    return {
      rowNumber,
      title,
      categoryName,
      matchedCategoryId: matchedCat ? matchedCat.id : null,
      isNewCategory: Boolean(categoryName && !matchedCat),
      youtubeUrl,
      youtubeVideoId,
      correctAnswer,
      isFree: freeCheck.value,
      sortOrder,
      isValid: errors.length === 0 && missingRequiredColumns.length === 0,
      errors,
    };
  });

  return {
    rows: parsedRows,
    detectedHeaders: headerRow.filter(Boolean),
    missingRequiredColumns,
  };
}

export async function parseSheetFile(
  file: File,
  existingCategories: Category[]
): Promise<SheetParseResult> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt')) {
    const text = await file.text();
    const grid = parseDelimitedText(text);
    return parseGridToImportRows(grid, existingCategories);
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      rows: [],
      detectedHeaders: [],
      missingRequiredColumns: ['Trick Title', 'Category', 'YouTube URL'],
    };
  }
  const worksheet = workbook.Sheets[firstSheetName];
  const grid = XLSX.utils.sheet_to_json<Array<unknown>>(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  return parseGridToImportRows(grid, existingCategories);
}

export function buildTemplateCsvContent(): string {
  const escapeCsv = (value: string | number): string => {
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    TEMPLATE_HEADERS.map(escapeCsv).join(','),
    ...TEMPLATE_SAMPLE_ROWS.map((row) => row.map(escapeCsv).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadTemplateCsv(): void {
  const csv = buildTemplateCsvContent();
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'mathtricks-import-template.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTemplateXlsx(): void {
  const workbook = XLSX.utils.book_new();

  const mainSheetData: Array<Array<string | number>> = [
    [...TEMPLATE_HEADERS],
    ...TEMPLATE_SAMPLE_ROWS,
  ];
  const mainSheet = XLSX.utils.aoa_to_sheet(mainSheetData);
  mainSheet['!cols'] = [
    { wch: 44 }, // Trick Title
    { wch: 24 }, // Category
    { wch: 46 }, // YouTube URL
    { wch: 24 }, // Correct Answer
    { wch: 12 }, // Free
    { wch: 10 }, // Order
  ];
  XLSX.utils.book_append_sheet(workbook, mainSheet, 'Tricks Template');

  const guideData: Array<Array<string>> = [
    ['Column', 'Required', 'Description & Examples'],
    ['Trick Title', 'Required', 'Video trick title displayed in the sidebar and learning workspace.'],
    [
      'Category',
      'Required',
      'Module category name (e.g., Mental Arithmetic). If it does not exist yet, it will be created automatically.',
    ],
    [
      'YouTube URL',
      'Required',
      'Valid YouTube URL in youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/... format.',
    ],
    [
      'Correct Answer',
      'Optional',
      'Answer key for the instant answer checker. Separate multiple accepted variants with | (e.g., x=3, y=2 | 3, 2).',
    ],
    [
      'Free',
      'Optional',
      'Use "Yes" if the trick is a free preview, or "No" for Lifetime Members only. Defaults to No.',
    ],
    [
      'Order',
      'Optional',
      'Display order inside the category. Leave blank to append automatically.',
    ],
  ];
  const guideSheet = XLSX.utils.aoa_to_sheet(guideData);
  guideSheet['!cols'] = [{ wch: 18 }, { wch: 12 }, { wch: 76 }];
  XLSX.utils.book_append_sheet(workbook, guideSheet, 'Import Guide');

  XLSX.writeFile(workbook, 'mathtricks-import-template.xlsx');
}

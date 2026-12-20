/**
 * Normalizes a student or admin answer string for fair comparison:
 * - trims and lowercases
 * - strips English comma thousands separators (e.g. "2,025" -> "2025") and
 *   European/Indonesian dot thousands separators (e.g. "2.025" -> "2025")
 * - preserves decimals (e.g. "3.14", "10.5") and coordinate pairs (e.g. "3, 2", "x=3, y=2")
 * - normalizes whitespace around common math operators (=, /, ,, +)
 */
export function normalizeAnswerToken(raw: string): string {
  let collapsed = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!collapsed) return '';

  // Match English integer format with comma thousands grouping (e.g. 2,025, 1,250,000, -9,312)
  // while preserving decimals (3.14) and space-separated coordinate pairs (3, 2).
  collapsed = collapsed.replace(
    /(^|[^\d.,])(\d{1,3}(?:,\d{3})+)(?=$|[^\d.,]|\.(?!\d)|,(?!\d))/g,
    (_match, prefix: string, digitsWithCommas: string) =>
      `${prefix}${digitsWithCommas.replace(/,/g, '')}`
  );

  // Also support dot thousands grouping (e.g. 2.025, 1.250.000, -9.312) for international learners
  collapsed = collapsed.replace(
    /(^|[^\d.,])(\d{1,3}(?:\.\d{3})+)(?=$|[^\d.,]|\.(?!\d)|,(?!\d))/g,
    (_match, prefix: string, digitsWithDots: string) =>
      `${prefix}${digitsWithDots.replace(/\./g, '')}`
  );

  // Normalize spaces around common math symbols (=, /, ,, +)
  return collapsed.replace(/\s*([=/,+])\s*/g, '$1');
}

export function parseCorrectAnswersList(raw: string | null | undefined): string[] {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return [];
  return trimmed
    .split('|')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function serializeCorrectAnswersList(options: string[]): string {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  options.forEach((opt) => {
    opt
      .split('|')
      .map((part) => part.trim())
      .filter(Boolean)
      .forEach((part) => {
        const dedupeKey = part.toLowerCase();
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          cleaned.push(part);
        }
      });
  });

  return cleaned.join(' | ');
}

function isBoundaryMatch(input: string, variant: string): boolean {
  if (!input || !variant) return false;
  if (input === variant) return true;

  const startsWithDigit = /^\d/.test(variant);
  const endsWithDigit = /\d$/.test(variant);
  const isWordOrMathChar = (ch: string) => /^[a-z0-9_]$/.test(ch);

  let searchFrom = 0;
  while (searchFrom <= input.length - variant.length) {
    const idx = input.indexOf(variant, searchFrom);
    if (idx === -1) return false;

    const endIdx = idx + variant.length;
    const prevChar = idx > 0 ? input[idx - 1] : '';
    const prevPrevChar = idx > 1 ? input[idx - 2] : '';
    const nextChar = endIdx < input.length ? input[endIdx] : '';
    const nextNextChar = endIdx + 1 < input.length ? input[endIdx + 1] : '';

    let leftOk = true;
    if (prevChar && isWordOrMathChar(prevChar)) {
      leftOk = false;
    }
    if (
      leftOk &&
      startsWithDigit &&
      (prevChar === '-' ||
        prevChar === '/' ||
        ((prevChar === '.' || prevChar === ',') && /\d/.test(prevPrevChar)))
    ) {
      leftOk = false;
    }

    let rightOk = true;
    if (nextChar && isWordOrMathChar(nextChar)) {
      rightOk = false;
    }
    if (
      rightOk &&
      endsWithDigit &&
      (nextChar === '.' || nextChar === ',' || nextChar === '/') &&
      /\d/.test(nextNextChar)
    ) {
      rightOk = false;
    }

    if (leftOk && rightOk) {
      return true;
    }

    searchFrom = idx + 1;
  }

  return false;
}

export type AnswerCheckStatus = 'correct' | 'wrong' | 'unconfigured';

/**
 * Checks a user's submitted comment answer against the admin-configured correct answer(s).
 * Supports:
 * - Multiple accepted answers separated by "|" (e.g. "10 | ten")
 * - Single-word/token matching inside a longer comment (e.g. "the answer is 10" matches "10")
 *   while avoiding partial-digit false positives ("100" or "10.5" will NOT match "10").
 */
export function checkTrickAnswer(
  userInput: string,
  correctAnswer: string | null | undefined
): AnswerCheckStatus {
  const configured = (correctAnswer ?? '').trim();
  if (!configured) return 'unconfigured';

  const normalizedInput = normalizeAnswerToken(userInput);
  if (!normalizedInput) return 'wrong';

  const acceptedVariants = parseCorrectAnswersList(configured)
    .map((part) => normalizeAnswerToken(part))
    .filter(Boolean);

  if (acceptedVariants.length === 0) return 'unconfigured';

  const matched = acceptedVariants.some((variant) =>
    isBoundaryMatch(normalizedInput, variant)
  );

  return matched ? 'correct' : 'wrong';
}

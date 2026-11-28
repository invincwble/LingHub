export interface DiffChar {
  char: string;
  status: 'correct' | 'wrong' | 'missing';
}

export interface TypingComparison {
  isExact: boolean;
  isNormalizedMatch: boolean;
  chars: DiffChar[];
}

function normalizeForCompare(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'()]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Compares the user's typed answer against the expected card text.
 */
export function compareTypedAnswer(typed: string, expected: string): TypingComparison {
  const cleanTyped = typed.trim();
  const cleanExpected = expected.trim();
  const isExact = cleanTyped === cleanExpected;
  const isNormalizedMatch = normalizeForCompare(cleanTyped) === normalizeForCompare(cleanExpected);

  const chars: DiffChar[] = [];
  const maxLen = Math.max(cleanTyped.length, cleanExpected.length);

  for (let i = 0; i < maxLen; i += 1) {
    const tChar = cleanTyped[i];
    const eChar = cleanExpected[i];

    if (tChar !== undefined && eChar !== undefined) {
      chars.push({
        char: tChar,
        status: tChar.toLowerCase() === eChar.toLowerCase() ? 'correct' : 'wrong',
      });
    } else if (eChar !== undefined) {
      chars.push({
        char: eChar,
        status: 'missing',
      });
    } else if (tChar !== undefined) {
      chars.push({
        char: tChar,
        status: 'wrong',
      });
    }
  }

  return {
    isExact,
    isNormalizedMatch,
    chars,
  };
}

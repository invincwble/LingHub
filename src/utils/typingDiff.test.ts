import { describe, expect, it } from 'vitest';
import { compareTypedAnswer } from './typingDiff';

describe('compareTypedAnswer', () => {
  it('detects normalized match ignoring case and punctuation', () => {
    const result = compareTypedAnswer('how is it going', 'How is it going?');
    expect(result.isNormalizedMatch).toBe(true);
    expect(result.isExact).toBe(false);
  });

  it('marks wrong and missing characters', () => {
    const result = compareTypedAnswer('helo', 'hello');
    expect(result.isNormalizedMatch).toBe(false);
    expect(result.chars.some((c) => c.status === 'wrong')).toBe(true);
    expect(result.chars.some((c) => c.status === 'missing')).toBe(true);
  });
});

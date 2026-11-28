import { describe, expect, it } from 'vitest';
import {
  buildLyricBlanks,
  extractYouTubeId,
  formatLrcTimestamp,
  normalizeLyricWord,
  parseLyrics,
  serializeLrcLines,
} from './lyrics';

describe('lyrics utilities', () => {
  it('extracts YouTube video IDs from common URL formats', () => {
    expect(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=abc')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://example.com/nope')).toBeNull();
  });

  it('parses LRC timestamped lyrics in chronological order', () => {
    const sample = `[ar:Artist]\n[00:12.50] Hello from the other side\n[00:05.00] Hello, it's me`;
    const parsed = parseLyrics(sample);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].time).toBeCloseTo(5, 2);
    expect(parsed[0].text).toBe("Hello, it's me");
    expect(parsed[1].time).toBeCloseTo(12.5, 2);
  });

  it('generates blanks and 4 multiple choice options per blank', () => {
    const lines = parseLyrics('[00:01.00] Never gonna give you up\n[00:04.00] Never gonna let you down');
    const challenge = buildLyricBlanks(lines, 'medium');
    const blanks = challenge.flatMap((l) => l.tokens.filter((t) => t.isBlank));
    expect(blanks.length).toBeGreaterThan(0);
    for (const blank of blanks) {
      expect(blank.options).toHaveLength(4);
      expect(blank.options.map(normalizeLyricWord)).toContain(blank.cleanWord);
    }
  });

  it('formats and serializes LRC timestamps cleanly', () => {
    expect(formatLrcTimestamp(75.42)).toBe('01:15.42');
    const serialized = serializeLrcLines([
      { time: 5.5, text: 'First line' },
      { time: null, text: 'Second line' },
    ]);
    expect(serialized).toBe('[00:05.50] First line\nSecond line');
  });
});

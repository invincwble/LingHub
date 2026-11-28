export type MusicDifficulty = 'easy' | 'medium' | 'hard';

export interface LyricLine {
  index: number;
  time: number | null; // seconds, null when plain lyrics
  text: string;
}

export interface LyricToken {
  id: string;
  raw: string;
  cleanWord: string;
  isBlank: boolean;
  options: string[];
}

export interface LyricChallengeLine extends LyricLine {
  tokens: LyricToken[];
}

export interface LrcSearchResult {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration: number;
  syncedLyrics: string | null;
  plainLyrics: string | null;
}

const FALLBACK_DISTRACTORS = [
  'time',
  'heart',
  'night',
  'world',
  'light',
  'dream',
  'never',
  'again',
  'always',
  'alone',
  'away',
  'back',
  'feel',
  'know',
  'love',
  'mind',
  'life',
  'home',
  'eyes',
  'fire',
];

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      return seg && /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : null;
    }

    if (host.endsWith('youtube.com')) {
      const vParam = url.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        return vParam;
      }
      const parts = url.pathname.split('/').filter(Boolean);
      const markerIndex = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v');
      if (markerIndex >= 0 && parts[markerIndex + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[markerIndex + 1])) {
        return parts[markerIndex + 1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function getYouTubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function normalizeLyricWord(word: string): string {
  return word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const LRC_TIME_REGEX = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

export function parseLyrics(raw: string): LyricLine[] {
  const rawLines = raw.split(/\r?\n/);
  const timedLines: Array<{ time: number; text: string }> = [];
  const plainLines: string[] = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Ignore LRC metadata tags like [ar:Artist], [ti:Title], [al:Album]
    if (/^\[[a-zA-Z]+:.*\]$/.test(trimmed)) {
      continue;
    }

    const matches = [...trimmed.matchAll(LRC_TIME_REGEX)];
    if (matches.length > 0) {
      const cleanText = trimmed.replace(LRC_TIME_REGEX, '').trim();
      if (!cleanText) continue;

      for (const m of matches) {
        const minutes = Number(m[1]);
        const seconds = Number(m[2]);
        const fracRaw = m[3] ?? '0';
        const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
        timedLines.push({ time: minutes * 60 + seconds + frac, text: cleanText });
      }
    } else {
      plainLines.push(trimmed);
    }
  }

  if (timedLines.length > 0) {
    timedLines.sort((a, b) => a.time - b.time);
    return timedLines.map((item, index) => ({
      index,
      time: item.time,
      text: item.text,
    }));
  }

  return plainLines.map((text, index) => ({
    index,
    time: null,
    text,
  }));
}

export function formatLrcTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe - Math.floor(safe)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function serializeLrcLines(lines: Array<{ time: number | null; text: string }>): string {
  return lines
    .filter((l) => l.text.trim().length > 0)
    .map((l) => (l.time !== null ? `[${formatLrcTimestamp(l.time)}] ${l.text.trim()}` : l.text.trim()))
    .join('\n');
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function buildLyricBlanks(
  lines: LyricLine[],
  difficulty: MusicDifficulty,
  seed = 'default',
): LyricChallengeLine[] {
  const ratio = difficulty === 'easy' ? 0.16 : difficulty === 'medium' ? 0.3 : 0.48;

  // Build vocabulary pool from the song itself for realistic distractors
  const vocabSet = new Set<string>();
  for (const line of lines) {
    const words = line.text.match(/[A-Za-zÀ-ÿ0-9']+/g) ?? [];
    for (const w of words) {
      const clean = normalizeLyricWord(w);
      if (clean.length >= 3) {
        vocabSet.add(w.replace(/^'+|'+$/g, ''));
      }
    }
  }
  const vocabPool = [...vocabSet];

  return lines.map((line) => {
    const parts = line.text.split(/(\s+)/);
    const candidateIndices: number[] = [];

    parts.forEach((part, idx) => {
      const clean = normalizeLyricWord(part);
      if (clean.length >= 3 && /[a-z]/i.test(clean)) {
        candidateIndices.push(idx);
      }
    });

    const targetCount =
      candidateIndices.length === 0
        ? 0
        : Math.max(1, Math.min(candidateIndices.length, Math.round(candidateIndices.length * ratio)));

    // Pick blanks per line + difficulty + round seed
    const ranked = [...candidateIndices].sort(
      (a, b) =>
        (deterministicHash(`${seed}-${line.index}-${difficulty}-${parts[a]}-${a}`) % 1000) -
        (deterministicHash(`${seed}-${line.index}-${difficulty}-${parts[b]}-${b}`) % 1000),
    );
    const chosenSet = new Set(ranked.slice(0, targetCount));

    const tokens: LyricToken[] = parts.map((raw, tokenIdx) => {
      const cleanWord = normalizeLyricWord(raw);
      const isBlank = chosenSet.has(tokenIdx);

      if (!isBlank) {
        return {
          id: `${line.index}-${tokenIdx}`,
          raw,
          cleanWord,
          isBlank: false,
          options: [],
        };
      }

      const displayAnswer = raw.replace(/^[^A-Za-zÀ-ÿ0-9']+|[^A-Za-zÀ-ÿ0-9']+$/g, '') || raw;
      const distractors: string[] = [];
      const usedNorms = new Set([cleanWord]);

      const sourcePool = [...vocabPool, ...FALLBACK_DISTRACTORS];
      const offset =
        deterministicHash(`${seed}-${line.index}-${tokenIdx}-${displayAnswer}`) % Math.max(1, sourcePool.length);

      for (let i = 0; i < sourcePool.length && distractors.length < 3; i += 1) {
        const candidate = sourcePool[(offset + i) % sourcePool.length];
        const norm = normalizeLyricWord(candidate);
        if (norm.length >= 3 && !usedNorms.has(norm)) {
          usedNorms.add(norm);
          distractors.push(candidate.toLowerCase());
        }
      }

      const options = [displayAnswer.toLowerCase(), ...distractors].sort(
        (a, b) =>
          (deterministicHash(`${seed}-${line.index}-${tokenIdx}-${a}`) % 1000) -
          (deterministicHash(`${seed}-${line.index}-${tokenIdx}-${b}`) % 1000),
      );

      return {
        id: `${line.index}-${tokenIdx}`,
        raw,
        cleanWord,
        isBlank: true,
        options,
      };
    });

    return {
      ...line,
      tokens,
    };
  });
}

export async function fetchYouTubeMeta(videoId: string): Promise<{ title: string; artist: string }> {
  const url = `https://noembed.com/embed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Não foi possível obter os dados do vídeo.');
  }
  const data = (await res.json()) as { title?: string; author_name?: string };
  const rawTitle = (data.title ?? '').trim();
  const cleanTitle = rawTitle
    .replace(/\((?:official|music|lyric|lyrics|audio|video|hd|4k|visualizer)[^)]*\)/gi, '')
    .replace(/\[(?:official|music|lyric|lyrics|audio|video|hd|4k|visualizer)[^\]]*\]/gi, '')
    .trim();

  if (cleanTitle.includes(' - ')) {
    const [artistPart, ...titleParts] = cleanTitle.split(' - ');
    return {
      artist: artistPart.trim(),
      title: titleParts.join(' - ').trim(),
    };
  }

  return {
    title: cleanTitle || 'Música do YouTube',
    artist: (data.author_name ?? '').replace(/\s*-\s*Topic$/i, '').trim(),
  };
}

export async function searchSyncedLyrics(query: string): Promise<LrcSearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) {
    throw new Error('Não foi possível buscar a letra agora.');
  }
  const results = (await res.json()) as LrcSearchResult[];
  return Array.isArray(results) ? results.slice(0, 8) : [];
}

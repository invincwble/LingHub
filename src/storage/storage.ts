import { createNewCard } from '../engine/srs';
import type { AppData, Card, GameRecords, ShortVideoItem, StudyStats } from '../types/anki';

const STORAGE_KEY = 'linghub_anki_data_v2';
const SHORTS_STORAGE_KEY = 'linghub_shorts_v1';

export function loadShorts(): ShortVideoItem[] {
  try {
    const raw = localStorage.getItem(SHORTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ShortVideoItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveShorts(shorts: ShortVideoItem[]): void {
  try {
    localStorage.setItem(SHORTS_STORAGE_KEY, JSON.stringify(shorts));
  } catch {
    // ignore storage errors
  }
}

export function createInitialGameRecords(): GameRecords {
  return {
    bestRpgFloor: 0,
    bestRainScore: 0,
    bestBlitzScore: 0,
    bestBlitzStreak: 0,
  };
}

export function getTodayKey(now = Date.now()): string {
  const d = new Date(now);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createInitialStats(now = Date.now()): StudyStats {
  return {
    streak: 0,
    lastStudyDate: null,
    todayDate: getTodayKey(now),
    todayReviewed: 0,
    todayNew: 0,
    totalReviews: 0,
    history: {},
  };
}

export function createInitialAppData(now = Date.now()): AppData {
  return {
    version: 1,
    decks: [],
    cards: [],
    songs: [],
    gameRecords: createInitialGameRecords(),
    stats: createInitialStats(now),
    settings: {
      autoPlayAudio: false,
      showPhonetic: true,
      theme: 'dark',
      studyMode: 'classic',
    },
  };
}

export function normalizeStatsForToday(stats: StudyStats, now = Date.now()): StudyStats {
  const today = getTodayKey(now);
  if (stats.todayDate === today) {
    return stats;
  }

  // Check if streak is still alive (studied yesterday)
  const yesterday = getTodayKey(now - 24 * 60 * 60 * 1000);
  const streakAlive = stats.lastStudyDate === yesterday || stats.lastStudyDate === today;

  return {
    ...stats,
    streak: streakAlive ? stats.streak : 0,
    todayDate: today,
    todayReviewed: 0,
    todayNew: 0,
  };
}

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialAppData();
      saveAppData(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as AppData;
    if (!parsed || !Array.isArray(parsed.decks) || !Array.isArray(parsed.cards)) {
      return createInitialAppData();
    }
    return {
      ...parsed,
      songs: Array.isArray(parsed.songs) ? parsed.songs : [],
      gameRecords: {
        bestRpgFloor: parsed.gameRecords?.bestRpgFloor ?? 0,
        bestRainScore: parsed.gameRecords?.bestRainScore ?? 0,
        bestBlitzScore: parsed.gameRecords?.bestBlitzScore ?? 0,
        bestBlitzStreak: parsed.gameRecords?.bestBlitzStreak ?? 0,
      },
      stats: normalizeStatsForToday(parsed.stats ?? createInitialStats()),
      settings: {
        autoPlayAudio: parsed.settings?.autoPlayAudio ?? false,
        showPhonetic: parsed.settings?.showPhonetic ?? true,
        theme: parsed.settings?.theme ?? 'dark',
        studyMode: parsed.settings?.studyMode ?? 'classic',
        geminiApiKey: parsed.settings?.geminiApiKey ?? '',
        youtubeApiKey: parsed.settings?.youtubeApiKey ?? '',
      },
    };
  } catch {
    return createInitialAppData();
  }
}

export function saveAppData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('Erro ao salvar dados no navegador:', err);
  }
}

export function recordReviewInStats(stats: StudyStats, wasNew: boolean, now = Date.now()): StudyStats {
  const normalized = normalizeStatsForToday(stats, now);
  const today = getTodayKey(now);
  const yesterday = getTodayKey(now - 24 * 60 * 60 * 1000);

  let nextStreak = normalized.streak;
  if (normalized.lastStudyDate !== today) {
    nextStreak = normalized.lastStudyDate === yesterday ? normalized.streak + 1 : 1;
  }

  return {
    ...normalized,
    streak: nextStreak,
    lastStudyDate: today,
    todayReviewed: normalized.todayReviewed + 1,
    todayNew: normalized.todayNew + (wasNew ? 1 : 0),
    totalReviews: normalized.totalReviews + 1,
    history: {
      ...normalized.history,
      [today]: (normalized.history[today] ?? 0) + 1,
    },
  };
}

/**
 * Parses bulk text (TSV/CSV/semicolon) into new cards for a deck.
 * Expected format per line: front <sep> back [<sep> example [<sep> phonetic]]
 */
export function parseBulkCardsText(text: string, deckId: string): Card[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  const now = Date.now();
  const created: Card[] = [];

  lines.forEach((line, index) => {
    const separator = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const parts = line.split(separator).map((p) => p.trim());
    if (parts.length < 2 || !parts[0] || !parts[1]) {
      return;
    }
    created.push(
      createNewCard(
        {
          id: `card-${now}-${index}-${Math.random().toString(36).slice(2, 7)}`,
          deckId,
          front: parts[0],
          back: parts[1],
          example: parts[2] || undefined,
          phonetic: parts[3] || undefined,
          tags: ['importado'],
        },
        now + index,
      ),
    );
  });

  return created;
}

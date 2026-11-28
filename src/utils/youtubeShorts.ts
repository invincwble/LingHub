import type { ShortVideoItem } from '../types/anki';

export interface ShortsFeedPage {
  items: ShortVideoItem[];
  nextPageToken: string | null;
}

export interface ShortsAlgoState {
  weights: Record<string, number>;
  seenIds: string[];
}

const ALGO_STORAGE_KEY = 'linghub_shorts_algo_v1';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'your',
  'you',
  'are',
  'was',
  'have',
  'has',
  'not',
  'but',
  'what',
  'when',
  'how',
  'why',
  'who',
  'shorts',
  'short',
  'youtube',
  'video',
  'english',
  'viral',
  'fyp',
]);

const EXPLORE_SEEDS = [
  'mrbeast shorts',
  'ishowspeed shorts',
  'funny moments english shorts',
  'podcast clips english shorts',
  'street interview english shorts',
  'gaming moments shorts',
];

export function loadShortsAlgoState(): ShortsAlgoState {
  try {
    const raw = localStorage.getItem(ALGO_STORAGE_KEY);
    if (!raw) return { weights: {}, seenIds: [] };
    const parsed = JSON.parse(raw) as Partial<ShortsAlgoState>;
    return {
      weights: parsed.weights && typeof parsed.weights === 'object' ? parsed.weights : {},
      seenIds: Array.isArray(parsed.seenIds) ? parsed.seenIds.slice(-150) : [],
    };
  } catch {
    return { weights: {}, seenIds: [] };
  }
}

export function saveShortsAlgoState(state: ShortsAlgoState): void {
  try {
    localStorage.setItem(
      ALGO_STORAGE_KEY,
      JSON.stringify({
        weights: state.weights,
        seenIds: state.seenIds.slice(-150),
      }),
    );
  } catch {
    // ignore
  }
}

export function clearShortsAlgoState(): ShortsAlgoState {
  const empty: ShortsAlgoState = { weights: {}, seenIds: [] };
  saveShortsAlgoState(empty);
  return empty;
}

function extractKeywords(video: ShortVideoItem): string[] {
  const combined = `${video.channel} ${video.title}`
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');

  const tokens = combined
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  return [...new Set(tokens)].slice(0, 6);
}

export function recordShortWatchSignal(
  state: ShortsAlgoState,
  video: ShortVideoItem,
  watchedMs: number,
  liked = false,
): ShortsAlgoState {
  const delta = liked ? 4 : watchedMs >= 4500 ? 2 : watchedMs < 1800 ? -1 : 0;
  const nextWeights = { ...state.weights };

  if (delta !== 0) {
    for (const kw of extractKeywords(video)) {
      const updated = (nextWeights[kw] ?? 0) + delta;
      if (updated <= 0) {
        delete nextWeights[kw];
      } else {
        nextWeights[kw] = Math.min(30, updated);
      }
    }
  }

  const nextSeen = state.seenIds.includes(video.youtubeId)
    ? state.seenIds
    : [...state.seenIds.slice(-149), video.youtubeId];

  const nextState: ShortsAlgoState = {
    weights: nextWeights,
    seenIds: nextSeen,
  };
  saveShortsAlgoState(nextState);
  return nextState;
}

export function buildForYouQuery(state: ShortsAlgoState): { query: string; reason: string } {
  const ranked = Object.entries(state.weights)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);

  if (ranked.length === 0) {
    const seed = EXPLORE_SEEDS[Math.floor(Math.random() * EXPLORE_SEEDS.length)];
    return {
      query: seed,
      reason: 'Explorando Shorts em inglês',
    };
  }

  // Pick top 1-2 interests (with slight randomness among top 5 so feed stays fresh)
  const topPool = ranked.slice(0, Math.min(5, ranked.length));
  const primary = topPool[Math.floor(Math.random() * Math.min(2, topPool.length))][0];
  const secondary =
    topPool.length > 1 && Math.random() >= 0.45
      ? topPool[Math.floor(Math.random() * topPool.length)][0]
      : '';

  const terms = secondary && secondary !== primary ? `${primary} ${secondary}` : primary;
  return {
    query: `${terms} shorts`,
    reason: `Baseado em: ${terms}`,
  };
}

export async function fetchYouTubeShortsFeed(
  apiKey: string,
  query: string,
  pageToken?: string | null,
  regionCode?: string,
): Promise<ShortsFeedPage> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Configure sua chave API do YouTube nas Configurações para carregar o feed automático.');
  }

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoDuration: 'short',
    relevanceLanguage: 'en',
    maxResults: '15',
    q: query,
    key: cleanKey,
  });

  if (regionCode) {
    params.set('regionCode', regionCode);
  }
  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`);
  if (!res.ok) {
    if (res.status === 400 || res.status === 403) {
      throw new Error('Chave API do YouTube inválida ou YouTube Data API v3 não ativada no projeto.');
    }
    throw new Error(`Erro ao buscar Shorts (${res.status}).`);
  }

  const data = (await res.json()) as {
    nextPageToken?: string;
    items?: Array<{
      id?: { videoId?: string };
      snippet?: { title?: string; channelTitle?: string };
    }>;
  };

  const now = Date.now();
  const items: ShortVideoItem[] = (data.items ?? [])
    .filter((entry) => Boolean(entry.id?.videoId))
    .map((entry, idx) => ({
      id: `yt-${entry.id!.videoId}-${now}-${idx}`,
      youtubeId: entry.id!.videoId!,
      title: entry.snippet?.title ?? 'English Short',
      channel: entry.snippet?.channelTitle ?? 'YouTube Shorts',
      createdAt: now + idx,
    }));

  return {
    items,
    nextPageToken: data.nextPageToken ?? null,
  };
}

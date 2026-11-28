import { doc, getDoc, setDoc } from 'firebase/firestore';
import { createInitialGameRecords, createInitialStats, normalizeStatsForToday } from '../storage/storage';
import type { AppData } from '../types/anki';
import { db } from './config';

interface CloudUserDoc extends AppData {
  updatedAt: number;
}

function normalizeCloudData(raw: Partial<CloudUserDoc>): AppData {
  const defaults = createInitialGameRecords();
  return {
    version: typeof raw.version === 'number' ? raw.version : 1,
    decks: Array.isArray(raw.decks) ? raw.decks : [],
    cards: Array.isArray(raw.cards) ? raw.cards : [],
    songs: Array.isArray(raw.songs) ? raw.songs : [],
    gameRecords: {
      bestRpgFloor: raw.gameRecords?.bestRpgFloor ?? defaults.bestRpgFloor,
      bestRainScore: raw.gameRecords?.bestRainScore ?? defaults.bestRainScore,
      bestBlitzScore: raw.gameRecords?.bestBlitzScore ?? defaults.bestBlitzScore,
      bestBlitzStreak: raw.gameRecords?.bestBlitzStreak ?? defaults.bestBlitzStreak,
    },
    stats: normalizeStatsForToday(raw.stats ?? createInitialStats()),
    settings: {
      autoPlayAudio: raw.settings?.autoPlayAudio ?? false,
      showPhonetic: raw.settings?.showPhonetic ?? true,
      theme: raw.settings?.theme ?? 'dark',
      studyMode: raw.settings?.studyMode ?? 'classic',
      geminiApiKey: raw.settings?.geminiApiKey ?? '',
      youtubeApiKey: raw.settings?.youtubeApiKey ?? '',
    },
  };
}

export async function loadUserCloudData(uid: string): Promise<AppData | null> {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    return null;
  }
  return normalizeCloudData(snap.data() as Partial<CloudUserDoc>);
}

export async function saveUserCloudData(uid: string, data: AppData): Promise<void> {
  const ref = doc(db, 'users', uid);
  // Strip undefined values since Firestore rejects undefined fields
  const cleanPayload = JSON.parse(
    JSON.stringify({
      version: data.version,
      decks: data.decks,
      cards: data.cards,
      songs: data.songs,
      gameRecords: data.gameRecords,
      stats: data.stats,
      settings: data.settings,
      updatedAt: Date.now(),
    }),
  ) as CloudUserDoc;

  await setDoc(ref, cleanPayload);
}

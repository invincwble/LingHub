export type CardState = 'new' | 'learning' | 'review' | 'relearning';

/** 1 = Errei (Again), 2 = Difícil (Hard), 3 = Bom (Good), 4 = Fácil (Easy) */
export type ReviewRating = 1 | 2 | 3 | 4;

export interface Card {
  id: string;
  deckId: string;
  front: string;
  back: string;
  phonetic?: string;
  example?: string;
  exampleTranslation?: string;
  notes?: string;
  tags: string[];
  state: CardState;
  due: number; // timestamp in ms
  interval: number; // days
  easeFactor: number; // default 2.5
  reps: number;
  lapses: number;
  stepIndex: number;
  createdAt: number;
  updatedAt: number;
}

export interface Deck {
  id: string;
  name: string;
  description: string;
  language: string; // e.g. 'en-US'
  nativeLanguage: string; // e.g. 'pt-BR'
  newCardsPerDay: number;
  reviewsPerDay: number;
  createdAt: number;
}

export interface StudyStats {
  streak: number;
  lastStudyDate: string | null; // YYYY-MM-DD
  todayDate: string;
  todayReviewed: number;
  todayNew: number;
  totalReviews: number;
  history: Record<string, number>;
}

export type StudyMode = 'classic' | 'typing' | 'listen' | 'match' | 'truefalse' | 'memory';

export interface AppSettings {
  autoPlayAudio: boolean;
  showPhonetic: boolean;
  theme: 'dark' | 'light';
  studyMode: StudyMode;
  geminiApiKey?: string;
  youtubeApiKey?: string;
}

export interface ShortVideoItem {
  id: string;
  youtubeId: string;
  title: string;
  channel: string;
  createdAt: number;
}

export interface SongItem {
  id: string;
  youtubeId: string;
  title: string;
  artist: string;
  language: string;
  lyrics: string; // LRC timestamped or plain lyrics
  bestScore?: number;
  createdAt: number;
}

export interface GameRecords {
  bestRpgFloor: number;
  bestRainScore: number;
  bestBlitzScore: number;
  bestBlitzStreak: number;
}

export interface AppData {
  version: number;
  decks: Deck[];
  cards: Card[];
  songs: SongItem[];
  gameRecords: GameRecords;
  stats: StudyStats;
  settings: AppSettings;
}

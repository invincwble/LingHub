import type { Card, ReviewRating } from '../types/anki';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MIN_EASE = 1.3;
const DEFAULT_EASE = 2.5;
const HARD_INTERVAL_DAYS = 1;
const MEDIUM_INTERVAL_DAYS = 3;
const EASY_INTERVAL_DAYS = 7;
const EASY_LADDER_DAYS = [7, 15, 30, 60, 90] as const;
const MAX_INTERVAL_DAYS = 90;

function getNextEasyInterval(currentInterval: number): number {
  for (const step of EASY_LADDER_DAYS) {
    if (currentInterval < step) {
      return step;
    }
  }
  return MAX_INTERVAL_DAYS;
}

export function createNewCard(
  partial: Omit<
    Card,
    'state' | 'due' | 'interval' | 'easeFactor' | 'reps' | 'lapses' | 'stepIndex' | 'createdAt' | 'updatedAt'
  >,
  now = Date.now(),
): Card {
  return {
    ...partial,
    state: 'new',
    due: now,
    interval: 0,
    easeFactor: DEFAULT_EASE,
    reps: 0,
    lapses: 0,
    stepIndex: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Schedules the next review of a card using an Anki-inspired SM-2 algorithm.
 */
export function scheduleCard(card: Card, rating: ReviewRating, now = Date.now()): Card {
  const updated: Card = { ...card, updatedAt: now };

  if (card.state === 'new' || card.state === 'learning' || card.state === 'relearning') {
    if (rating === 1) {
      // Again: 0 min (returns immediately to queue)
      updated.state = card.state === 'relearning' ? 'relearning' : 'learning';
      updated.stepIndex = 0;
      updated.interval = 0;
      updated.due = now;
      return updated;
    }

    const intervalDays =
      rating === 2 ? HARD_INTERVAL_DAYS : rating === 3 ? MEDIUM_INTERVAL_DAYS : EASY_INTERVAL_DAYS;

    updated.state = 'review';
    updated.stepIndex = 0;
    updated.interval = intervalDays;
    updated.reps = card.reps + 1;
    updated.due = now + intervalDays * DAY_MS;
    return updated;
  }

  // card.state === 'review'
  const currentInterval = Math.max(1, card.interval);

  if (rating === 1) {
    // Lapse: 0 min
    updated.state = 'relearning';
    updated.stepIndex = 0;
    updated.lapses = card.lapses + 1;
    updated.easeFactor = Math.max(MIN_EASE, Number((card.easeFactor - 0.2).toFixed(2)));
    updated.interval = 0;
    updated.due = now;
    return updated;
  }

  let nextEase = card.easeFactor;
  let nextInterval: number;

  if (rating === 2) {
    // Hard: at least 1 day, capped at 90 days
    nextEase = Math.max(MIN_EASE, Number((card.easeFactor - 0.15).toFixed(2)));
    nextInterval = Math.min(MAX_INTERVAL_DAYS, Math.max(HARD_INTERVAL_DAYS, Math.round(currentInterval * 1.2)));
  } else if (rating === 3) {
    // Medium: at least 3 days, capped at 90 days
    nextInterval = Math.min(MAX_INTERVAL_DAYS, Math.max(MEDIUM_INTERVAL_DAYS, Math.round(currentInterval * card.easeFactor)));
  } else {
    // Easy: 7 -> 15 -> 30 -> 60 -> 90 days (max 90)
    nextEase = Number((card.easeFactor + 0.15).toFixed(2));
    nextInterval = getNextEasyInterval(currentInterval);
  }

  updated.easeFactor = nextEase;
  updated.interval = nextInterval;
  updated.reps = card.reps + 1;
  updated.due = now + nextInterval * DAY_MS;
  return updated;
}

/**
 * Formats the next interval label shown on the 4 Anki answer buttons.
 */
export function formatIntervalPreview(card: Card, rating: ReviewRating, now = Date.now()): string {
  const simulated = scheduleCard(card, rating, now);
  const diffMs = Math.max(0, simulated.due - now);
  const diffMinutes = Math.round(diffMs / MINUTE_MS);

  if (diffMinutes === 0) {
    return '0 min';
  }
  if (diffMinutes < 60) {
    return `${diffMinutes} min`;
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} h`;
  }
  const diffDays = Math.round(diffMs / DAY_MS);
  if (diffDays <= MAX_INTERVAL_DAYS) {
    return diffDays === 1 ? '1 dia' : `${diffDays} dias`;
  }
  const diffMonths = Math.round(diffDays / 30);
  if (diffMonths < 12) {
    return diffMonths === 1 ? '1 mês' : `${diffMonths} meses`;
  }
  const diffYears = (diffDays / 365).toFixed(1).replace(/\.0$/, '');
  return `${diffYears} a`;
}

export interface DeckDueCounts {
  newCount: number;
  learningCount: number;
  reviewCount: number;
  totalDue: number;
  totalCards: number;
}

export function getDeckDueCounts(cards: Card[], deckId?: string, now = Date.now()): DeckDueCounts {
  const deckCards = deckId ? cards.filter((c) => c.deckId === deckId) : cards;
  let newCount = 0;
  let learningCount = 0;
  let reviewCount = 0;

  for (const card of deckCards) {
    if (card.state === 'new') {
      newCount += 1;
    } else if ((card.state === 'learning' || card.state === 'relearning') && card.due <= now) {
      learningCount += 1;
    } else if (card.state === 'review' && card.due <= now) {
      reviewCount += 1;
    }
  }

  return {
    newCount,
    learningCount,
    reviewCount,
    totalDue: newCount + learningCount + reviewCount,
    totalCards: deckCards.length,
  };
}

export function getStudyQueue(
  cards: Card[],
  deckId: string | undefined,
  newCardsLimit: number,
  now = Date.now(),
): Card[] {
  const deckCards = deckId ? cards.filter((c) => c.deckId === deckId) : cards;

  const learningDue = deckCards
    .filter((c) => (c.state === 'learning' || c.state === 'relearning') && c.due <= now)
    .sort((a, b) => a.due - b.due);

  const reviewDue = deckCards
    .filter((c) => c.state === 'review' && c.due <= now)
    .sort((a, b) => a.due - b.due);

  const newCards = deckCards
    .filter((c) => c.state === 'new')
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, Math.max(0, newCardsLimit));

  return [...learningDue, ...reviewDue, ...newCards];
}

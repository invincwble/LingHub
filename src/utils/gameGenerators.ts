import type { Card } from '../types/anki';

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface MatchItem {
  id: string;
  pairId: string;
  front: string;
  back: string;
  text: string;
}

export interface MatchRound {
  left: MatchItem[];
  right: MatchItem[];
}

export function buildMatchRound(cards: Card[], maxPairs = 6): MatchRound {
  const chosen = shuffleArray(cards).slice(0, Math.min(maxPairs, cards.length));
  const left = shuffleArray(
    chosen.map((c) => ({ id: `L-${c.id}`, pairId: c.id, front: c.front, back: c.back, text: c.front })),
  );
  const right = shuffleArray(
    chosen.map((c) => ({ id: `R-${c.id}`, pairId: c.id, front: c.front, back: c.back, text: c.back })),
  );
  return { left, right };
}

export interface TrueFalseQuestion {
  cardId: string;
  front: string;
  shownBack: string;
  realBack: string;
  isTrue: boolean;
}

export function buildTrueFalseRound(cards: Card[], maxQuestions = 10): TrueFalseQuestion[] {
  if (cards.length < 2) return [];
  const chosen = shuffleArray(cards).slice(0, Math.min(maxQuestions, cards.length));

  return chosen.map((card) => {
    const shouldBeTrue = Math.random() >= 0.5;
    if (shouldBeTrue) {
      return {
        cardId: card.id,
        front: card.front,
        shownBack: card.back,
        realBack: card.back,
        isTrue: true,
      };
    }

    const others = cards.filter(
      (c) => c.id !== card.id && c.back.trim().toLowerCase() !== card.back.trim().toLowerCase(),
    );
    if (others.length === 0) {
      return {
        cardId: card.id,
        front: card.front,
        shownBack: card.back,
        realBack: card.back,
        isTrue: true,
      };
    }

    const decoy = others[Math.floor(Math.random() * others.length)];
    return {
      cardId: card.id,
      front: card.front,
      shownBack: decoy.back,
      realBack: card.back,
      isTrue: false,
    };
  });
}

export interface MemoryTile {
  uid: string;
  pairId: string;
  front: string;
  back: string;
  text: string;
  side: 'front' | 'back';
}

export function buildOpenMemoryBoard(cards: Card[], maxPairs = 6): MemoryTile[] {
  const chosen = shuffleArray(cards).slice(0, Math.min(maxPairs, cards.length));
  const tiles: MemoryTile[] = [];

  for (const card of chosen) {
    tiles.push({
      uid: `${card.id}-front`,
      pairId: card.id,
      front: card.front,
      back: card.back,
      text: card.front,
      side: 'front',
    });
    tiles.push({
      uid: `${card.id}-back`,
      pairId: card.id,
      front: card.front,
      back: card.back,
      text: card.back,
      side: 'back',
    });
  }

  return shuffleArray(tiles);
}

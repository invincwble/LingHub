import { describe, expect, it } from 'vitest';
import { createNewCard, formatIntervalPreview, getDeckDueCounts, getStudyQueue, scheduleCard } from './srs';

describe('Anki SM-2 SRS engine', () => {
  const baseNow = 1_700_000_000_000;

  it('uses 0 min, 1 dia, 3 dias, 7 dias for new cards', () => {
    const card = createNewCard(
      {
        id: 'c1',
        deckId: 'd1',
        front: 'Hello',
        back: 'Olá',
        tags: [],
      },
      baseNow,
    );

    expect(formatIntervalPreview(card, 1, baseNow)).toBe('0 min');
    expect(formatIntervalPreview(card, 2, baseNow)).toBe('1 dia');
    expect(formatIntervalPreview(card, 3, baseNow)).toBe('3 dias');
    expect(formatIntervalPreview(card, 4, baseNow)).toBe('7 dias');

    const hard = scheduleCard(card, 2, baseNow);
    expect(hard.state).toBe('review');
    expect(hard.interval).toBe(1);

    const medium = scheduleCard(card, 3, baseNow);
    expect(medium.state).toBe('review');
    expect(medium.interval).toBe(3);

    const easy = scheduleCard(card, 4, baseNow);
    expect(easy.state).toBe('review');
    expect(easy.interval).toBe(7);

    // Easy ladder: 7 -> 15 -> 30 -> 60 -> 90 -> 90 (capped)
    const easy15 = scheduleCard(easy, 4, baseNow);
    expect(easy15.interval).toBe(15);
    expect(formatIntervalPreview(easy, 4, baseNow)).toBe('15 dias');

    const easy30 = scheduleCard(easy15, 4, baseNow);
    expect(easy30.interval).toBe(30);
    expect(formatIntervalPreview(easy15, 4, baseNow)).toBe('30 dias');

    const easy60 = scheduleCard(easy30, 4, baseNow);
    expect(easy60.interval).toBe(60);
    expect(formatIntervalPreview(easy30, 4, baseNow)).toBe('60 dias');

    const easy90 = scheduleCard(easy60, 4, baseNow);
    expect(easy90.interval).toBe(90);
    expect(formatIntervalPreview(easy60, 4, baseNow)).toBe('90 dias');

    const easyCap = scheduleCard(easy90, 4, baseNow);
    expect(easyCap.interval).toBe(90);
    expect(formatIntervalPreview(easy90, 4, baseNow)).toBe('90 dias');
  });

  it('handles lapse in review state with 0 min and reduces ease factor', () => {
    const card = {
      ...createNewCard(
        {
          id: 'c3',
          deckId: 'd1',
          front: 'To achieve',
          back: 'Alcançar',
          tags: [],
        },
        baseNow,
      ),
      state: 'review' as const,
      interval: 10,
      easeFactor: 2.5,
      reps: 3,
    };

    const lapsed = scheduleCard(card, 1, baseNow);
    expect(lapsed.state).toBe('relearning');
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.easeFactor).toBe(2.3);
    expect(lapsed.interval).toBe(0);
    expect(formatIntervalPreview(card, 1, baseNow)).toBe('0 min');
  });

  it('orders queue with learning/review due before new cards', () => {
    const newCard = createNewCard({ id: 'n1', deckId: 'd1', front: 'New', back: 'Novo', tags: [] }, baseNow);
    const reviewCard = {
      ...createNewCard({ id: 'r1', deckId: 'd1', front: 'Review', back: 'Revisão', tags: [] }, baseNow),
      state: 'review' as const,
      due: baseNow - 1000,
      interval: 2,
    };
    const learningCard = {
      ...createNewCard({ id: 'l1', deckId: 'd1', front: 'Learn', back: 'Aprendendo', tags: [] }, baseNow),
      state: 'learning' as const,
      due: baseNow - 500,
    };

    const counts = getDeckDueCounts([newCard, reviewCard, learningCard], 'd1', baseNow);
    expect(counts).toEqual({
      newCount: 1,
      learningCount: 1,
      reviewCount: 1,
      totalDue: 3,
      totalCards: 3,
    });

    const queue = getStudyQueue([newCard, reviewCard, learningCard], 'd1', 20, baseNow);
    expect(queue.map((c) => c.id)).toEqual(['l1', 'r1', 'n1']);
  });
});

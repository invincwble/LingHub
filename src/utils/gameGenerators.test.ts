import { describe, expect, it } from 'vitest';
import { createNewCard } from '../engine/srs';
import { buildMatchRound, buildOpenMemoryBoard, buildTrueFalseRound } from './gameGenerators';

const sampleCards = [
  createNewCard({ id: '1', deckId: 'd1', front: 'Book', back: 'Livro', tags: [] }),
  createNewCard({ id: '2', deckId: 'd1', front: 'Water', back: 'Água', tags: [] }),
  createNewCard({ id: '3', deckId: 'd1', front: 'House', back: 'Casa', tags: [] }),
  createNewCard({ id: '4', deckId: 'd1', front: 'Time', back: 'Tempo', tags: [] }),
];

describe('gameGenerators', () => {
  it('builds matching round with equal left and right pairIds', () => {
    const round = buildMatchRound(sampleCards, 3);
    expect(round.left).toHaveLength(3);
    expect(round.right).toHaveLength(3);
    const leftIds = round.left.map((x) => x.pairId).sort();
    const rightIds = round.right.map((x) => x.pairId).sort();
    expect(leftIds).toEqual(rightIds);
  });

  it('builds true/false questions with consistent isTrue flag', () => {
    const questions = buildTrueFalseRound(sampleCards, 4);
    expect(questions).toHaveLength(4);
    for (const q of questions) {
      expect(q.isTrue).toBe(q.shownBack === q.realBack);
    }
  });

  it('builds open memory board with 2 tiles per card (front and back)', () => {
    const board = buildOpenMemoryBoard(sampleCards, 3);
    expect(board).toHaveLength(6);
    const fronts = board.filter((t) => t.side === 'front');
    const backs = board.filter((t) => t.side === 'back');
    expect(fronts).toHaveLength(3);
    expect(backs).toHaveLength(3);
  });
});

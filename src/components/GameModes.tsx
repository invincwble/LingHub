import { useEffect, useState } from 'react';
import { Check, CheckCircle2, RotateCcw, Volume2, X } from 'lucide-react';
import type { Card } from '../types/anki';
import { buildMatchRound, buildOpenMemoryBoard, buildTrueFalseRound } from '../utils/gameGenerators';
import { isSpeechSupported, speakText } from '../utils/speech';

interface GameModeProps {
  cards: Card[];
  language: string;
}

function NotEnoughCards({ min }: { min: number }) {
  return (
    <div className="flashcard">
      <p className="deck-desc" style={{ maxWidth: 420 }}>
        Este modo precisa de pelo menos <strong>{min} cards</strong> no baralho. Adicione mais cards para jogar!
      </p>
    </div>
  );
}

export function MatchMode({ cards }: GameModeProps) {
  const [round, setRound] = useState(() => buildMatchRound(cards, 10));
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matchedLeftIds, setMatchedLeftIds] = useState<string[]>([]);
  const [matchedRightIds, setMatchedRightIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<{ left: string; right: string } | null>(null);
  const [errors, setErrors] = useState(0);

  if (cards.length < 2) {
    return <NotEnoughCards min={2} />;
  }

  const restart = () => {
    setRound(buildMatchRound(cards, 10));
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedLeftIds([]);
    setMatchedRightIds([]);
    setWrongPair(null);
    setErrors(0);
  };

  const evaluatePair = (leftId: string, rightId: string) => {
    const leftItem = round.left.find((i) => i.id === leftId);
    const rightItem = round.right.find((i) => i.id === rightId);
    if (!leftItem || !rightItem) return;

    const isEquivalent =
      leftItem.pairId === rightItem.pairId ||
      leftItem.back.trim().toLowerCase() === rightItem.back.trim().toLowerCase() ||
      leftItem.front.trim().toLowerCase() === rightItem.front.trim().toLowerCase();

    if (isEquivalent) {
      setMatchedLeftIds((prev) => [...prev, leftId]);
      setMatchedRightIds((prev) => [...prev, rightId]);
      setSelectedLeft(null);
      setSelectedRight(null);
    } else {
      setErrors((e) => e + 1);
      setWrongPair({ left: leftId, right: rightId });
      setTimeout(() => {
        setWrongPair(null);
        setSelectedLeft(null);
        setSelectedRight(null);
      }, 500);
    }
  };

  const handleLeftClick = (itemId: string) => {
    if (matchedLeftIds.includes(itemId) || wrongPair) return;
    if (selectedRight) {
      evaluatePair(itemId, selectedRight);
    } else {
      setSelectedLeft(itemId === selectedLeft ? null : itemId);
    }
  };

  const handleRightClick = (itemId: string) => {
    if (matchedRightIds.includes(itemId) || wrongPair) return;
    if (selectedLeft) {
      evaluatePair(selectedLeft, itemId);
    } else {
      setSelectedRight(itemId === selectedRight ? null : itemId);
    }
  };

  const isComplete = matchedLeftIds.length === round.left.length && round.left.length > 0;

  if (isComplete) {
    return (
      <div className="flashcard">
        <CheckCircle2 size={52} color="var(--success)" />
        <h2 style={{ margin: 0 }}>Tudo combinado!</h2>
        <p className="deck-desc">
          Você acertou {round.left.length} pares com {errors} {errors === 1 ? 'erro' : 'erros'}.
        </p>
        <button className="btn btn-primary" onClick={restart}>
          <RotateCcw size={16} /> Jogar Novamente
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
        <span>Combine o card em inglês com a tradução em português</span>
        <span>
          Pares: {matchedLeftIds.length}/{round.left.length} · Erros: {errors}
        </span>
      </div>

      <div className="match-grid">
        <div className="match-col">
          {round.left.map((item) => {
            const matched = matchedLeftIds.includes(item.id);
            const selected = selectedLeft === item.id;
            const wrong = wrongPair?.left === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={matched}
                onClick={() => handleLeftClick(item.id)}
                className={`match-item ${matched ? 'matched' : ''} ${selected ? 'selected' : ''} ${wrong ? 'wrong' : ''}`}
              >
                {item.text}
              </button>
            );
          })}
        </div>

        <div className="match-col">
          {round.right.map((item) => {
            const matched = matchedRightIds.includes(item.id);
            const selected = selectedRight === item.id;
            const wrong = wrongPair?.right === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={matched}
                onClick={() => handleRightClick(item.id)}
                className={`match-item ${matched ? 'matched' : ''} ${selected ? 'selected' : ''} ${wrong ? 'wrong' : ''}`}
              >
                {item.text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function TrueFalseMode({ cards, language }: GameModeProps) {
  const [questions, setQuestions] = useState(() => buildTrueFalseRound(cards, 10));
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [answerState, setAnswerState] = useState<'idle' | 'correct' | 'wrong'>('idle');

  const current = questions[index];

  const restart = () => {
    setQuestions(buildTrueFalseRound(cards, 10));
    setIndex(0);
    setScore(0);
    setAnswerState('idle');
  };

  const handleAnswer = (userSaysTrue: boolean) => {
    if (!current || answerState !== 'idle') return;
    const isCorrect = userSaysTrue === current.isTrue;
    if (isCorrect) setScore((s) => s + 1);
    setAnswerState(isCorrect ? 'correct' : 'wrong');

    setTimeout(() => {
      setAnswerState('idle');
      setIndex((i) => i + 1);
    }, 1000);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!current || answerState !== 'idle') return;
      if (e.key === '1' || e.key.toLowerCase() === 'v') handleAnswer(true);
      if (e.key === '2' || e.key.toLowerCase() === 'f') handleAnswer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (cards.length < 2) {
    return <NotEnoughCards min={2} />;
  }

  if (!current) {
    return (
      <div className="flashcard">
        <CheckCircle2 size={52} color="var(--success)" />
        <h2 style={{ margin: 0 }}>Rodada finalizada!</h2>
        <p className="deck-desc">
          Você acertou <strong>{score}</strong> de <strong>{questions.length}</strong> perguntas.
        </p>
        <button className="btn btn-primary" onClick={restart}>
          <RotateCcw size={16} /> Jogar Novamente
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
        <span>
          Pergunta {index + 1} de {questions.length}
        </span>
        <span>Acertos: {score}</span>
      </div>

      <div className="flashcard">
        <div className="stat-label">Essa tradução está correta?</div>
        <div className="flashcard-front">{current.front}</div>

        {isSpeechSupported() && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => speakText(current.front, language)}
          >
            <Volume2 size={15} /> Ouvir
          </button>
        )}

        <div className="flashcard-divider" />
        <div className="flashcard-back" style={{ color: 'var(--text)' }}>
          {current.shownBack}
        </div>

        {answerState !== 'idle' && (
          <div
            style={{
              fontWeight: 700,
              color: answerState === 'correct' ? 'var(--accent-review)' : 'var(--danger)',
              marginTop: '0.35rem',
            }}
          >
            {answerState === 'correct'
              ? 'Correto!'
              : current.isTrue
                ? 'Errou — essa tradução era verdadeira!'
                : `Falso! A tradução correta é: ${current.realBack}`}
          </div>
        )}
      </div>

      <div className="tf-actions">
        <button
          type="button"
          className="btn tf-btn tf-true"
          disabled={answerState !== 'idle'}
          onClick={() => handleAnswer(true)}
        >
          <Check size={18} /> 1 · Verdadeiro
        </button>
        <button
          type="button"
          className="btn tf-btn tf-false"
          disabled={answerState !== 'idle'}
          onClick={() => handleAnswer(false)}
        >
          <X size={18} /> 2 · Falso
        </button>
      </div>
    </div>
  );
}

export function OpenMemoryMode({ cards }: GameModeProps) {
  const [tiles, setTiles] = useState(() => buildOpenMemoryBoard(cards, 14));
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [matchedUids, setMatchedUids] = useState<string[]>([]);
  const [wrongUids, setWrongUids] = useState<[string, string] | null>(null);
  const [moves, setMoves] = useState(0);
  const [errors, setErrors] = useState(0);

  if (cards.length < 2) {
    return <NotEnoughCards min={2} />;
  }

  const restart = () => {
    setTiles(buildOpenMemoryBoard(cards, 14));
    setSelectedUid(null);
    setMatchedUids([]);
    setWrongUids(null);
    setMoves(0);
    setErrors(0);
  };

  const handleTileClick = (tileUid: string) => {
    if (wrongUids) return;
    const clicked = tiles.find((t) => t.uid === tileUid);
    if (!clicked || matchedUids.includes(clicked.uid)) return;

    if (!selectedUid) {
      setSelectedUid(tileUid);
      return;
    }

    if (selectedUid === tileUid) {
      setSelectedUid(null);
      return;
    }

    const first = tiles.find((t) => t.uid === selectedUid);
    if (!first) return;

    // If user clicks two cards of the same language side, switch selection smoothly
    if (first.side === clicked.side) {
      setSelectedUid(tileUid);
      return;
    }

    setMoves((m) => m + 1);
    const isEquivalent =
      first.pairId === clicked.pairId ||
      first.back.trim().toLowerCase() === clicked.back.trim().toLowerCase() ||
      first.front.trim().toLowerCase() === clicked.front.trim().toLowerCase();

    if (isEquivalent) {
      setMatchedUids((prev) => [...prev, first.uid, clicked.uid]);
      setSelectedUid(null);
    } else {
      setErrors((e) => e + 1);
      setWrongUids([first.uid, clicked.uid]);
      setTimeout(() => {
        setWrongUids(null);
        setSelectedUid(null);
      }, 550);
    }
  };

  const totalPairs = tiles.length / 2;
  const matchedPairsCount = matchedUids.length / 2;
  const isComplete = matchedPairsCount === totalPairs && totalPairs > 0;

  if (isComplete) {
    return (
      <div className="flashcard">
        <CheckCircle2 size={52} color="var(--success)" />
        <h2 style={{ margin: 0 }}>Tabuleiro limpo!</h2>
        <p className="deck-desc">
          Você encontrou os {totalPairs} pares em {moves} jogadas ({errors} {errors === 1 ? 'erro' : 'erros'}).
        </p>
        <button className="btn btn-primary" onClick={restart}>
          <RotateCcw size={16} /> Novo Tabuleiro
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
        <span>Selecione o cartão em inglês e o cartão correspondente em português</span>
        <span>
          Pares: {matchedPairsCount}/{totalPairs} · Erros: {errors}
        </span>
      </div>

      <div className="memory-grid">
        {tiles.map((tile) => {
          const matched = matchedUids.includes(tile.uid);
          const selected = selectedUid === tile.uid;
          const wrong = wrongUids?.includes(tile.uid) ?? false;

          return (
            <button
              key={tile.uid}
              type="button"
              disabled={matched}
              onClick={() => handleTileClick(tile.uid)}
              className={`memory-tile ${matched ? 'matched' : ''} ${selected ? 'selected' : ''} ${wrong ? 'wrong' : ''}`}
            >
              <span className={`memory-lang-tag ${tile.side === 'front' ? 'tag-en' : 'tag-pt'}`}>
                {tile.side === 'front' ? 'EN' : 'PT'}
              </span>
              <span className="memory-tile-text">{tile.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

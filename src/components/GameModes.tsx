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

export function MatchMode({ cards, language }: GameModeProps) {
  const [round, setRound] = useState(() => buildMatchRound(cards, 6));
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<{ left: string; right: string } | null>(null);
  const [errors, setErrors] = useState(0);

  if (cards.length < 2) {
    return <NotEnoughCards min={2} />;
  }

  const restart = () => {
    setRound(buildMatchRound(cards, 6));
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedIds([]);
    setWrongPair(null);
    setErrors(0);
  };

  const evaluatePair = (leftId: string, rightId: string) => {
    if (leftId === rightId) {
      setMatchedIds((prev) => [...prev, leftId]);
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

  const handleLeftClick = (pairId: string, text: string) => {
    if (matchedIds.includes(pairId) || wrongPair) return;
    if (isSpeechSupported()) speakText(text, language);
    if (selectedRight) {
      evaluatePair(pairId, selectedRight);
    } else {
      setSelectedLeft(pairId === selectedLeft ? null : pairId);
    }
  };

  const handleRightClick = (pairId: string) => {
    if (matchedIds.includes(pairId) || wrongPair) return;
    if (selectedLeft) {
      evaluatePair(selectedLeft, pairId);
    } else {
      setSelectedRight(pairId === selectedRight ? null : pairId);
    }
  };

  const isComplete = matchedIds.length === round.left.length && round.left.length > 0;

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
          Pares: {matchedIds.length}/{round.left.length} · Erros: {errors}
        </span>
      </div>

      <div className="match-grid">
        <div className="match-col">
          {round.left.map((item) => {
            const matched = matchedIds.includes(item.pairId);
            const selected = selectedLeft === item.pairId;
            const wrong = wrongPair?.left === item.pairId;
            return (
              <button
                key={item.pairId}
                type="button"
                disabled={matched}
                onClick={() => handleLeftClick(item.pairId, item.text)}
                className={`match-item ${matched ? 'matched' : ''} ${selected ? 'selected' : ''} ${wrong ? 'wrong' : ''}`}
              >
                {item.text}
              </button>
            );
          })}
        </div>

        <div className="match-col">
          {round.right.map((item) => {
            const matched = matchedIds.includes(item.pairId);
            const selected = selectedRight === item.pairId;
            const wrong = wrongPair?.right === item.pairId;
            return (
              <button
                key={item.pairId}
                type="button"
                disabled={matched}
                onClick={() => handleRightClick(item.pairId)}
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

export function OpenMemoryMode({ cards, language }: GameModeProps) {
  const [tiles, setTiles] = useState(() => buildOpenMemoryBoard(cards, 6));
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [wrongUids, setWrongUids] = useState<[string, string] | null>(null);
  const [moves, setMoves] = useState(0);
  const [errors, setErrors] = useState(0);

  if (cards.length < 2) {
    return <NotEnoughCards min={2} />;
  }

  const restart = () => {
    setTiles(buildOpenMemoryBoard(cards, 6));
    setSelectedUid(null);
    setMatchedPairIds([]);
    setWrongUids(null);
    setMoves(0);
    setErrors(0);
  };

  const handleTileClick = (tileUid: string) => {
    if (wrongUids) return;
    const clicked = tiles.find((t) => t.uid === tileUid);
    if (!clicked || matchedPairIds.includes(clicked.pairId)) return;

    if (clicked.side === 'front' && isSpeechSupported()) {
      speakText(clicked.text, language);
    }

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
    if (first.pairId === clicked.pairId) {
      setMatchedPairIds((prev) => [...prev, clicked.pairId]);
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
  const isComplete = matchedPairIds.length === totalPairs && totalPairs > 0;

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
          Pares: {matchedPairIds.length}/{totalPairs} · Erros: {errors}
        </span>
      </div>

      <div className="memory-grid">
        {tiles.map((tile) => {
          const matched = matchedPairIds.includes(tile.pairId);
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

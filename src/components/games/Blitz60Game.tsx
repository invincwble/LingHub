import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flame, RotateCcw, Timer, Trophy, Zap } from 'lucide-react';
import type { Card } from '../../types/anki';
import { shuffleArray } from '../../utils/gameGenerators';
import type { GameDirection } from '../GamesHubView';

interface Blitz60GameProps {
  cards: Card[];
  direction: GameDirection;
  bestScore: number;
  bestStreak: number;
  onUpdateRecords: (score: number, streak: number) => void;
  onBack: () => void;
}

interface BlitzQuestion {
  card: Card;
  prompt: string;
  answer: string;
  directionLabel: string;
  options: string[];
}

function buildBlitzQuestion(cards: Card[], direction: GameDirection, excludeId?: string): BlitzQuestion {
  const pool = cards.length > 1 ? cards.filter((c) => c.id !== excludeId) : cards;
  const card = pool[Math.floor(Math.random() * pool.length)];
  const reverse = direction === 'pt-en';

  const prompt = reverse ? card.back : card.front;
  const answer = reverse ? card.front : card.back;
  const directionLabel = reverse ? 'PT → ENG' : 'ENG → PT';

  const distractors = shuffleArray(
    cards.filter((c) => {
      const candidate = reverse ? c.front : c.back;
      return c.id !== card.id && candidate.trim().toLowerCase() !== answer.trim().toLowerCase();
    }),
  )
    .slice(0, 3)
    .map((c) => (reverse ? c.front : c.back));

  return {
    card,
    prompt,
    answer,
    directionLabel,
    options: shuffleArray([answer, ...distractors]),
  };
}

const BLITZ_DURATION = 60;

export function Blitz60Game({ cards, direction, bestScore, bestStreak, onUpdateRecords, onBack }: Blitz60GameProps) {
  const [started, setStarted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(BLITZ_DURATION);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [flash, setFlash] = useState<'none' | 'correct' | 'wrong'>('none');
  const [question, setQuestion] = useState<BlitzQuestion>(() => buildBlitzQuestion(cards, direction));

  const savedEndRef = useRef(false);
  const isFinished = started && timeLeft <= 0;

  useEffect(() => {
    if (!started || isFinished) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 0.1) return 0;
        return Number((t - 0.1).toFixed(1));
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [started, isFinished]);

  useEffect(() => {
    if (isFinished && !savedEndRef.current) {
      savedEndRef.current = true;
      onUpdateRecords(score, maxStreak);
    }
  }, [isFinished, score, maxStreak, onUpdateRecords]);

  const handleAnswer = (opt: string) => {
    if (!started || isFinished) return;
    const normOpt = opt.trim().toLowerCase();
    const normPrompt = question.prompt.trim().toLowerCase();
    const isReverse = direction === 'pt-en';
    const isCorrect =
      normOpt === question.answer.trim().toLowerCase() ||
      cards.some((c) =>
        isReverse
          ? c.back.trim().toLowerCase() === normPrompt && c.front.trim().toLowerCase() === normOpt
          : c.front.trim().toLowerCase() === normPrompt && c.back.trim().toLowerCase() === normOpt,
      );

    if (isCorrect) {
      const nextStreak = streak + 1;
      const pts = 10 + Math.min(nextStreak, 10) * 3;
      setScore((s) => s + pts);
      setStreak(nextStreak);
      setMaxStreak((m) => Math.max(m, nextStreak));
      setCorrectCount((c) => c + 1);
      setFlash('correct');
    } else {
      setStreak(0);
      setWrongCount((w) => w + 1);
      setFlash('wrong');
    }

    window.setTimeout(() => setFlash('none'), 160);
    setQuestion(buildBlitzQuestion(cards, direction, question.card.id));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!started || isFinished) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx >= 0 && question.options[idx]) {
        e.preventDefault();
        handleAnswer(question.options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const startNewRun = () => {
    savedEndRef.current = false;
    setStarted(true);
    setTimeLeft(BLITZ_DURATION);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setWrongCount(0);
    setFlash('none');
    setQuestion(buildBlitzQuestion(cards, direction));
  };

  if (!started) {
    return (
      <div className="game-arena-shell">
        <div className="study-header">
          <button className="btn btn-sm" onClick={onBack}>
            <ArrowLeft size={16} /> Jogos
          </button>
          <span className="pill">Recorde: {bestScore} pts</span>
        </div>

        <div className="flashcard" style={{ padding: '2.5rem 1.5rem' }}>
          <Zap size={52} color="var(--warning)" />
          <h2 style={{ margin: 0 }}>Desafio 60 Segundos</h2>
          <p className="deck-desc" style={{ maxWidth: 420 }}>
            Responda o máximo de cards que conseguir em 60 segundos usando cliques ou as teclas{' '}
            <code>1</code> <code>2</code> <code>3</code> <code>4</code>. Sequências multiplicam sua pontuação!
          </p>
          <div className="due-pills">
            <span className="pill">Recorde Pessoal: {bestScore} pts</span>
            <span className="pill">Melhor Sequência: {bestStreak}x</span>
          </div>
          <button className="btn btn-primary" style={{ padding: '0.8rem 1.5rem' }} onClick={startNewRun}>
            <Zap size={16} /> Começar 60s
          </button>
        </div>
      </div>
    );
  }

  if (isFinished) {
    const total = correctCount + wrongCount;
    const acc = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const isNewRecord = score > bestScore && score > 0;

    return (
      <div className="game-arena-shell">
        <div className="study-header">
          <button className="btn btn-sm" onClick={onBack}>
            <ArrowLeft size={16} /> Jogos
          </button>
          <span className="pill">Recorde: {Math.max(bestScore, score)} pts</span>
        </div>

        <div className="flashcard" style={{ padding: '2.5rem 1.5rem' }}>
          <Trophy size={52} color="var(--accent-review)" />
          <h2 style={{ margin: 0 }}>{isNewRecord ? 'Novo Recorde Pessoal!' : 'Tempo esgotado!'}</h2>
          <div className="game-summary-grid">
            <div className="game-summary-stat">
              <span>Pontuação</span>
              <strong>{score}</strong>
            </div>
            <div className="game-summary-stat">
              <span>Acertos</span>
              <strong>
                {correctCount} ({acc}%)
              </strong>
            </div>
            <div className="game-summary-stat">
              <span>Sequência</span>
              <strong>{maxStreak}x</strong>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={startNewRun}>
              <RotateCcw size={16} /> Tentar Novamente
            </button>
            <button className="btn" onClick={onBack}>
              Voltar aos Jogos
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pct = (timeLeft / BLITZ_DURATION) * 100;

  return (
    <div className="game-arena-shell">
      <div className="study-header">
        <button className="btn btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Sair
        </button>

        <div className={`blitz-clock ${timeLeft <= 10 ? 'urgent' : ''}`}>
          <Timer size={16} /> {timeLeft.toFixed(1)}s
        </div>

        <div style={{ display: 'flex', gap: '0.45rem' }}>
          <span className="pill">{score} pts</span>
          <span className="pill pill-learn">
            <Flame size={12} style={{ marginRight: 3, verticalAlign: '-1px' }} />
            {streak}x
          </span>
        </div>
      </div>

      <div className="rpg-timer-track">
        <div className={`rpg-timer-fill ${timeLeft <= 10 ? 'urgent' : ''}`} style={{ width: `${pct}%` }} />
      </div>

      <div
        className={`flashcard ${flash === 'correct' ? 'blitz-flash-ok' : flash === 'wrong' ? 'stage-shake-wrong' : ''}`}
        style={{ minHeight: 200 }}
      >
        <span className="pill">{question.directionLabel}</span>
        <div className="flashcard-front">{question.prompt}</div>
      </div>

      <div className="music-choice-grid">
        {question.options.map((opt, idx) => (
          <button
            key={`${question.card.id}-${opt}-${idx}`}
            type="button"
            className="btn music-choice-btn"
            onClick={() => handleAnswer(opt)}
          >
            <span className="choice-key">{idx + 1}</span>
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CloudRain,
  Flame,
  Heart,
  Keyboard,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { Card } from '../../types/anki';
import { shuffleArray } from '../../utils/gameGenerators';
import { normalizeLyricWord } from '../../utils/lyrics';
import type { GameDirection } from '../GamesHubView';

interface WordRainGameProps {
  cards: Card[];
  direction: GameDirection;
  bestScore: number;
  onUpdateRecord: (score: number) => void;
  onBack: () => void;
}

interface FallingWord {
  uid: string;
  card: Card;
  xPct: number; // 10..86
  yPct: number; // 0..100
  speed: number; // % per second
}

function buildChoiceOptions(cards: Card[], target: Card | null, direction: GameDirection): string[] {
  if (!target) return [];
  const answer = direction === 'en-pt' ? target.back : target.front;
  const distractors = shuffleArray(
    cards.filter((c) => {
      const candidate = direction === 'en-pt' ? c.back : c.front;
      return c.id !== target.id && candidate.trim().toLowerCase() !== answer.trim().toLowerCase();
    }),
  )
    .slice(0, 3)
    .map((c) => (direction === 'en-pt' ? c.back : c.front));
  return shuffleArray([answer, ...distractors]);
}

export function WordRainGame({ cards, direction, bestScore, onUpdateRecord, onBack }: WordRainGameProps) {
  const [inputMode, setInputMode] = useState<'choice' | 'type'>('choice');
  const [paused, setPaused] = useState(false);
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [cleared, setCleared] = useState(0);
  const [typed, setTyped] = useState('');
  const [damageFlash, setDamageFlash] = useState(false);
  const [falling, setFalling] = useState<FallingWord[]>([]);

  const lastTickRef = useRef<number | null>(null);
  const spawnAccRef = useRef<number>(2.4);
  const scoreRef = useRef(0);
  const isGameOver = lives <= 0;

  useEffect(() => {
    scoreRef.current = score;
    if (score > bestScore) {
      onUpdateRecord(score);
    }
  }, [score, bestScore, onUpdateRecord]);

  // Lowest falling word is the primary target for choice mode
  const targetWord = useMemo(() => {
    if (falling.length === 0) return null;
    return falling.reduce((lowest, item) => (item.yPct > lowest.yPct ? item : lowest), falling[0]);
  }, [falling]);

  const choiceOptions = useMemo(
    () => buildChoiceOptions(cards, targetWord?.card ?? null, direction),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cards, targetWord?.uid, direction],
  );

  // Main requestAnimationFrame loop
  useEffect(() => {
    if (isGameOver || paused) {
      lastTickRef.current = null;
      return;
    }

    let rafId = 0;
    const step = (ts: number) => {
      if (lastTickRef.current === null) {
        lastTickRef.current = ts;
      }
      const dt = Math.min(0.1, (ts - lastTickRef.current) / 1000);
      lastTickRef.current = ts;

      const difficultyBoost = Math.min(12, Math.floor(scoreRef.current / 250) * 1.4);
      const spawnEvery = Math.max(1.35, 2.7 - difficultyBoost * 0.08);
      spawnAccRef.current += dt;

      let shouldSpawn = false;
      if (spawnAccRef.current >= spawnEvery) {
        spawnAccRef.current = 0;
        shouldSpawn = true;
      }

      setFalling((prev) => {
        let missedCount = 0;
        const next: FallingWord[] = [];

        for (const item of prev) {
          const nextY = item.yPct + item.speed * dt;
          if (nextY >= 92) {
            missedCount += 1;
          } else {
            next.push({ ...item, yPct: nextY });
          }
        }

        if (missedCount > 0) {
          setLives((l) => Math.max(0, l - missedCount));
          setCombo(0);
          setDamageFlash(true);
          window.setTimeout(() => setDamageFlash(false), 350);
        }

        if ((shouldSpawn || next.length === 0) && next.length < 5) {
          const activeIds = new Set(next.map((w) => w.card.id));
          const pool = cards.filter((c) => !activeIds.has(c.id));
          const pickFrom = pool.length > 0 ? pool : cards;
          const card = pickFrom[Math.floor(Math.random() * pickFrom.length)];
          next.push({
            uid: `${card.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            card,
            xPct: 14 + Math.random() * 68,
            yPct: 2,
            speed: 7.5 + difficultyBoost + Math.random() * 2.8,
          });
        }

        return next;
      });

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [cards, isGameOver, paused]);

  const destroyWord = (uid: string) => {
    setFalling((prev) => prev.filter((w) => w.uid !== uid));
    const nextCombo = combo + 1;
    const multiplier = Math.min(5, 1 + Math.floor(nextCombo / 3));
    setCombo(nextCombo);
    setMaxCombo((m) => Math.max(m, nextCombo));
    setCleared((c) => c + 1);
    setScore((s) => s + 25 * multiplier);
  };

  const handleChoice = (option: string) => {
    if (!targetWord || isGameOver || paused) return;
    const normOpt = option.trim().toLowerCase();
    const normPrompt = (direction === 'en-pt' ? targetWord.card.front : targetWord.card.back).trim().toLowerCase();
    const isMatch = cards.some((c) =>
      direction === 'en-pt'
        ? c.front.trim().toLowerCase() === normPrompt && c.back.trim().toLowerCase() === normOpt
        : c.back.trim().toLowerCase() === normPrompt && c.front.trim().toLowerCase() === normOpt,
    );
    if (isMatch) {
      destroyWord(targetWord.uid);
    } else {
      setCombo(0);
      setDamageFlash(true);
      window.setTimeout(() => setDamageFlash(false), 300);
    }
  };

  const tryTypedMatch = (value: string) => {
    const norm = normalizeLyricWord(value);
    if (!norm) return false;
    const hit = falling.find((item) => {
      const prompt = (direction === 'en-pt' ? item.card.front : item.card.back).trim().toLowerCase();
      return cards.some(
        (c) =>
          (direction === 'en-pt' ? c.front : c.back).trim().toLowerCase() === prompt &&
          normalizeLyricWord(direction === 'en-pt' ? c.back : c.front) === norm,
      );
    });
    if (hit) {
      destroyWord(hit.uid);
      setTyped('');
      return true;
    }
    return false;
  };

  // Keyboard shortcuts 1-4 in choice mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isGameOver || paused || inputMode !== 'choice') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx >= 0 && choiceOptions[idx]) {
        e.preventDefault();
        handleChoice(choiceOptions[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const restart = () => {
    setLives(3);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setCleared(0);
    setTyped('');
    setFalling([]);
    setPaused(false);
    spawnAccRef.current = 2.4;
  };

  const multiplier = Math.min(5, 1 + Math.floor(combo / 3));

  if (isGameOver) {
    return (
      <div className="game-arena-shell">
        <div className="study-header">
          <button className="btn btn-sm" onClick={onBack}>
            <ArrowLeft size={16} /> Jogos
          </button>
          <span className="pill">Recorde: {Math.max(bestScore, score)} pts</span>
        </div>

        <div className="flashcard" style={{ padding: '2.5rem 1.5rem' }}>
          <CloudRain size={52} color="var(--accent-new)" />
          <h2 style={{ margin: 0 }}>Fim da Chuva de Palavras!</h2>
          <div className="game-summary-grid">
            <div className="game-summary-stat">
              <span>Pontuação</span>
              <strong>{score}</strong>
            </div>
            <div className="game-summary-stat">
              <span>Palavras</span>
              <strong>{cleared}</strong>
            </div>
            <div className="game-summary-stat">
              <span>Combo Máx.</span>
              <strong>{maxCombo}x</strong>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={restart}>
              <RotateCcw size={16} /> Jogar Novamente
            </button>
            <button className="btn" onClick={onBack}>
              Voltar aos Jogos
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="game-arena-shell">
      <div className="study-header" style={{ flexWrap: 'wrap' }}>
        <button className="btn btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Sair
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span className="pill" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            {[0, 1, 2].map((idx) => (
              <Heart
                key={idx}
                size={13}
                fill={idx < lives ? 'var(--danger)' : 'transparent'}
                color={idx < lives ? 'var(--danger)' : 'var(--border)'}
              />
            ))}
          </span>
          <span className="pill">
            <Trophy size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
            {score} pts
          </span>
          <span className="pill pill-learn">
            <Flame size={12} style={{ marginRight: 3, verticalAlign: '-1px' }} />
            x{multiplier} ({combo})
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          <div className="mode-toggle">
            <button
              type="button"
              className={`mode-toggle-btn ${inputMode === 'choice' ? 'active' : ''}`}
              onClick={() => setInputMode('choice')}
            >
              <ListChecks size={14} /> Opções
            </button>
            <button
              type="button"
              className={`mode-toggle-btn ${inputMode === 'type' ? 'active' : ''}`}
              onClick={() => setInputMode('type')}
            >
              <Keyboard size={14} /> Digitar
            </button>
          </div>
          <button type="button" className="btn btn-sm btn-icon" onClick={() => setPaused((p) => !p)}>
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        </div>
      </div>

      <div className={`rain-stage ${damageFlash ? 'rain-damage' : ''}`}>
        {paused && (
          <div className="rain-paused-overlay">
            <button type="button" className="btn btn-primary" onClick={() => setPaused(false)}>
              <Play size={16} /> Continuar
            </button>
          </div>
        )}

        {falling.map((item) => {
          const isTarget = inputMode === 'choice' && targetWord?.uid === item.uid;
          const isDanger = item.yPct > 68;
          return (
            <div
              key={item.uid}
              className={`rain-drop ${isTarget ? 'target' : ''} ${isDanger ? 'danger' : ''}`}
              style={{
                left: `${item.xPct}%`,
                top: `${item.yPct}%`,
              }}
            >
              {direction === 'en-pt' ? item.card.front : item.card.back}
            </div>
          );
        })}

        <div className="rain-ground-line" />
      </div>

      {inputMode === 'choice' ? (
        <div className="music-choice-grid">
          {choiceOptions.map((opt, idx) => (
            <button
              key={`${targetWord?.uid ?? 'none'}-${opt}-${idx}`}
              type="button"
              className="btn music-choice-btn"
              disabled={!targetWord || paused}
              onClick={() => handleChoice(opt)}
            >
              <span className="choice-key">{idx + 1}</span>
              {opt}
            </button>
          ))}
        </div>
      ) : (
        <form
          className="typing-form"
          style={{ maxWidth: '100%' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!tryTypedMatch(typed)) {
              setCombo(0);
              setTyped('');
            }
          }}
        >
          <input
            className="input typing-input"
            autoFocus
            disabled={paused}
            placeholder="Digite a tradução de qualquer palavra caindo..."
            value={typed}
            onChange={(e) => {
              const val = e.target.value;
              setTyped(val);
              tryTypedMatch(val);
            }}
          />
        </form>
      )}
    </div>
  );
}

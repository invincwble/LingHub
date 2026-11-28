import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Heart,
  Keyboard,
  ListChecks,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Trophy,
} from 'lucide-react';
import type { Card } from '../../types/anki';
import { shuffleArray } from '../../utils/gameGenerators';
import { compareTypedAnswer } from '../../utils/typingDiff';
import type { GameDirection } from '../GamesHubView';

interface RpgBattleGameProps {
  cards: Card[];
  direction: GameDirection;
  bestFloor: number;
  onUpdateRecord: (floor: number) => void;
  onBack: () => void;
}

interface EnemySpec {
  name: string;
  title: string;
  maxHp: number;
  damage: number;
  isBoss: boolean;
}

const ENEMY_NAMES = [
  { name: 'Slime das Vogais', title: 'Guardião Básico' },
  { name: 'Goblin Sintático', title: 'Saqueador de Frases' },
  { name: 'Espectro Fonético', title: 'Sombra do Sotaque' },
  { name: 'Cavaleiro dos Verbos', title: 'Lâmina Irregular' },
  { name: 'Dragão da Fluência', title: 'Chefe do Andar' },
  { name: 'Golem do Vocabulário', title: 'Muralha Lexical' },
  { name: 'Arquiteto das Lacunas', title: 'Mestre dos Idiomas' },
  { name: 'Titã Poliglota', title: 'Chefe Lendário' },
];

function createEnemy(floor: number): EnemySpec {
  const isBoss = floor % 5 === 0;
  const preset = ENEMY_NAMES[(floor - 1) % ENEMY_NAMES.length];
  return {
    name: isBoss ? `${preset.name} (Chefe)` : preset.name,
    title: `Andar ${floor} · ${preset.title}`,
    maxHp: Math.round((75 + floor * 22) * (isBoss ? 1.35 : 1)),
    damage: Math.min(35, 14 + Math.floor(floor * 1.8) + (isBoss ? 5 : 0)),
    isBoss,
  };
}

function buildOptions(cards: Card[], target: Card, direction: GameDirection): string[] {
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

const PLAYER_MAX_HP = 100;
const TURN_SECONDS = 12;

export function RpgBattleGame({ cards, direction, bestFloor, onUpdateRecord, onBack }: RpgBattleGameProps) {
  const [floor, setFloor] = useState(1);
  const [enemy, setEnemy] = useState<EnemySpec>(() => createEnemy(1));
  const [enemyHp, setEnemyHp] = useState(() => createEnemy(1).maxHp);
  const [playerHp, setPlayerHp] = useState(PLAYER_MAX_HP);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [defeated, setDefeated] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);

  const [inputMode, setInputMode] = useState<'choice' | 'type'>('choice');
  const [typed, setTyped] = useState('');
  const [turn, setTurn] = useState<{ card: Card; options: string[] }>(() => {
    const initial = cards[Math.floor(Math.random() * cards.length)];
    return { card: initial, options: buildOptions(cards, initial, direction) };
  });
  const currentCard = turn.card;
  const options = turn.options;
  const promptText = direction === 'en-pt' ? currentCard.front : currentCard.back;
  const expectedText = direction === 'en-pt' ? currentCard.back : currentCard.front;
  const [timeLeft, setTimeLeft] = useState(TURN_SECONDS);

  const [battleFeedback, setBattleFeedback] = useState<{
    kind: 'hit' | 'crit' | 'hurt' | 'floor';
    text: string;
    detail?: string;
  } | null>(null);
  const [enemyShake, setEnemyShake] = useState(false);
  const [playerShake, setPlayerShake] = useState(false);

  const isGameOver = playerHp <= 0;
  const lockedRef = useRef(false);

  const pickNextCard = (excludeId?: string) => {
    const pool = cards.length > 1 ? cards.filter((c) => c.id !== excludeId) : cards;
    const next = pool[Math.floor(Math.random() * pool.length)];
    setTurn({ card: next, options: buildOptions(cards, next, direction) });
    setTyped('');
    setTimeLeft(TURN_SECONDS);
  };

  const triggerEnemyAttack = (reason: string) => {
    if (lockedRef.current || isGameOver) return;
    lockedRef.current = true;

    const dmg = enemy.damage;
    setPlayerHp((hp) => Math.max(0, hp - dmg));
    setCombo(0);
    setMisses((m) => m + 1);
    setPlayerShake(true);
    setBattleFeedback({
      kind: 'hurt',
      text: `-${dmg} HP · ${reason}`,
      detail: `Resposta: ${expectedText}`,
    });

    window.setTimeout(() => {
      setPlayerShake(false);
      setBattleFeedback(null);
      lockedRef.current = false;
      pickNextCard(currentCard.id);
    }, 1050);
  };

  const triggerPlayerAttack = () => {
    if (lockedRef.current || isGameOver) return;
    lockedRef.current = true;

    const nextCombo = combo + 1;
    const isCrit = nextCombo >= 3 && nextCombo % 3 === 0;
    const baseDmg = 26 + Math.min(nextCombo, 8) * 3;
    const dmg = isCrit ? Math.round(baseDmg * 1.45) : baseDmg;
    const nextEnemyHp = Math.max(0, enemyHp - dmg);

    setCombo(nextCombo);
    setMaxCombo((m) => Math.max(m, nextCombo));
    setHits((h) => h + 1);
    setEnemyHp(nextEnemyHp);
    setEnemyShake(true);

    if (nextEnemyHp <= 0) {
      const nextFloor = floor + 1;
      const nextEnemy = createEnemy(nextFloor);
      setDefeated((d) => d + 1);
      if (floor > bestFloor) {
        onUpdateRecord(floor);
      }
      setBattleFeedback({
        kind: 'floor',
        text: `Vitória! Andar ${floor} concluído (+20 HP)`,
        detail: `Próximo: ${nextEnemy.name}`,
      });

      window.setTimeout(() => {
        setEnemyShake(false);
        setFloor(nextFloor);
        setEnemy(nextEnemy);
        setEnemyHp(nextEnemy.maxHp);
        setPlayerHp((hp) => Math.min(PLAYER_MAX_HP, hp + 20));
        setBattleFeedback(null);
        lockedRef.current = false;
        pickNextCard(currentCard.id);
      }, 1150);
    } else {
      setBattleFeedback({
        kind: isCrit ? 'crit' : 'hit',
        text: isCrit ? `CRÍTICO! -${dmg} HP` : `-${dmg} HP`,
      });

      window.setTimeout(() => {
        setEnemyShake(false);
        setBattleFeedback(null);
        lockedRef.current = false;
        pickNextCard(currentCard.id);
      }, 650);
    }
  };

  // Turn countdown timer
  useEffect(() => {
    if (isGameOver) return;
    const interval = window.setInterval(() => {
      if (lockedRef.current) return;
      setTimeLeft((prev) => {
        if (prev <= 0.1) {
          triggerEnemyAttack('Tempo esgotado!');
          return TURN_SECONDS;
        }
        return Number((prev - 0.1).toFixed(1));
      });
    }, 100);
    return () => window.clearInterval(interval);
  });

  const handleChoice = (opt: string) => {
    if (lockedRef.current || isGameOver) return;
    const normOpt = opt.trim().toLowerCase();
    const normPrompt = promptText.trim().toLowerCase();
    const isMatch = cards.some((c) =>
      direction === 'en-pt'
        ? c.front.trim().toLowerCase() === normPrompt && c.back.trim().toLowerCase() === normOpt
        : c.back.trim().toLowerCase() === normPrompt && c.front.trim().toLowerCase() === normOpt,
    );
    if (isMatch) {
      triggerPlayerAttack();
    } else {
      triggerEnemyAttack('Errou o golpe!');
    }
  };

  // Keyboard shortcuts 1-4 in choice mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isGameOver || lockedRef.current || inputMode !== 'choice') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx >= 0 && options[idx]) {
        e.preventDefault();
        handleChoice(options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const restart = () => {
    lockedRef.current = false;
    const first = createEnemy(1);
    setFloor(1);
    setEnemy(first);
    setEnemyHp(first.maxHp);
    setPlayerHp(PLAYER_MAX_HP);
    setCombo(0);
    setMaxCombo(0);
    setDefeated(0);
    setHits(0);
    setMisses(0);
    setBattleFeedback(null);
    pickNextCard();
  };

  if (isGameOver) {
    const total = hits + misses;
    const acc = total > 0 ? Math.round((hits / total) * 100) : 0;
    return (
      <div className="game-arena-shell">
        <div className="study-header">
          <button className="btn btn-sm" onClick={onBack}>
            <ArrowLeft size={16} /> Jogos
          </button>
          <span className="pill">Recorde: Andar {Math.max(bestFloor, floor - 1)}</span>
        </div>

        <div className="flashcard" style={{ padding: '2.5rem 1.5rem' }}>
          <Skull size={52} color="var(--danger)" />
          <h2 style={{ margin: 0 }}>Você caiu no Andar {floor}!</h2>
          <div className="game-summary-grid">
            <div className="game-summary-stat">
              <span>Inimigos</span>
              <strong>{defeated}</strong>
            </div>
            <div className="game-summary-stat">
              <span>Precisão</span>
              <strong>{acc}%</strong>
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

  const enemyPct = Math.round((enemyHp / enemy.maxHp) * 100);
  const playerPct = Math.round((playerHp / PLAYER_MAX_HP) * 100);
  const timerPct = Math.max(0, Math.min(100, (timeLeft / TURN_SECONDS) * 100));

  return (
    <div className="game-arena-shell">
      <div className="study-header" style={{ flexWrap: 'wrap' }}>
        <button className="btn btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Sair
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span className="pill">
            <Trophy size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
            Recorde: Andar {Math.max(bestFloor, defeated)}
          </span>
          <span className="pill pill-learn">
            <Flame size={12} style={{ marginRight: 3, verticalAlign: '-1px' }} />
            {combo}x
          </span>
        </div>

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
      </div>

      <div className="rpg-combatants">
        <div className={`rpg-unit-card ${playerShake ? 'stage-shake-wrong' : ''}`}>
          <div className="rpg-unit-head">
            <div className="rpg-avatar player">
              <Shield size={20} />
            </div>
            <div>
              <strong>Você</strong>
              <div className="stat-label">Herói · {defeated} vitórias</div>
            </div>
            <div className="rpg-hp-text">
              <Heart size={13} color="var(--danger)" /> {playerHp}/{PLAYER_MAX_HP}
            </div>
          </div>
          <div className="rpg-hp-track">
            <div className="rpg-hp-fill player" style={{ width: `${playerPct}%` }} />
          </div>
        </div>

        <div className={`rpg-unit-card enemy ${enemyShake ? 'stage-shake-hit' : ''}`}>
          <div className="rpg-unit-head">
            <div className={`rpg-avatar enemy ${enemy.isBoss ? 'boss' : ''}`}>
              {enemy.isBoss ? <Sparkles size={20} /> : <Swords size={20} />}
            </div>
            <div>
              <strong>{enemy.name}</strong>
              <div className="stat-label">{enemy.title}</div>
            </div>
            <div className="rpg-hp-text">
              {enemyHp}/{enemy.maxHp} HP
            </div>
          </div>
          <div className="rpg-hp-track">
            <div className="rpg-hp-fill enemy" style={{ width: `${enemyPct}%` }} />
          </div>
        </div>
      </div>

      <div className="rpg-timer-wrap">
        <div className="rpg-timer-track">
          <div
            className={`rpg-timer-fill ${timeLeft <= 3.5 ? 'urgent' : ''}`}
            style={{ width: `${timerPct}%` }}
          />
        </div>
        <span className="rpg-timer-label">
          <Timer size={13} /> {timeLeft.toFixed(1)}s
        </span>
      </div>

      <div className="flashcard" style={{ minHeight: 210, position: 'relative' }}>
        {battleFeedback && (
          <div className={`rpg-feedback-banner ${battleFeedback.kind}`}>
            <strong>{battleFeedback.text}</strong>
            {battleFeedback.detail && <span>{battleFeedback.detail}</span>}
          </div>
        )}

        <div className="stat-label">
          {direction === 'en-pt' ? 'Traduza para português para atacar:' : 'Traduza para inglês para atacar:'}
        </div>
        <div className="flashcard-front">{promptText}</div>
        {direction === 'en-pt' && currentCard.phonetic && (
          <div className="flashcard-phonetic">{currentCard.phonetic}</div>
        )}
      </div>

      {inputMode === 'choice' ? (
        <div className="music-choice-grid">
          {options.map((opt, idx) => (
            <button
              key={`${currentCard.id}-${opt}-${idx}`}
              type="button"
              className="btn music-choice-btn"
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
            if (lockedRef.current || !typed.trim()) return;
            const normPrompt = promptText.trim().toLowerCase();
            const equivalentAnswers = cards
              .filter((c) => (direction === 'en-pt' ? c.front : c.back).trim().toLowerCase() === normPrompt)
              .map((c) => (direction === 'en-pt' ? c.back : c.front));
            const isMatch = equivalentAnswers.some((ans) => compareTypedAnswer(typed, ans).isNormalizedMatch);
            if (isMatch) {
              triggerPlayerAttack();
            } else {
              triggerEnemyAttack('Errou a tradução!');
            }
          }}
        >
          <input
            className="input typing-input"
            autoFocus
            placeholder={
              direction === 'en-pt'
                ? 'Digite a tradução em português e aperte Enter...'
                : 'Digite a tradução em inglês e aperte Enter...'
            }
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </form>
      )}
    </div>
  );
}

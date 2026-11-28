import { useState } from 'react';
import { CloudRain, Gamepad2, Play, Swords, Trophy, Zap } from 'lucide-react';
import type { Card, GameRecords } from '../types/anki';
import { Blitz60Game } from './games/Blitz60Game';
import { RpgBattleGame } from './games/RpgBattleGame';
import { WordRainGame } from './games/WordRainGame';

type ActiveGame = null | 'rpg' | 'rain' | 'blitz';
export type GameDirection = 'en-pt' | 'pt-en';

interface GamesHubViewProps {
  cards: Card[];
  records: GameRecords;
  onUpdateRecords: (updater: (prev: GameRecords) => GameRecords) => void;
}

export function GamesHubView({ cards, records, onUpdateRecords }: GamesHubViewProps) {
  const [activeGame, setActiveGame] = useState<ActiveGame>(null);
  const [direction, setDirection] = useState<GameDirection>('en-pt');

  const playableCards = cards;
  const hasEnoughCards = playableCards.length >= 2;

  if (activeGame === 'rpg' && hasEnoughCards) {
    return (
      <RpgBattleGame
        cards={playableCards}
        direction={direction}
        bestFloor={records.bestRpgFloor}
        onUpdateRecord={(floor) =>
          onUpdateRecords((prev) => ({
            ...prev,
            bestRpgFloor: Math.max(prev.bestRpgFloor, floor),
          }))
        }
        onBack={() => setActiveGame(null)}
      />
    );
  }

  if (activeGame === 'rain' && hasEnoughCards) {
    return (
      <WordRainGame
        cards={playableCards}
        direction={direction}
        bestScore={records.bestRainScore}
        onUpdateRecord={(score) =>
          onUpdateRecords((prev) => ({
            ...prev,
            bestRainScore: Math.max(prev.bestRainScore, score),
          }))
        }
        onBack={() => setActiveGame(null)}
      />
    );
  }

  if (activeGame === 'blitz' && hasEnoughCards) {
    return (
      <Blitz60Game
        cards={playableCards}
        direction={direction}
        bestScore={records.bestBlitzScore}
        bestStreak={records.bestBlitzStreak}
        onUpdateRecords={(score, streak) =>
          onUpdateRecords((prev) => ({
            ...prev,
            bestBlitzScore: Math.max(prev.bestBlitzScore, score),
            bestBlitzStreak: Math.max(prev.bestBlitzStreak, streak),
          }))
        }
        onBack={() => setActiveGame(null)}
      />
    );
  }

  return (
    <div>
      <div className="section-header">
        <div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Gamepad2 size={22} /> Arena de Jogos
          </h2>
          <div className="stat-label">
            Pratique suas palavras de inglês em desafios rápidos com recordes salvos na sua conta.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <div className="mode-toggle" role="group" aria-label="Direção do idioma nos jogos">
            <button
              type="button"
              className={`mode-toggle-btn ${direction === 'en-pt' ? 'active' : ''}`}
              onClick={() => setDirection('en-pt')}
            >
              ENG → PT
            </button>
            <button
              type="button"
              className={`mode-toggle-btn ${direction === 'pt-en' ? 'active' : ''}`}
              onClick={() => setDirection('pt-en')}
            >
              PT → ENG
            </button>
          </div>
          <span className="pill">{cards.length} palavras</span>
        </div>
      </div>

      {!hasEnoughCards && (
        <div className="deck-card" style={{ marginBottom: '1.25rem', borderColor: 'rgba(245, 158, 11, 0.45)' }}>
          <p className="deck-desc" style={{ color: 'var(--text)' }}>
            Adicione pelo menos <strong>2 palavras</strong> na aba <strong>Palavras</strong> para liberar os jogos!
          </p>
        </div>
      )}

      <div className="games-hub-grid">
        <div className="game-hub-card">
          <div className="game-hub-icon rpg">
            <Swords size={24} />
          </div>
          <div>
            <h3 className="deck-title">Batalha RPG</h3>
            <p className="deck-desc">
              Enfrente monstros andar por andar. Cada palavra certa causa dano e críticos; se errar ou o tempo acabar, o inimigo ataca você.
            </p>
          </div>
          <div className="due-pills">
            <span className="pill">
              <Trophy size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Recorde: Andar {records.bestRpgFloor}
            </span>
          </div>
          <button
            className="btn btn-primary"
            disabled={!hasEnoughCards}
            onClick={() => setActiveGame('rpg')}
          >
            <Play size={15} /> Entrar na Batalha
          </button>
        </div>

        <div className="game-hub-card">
          <div className="game-hub-icon rain">
            <CloudRain size={24} />
          </div>
          <div>
            <h3 className="deck-title">Chuva de Palavras</h3>
            <p className="deck-desc">
              Modo arcade: as palavras caem do topo da tela. Acerte a tradução antes que toquem o chão, mantendo combo até 5x com 3 vidas.
            </p>
          </div>
          <div className="due-pills">
            <span className="pill">
              <Trophy size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Recorde: {records.bestRainScore} pts
            </span>
          </div>
          <button
            className="btn btn-primary"
            disabled={!hasEnoughCards}
            onClick={() => setActiveGame('rain')}
          >
            <Play size={15} /> Jogar Arcade
          </button>
        </div>

        <div className="game-hub-card">
          <div className="game-hub-icon blitz">
            <Zap size={24} />
          </div>
          <div>
            <h3 className="deck-title">Desafio 60 Segundos</h3>
            <p className="deck-desc">
              Sprint de 60 segundos misturando EN → PT e PT → EN na velocidade máxima. Acerte em sequência para multiplicar os pontos.
            </p>
          </div>
          <div className="due-pills">
            <span className="pill">
              <Trophy size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Recorde: {records.bestBlitzScore} pts
            </span>
            <span className="pill">Sequência: {records.bestBlitzStreak}x</span>
          </div>
          <button
            className="btn btn-primary"
            disabled={!hasEnoughCards}
            onClick={() => setActiveGame('blitz')}
          >
            <Play size={15} /> Iniciar Blitz 60s
          </button>
        </div>
      </div>
    </div>
  );
}

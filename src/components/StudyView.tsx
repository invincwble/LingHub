import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  Grid2x2,
  Headphones,
  HelpCircle,
  Keyboard,
  Layers,
  Link2,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { formatIntervalPreview } from '../engine/srs';
import type { AppSettings, Card, Deck, ReviewRating, StudyMode } from '../types/anki';
import { shuffleArray } from '../utils/gameGenerators';
import { isSpeechSupported, speakText } from '../utils/speech';
import { getGoogleTranslateUrl } from '../utils/translate';
import { compareTypedAnswer } from '../utils/typingDiff';
import { MatchMode, OpenMemoryMode, TrueFalseMode } from './GameModes';

interface StudyViewProps {
  deck: Deck;
  deckCards: Card[];
  queue: Card[];
  settings: AppSettings;
  onRateCard: (card: Card, rating: ReviewRating) => void;
  onEditCard: (card: Card) => void;
  onChangeStudyMode: (mode: StudyMode) => void;
  onBack: () => void;
}

export function StudyView({
  deck,
  deckCards,
  queue,
  settings,
  onRateCard,
  onEditCard,
  onChangeStudyMode,
  onBack,
}: StudyViewProps) {
  const [revealedCardId, setRevealedCardId] = useState<string | null>(null);
  const [typedByCardId, setTypedByCardId] = useState<Record<string, string>>({});
  const [freeQueue, setFreeQueue] = useState<Card[] | null>(null);
  const [sessionInitialCount] = useState(() => queue.length);

  const isFreePractice = freeQueue !== null;
  const activeQueue = isFreePractice ? freeQueue : queue;
  const currentCard = activeQueue[0];
  const revealed = currentCard ? revealedCardId === currentCard.id : false;
  const typedAnswer = currentCard ? typedByCardId[currentCard.id] ?? '' : '';
  const isTypingMode = settings.studyMode === 'typing';
  const isListenMode = settings.studyMode === 'listen';
  const isWriteChallenge = isTypingMode || isListenMode;
  const isGameMode =
    settings.studyMode === 'match' || settings.studyMode === 'truefalse' || settings.studyMode === 'memory';

  const totalForProgress = isFreePractice ? deckCards.length : sessionInitialCount;
  const completed = Math.max(0, totalForProgress - activeQueue.length);
  const progressPct = totalForProgress > 0 ? Math.min(100, (completed / totalForProgress) * 100) : 100;

  const startFreePractice = () => {
    setRevealedCardId(null);
    setTypedByCardId({});
    setFreeQueue(shuffleArray(deckCards));
  };

  const handleRate = (card: Card, rating: ReviewRating) => {
    if (isFreePractice) {
      setRevealedCardId(null);
      setTypedByCardId((prev) => {
        const next = { ...prev };
        delete next[card.id];
        return next;
      });
      setFreeQueue((prev) => {
        if (!prev) return null;
        const rest = prev.slice(1);
        return rating === 1 ? [...rest, card] : rest;
      });
      return;
    }
    onRateCard(card, rating);
  };

  useEffect(() => {
    if (!currentCard || isGameMode) return;
    if (isListenMode && !revealed) {
      speakText(currentCard.front, deck.language);
    } else if (settings.autoPlayAudio && (!isTypingMode || revealed)) {
      speakText(currentCard.front, deck.language);
    }
  }, [currentCard, settings.autoPlayAudio, deck.language, isTypingMode, isListenMode, isGameMode, revealed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!currentCard || isGameMode) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (!revealed && !isWriteChallenge && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        setRevealedCardId(currentCard.id);
        return;
      }

      if (revealed) {
        let rating: ReviewRating | null = null;
        if (e.key === '1' || e.code === 'Digit1' || e.code === 'Numpad1') rating = 1;
        else if (e.key === '2' || e.code === 'Digit2' || e.code === 'Numpad2') rating = 2;
        else if (e.key === '3' || e.code === 'Digit3' || e.code === 'Numpad3') rating = 3;
        else if (e.key === '4' || e.code === 'Digit4' || e.code === 'Numpad4') rating = 4;
        else if (isFreePractice && (e.key === 'Enter' || e.code === 'Enter')) rating = 4;

        if (rating) {
          e.preventDefault();
          e.stopPropagation();
          handleRate(currentCard, rating);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const modeBar = (
    <div className="study-header" style={{ flexWrap: 'wrap' }}>
      <button className="btn btn-sm" onClick={onBack}>
        <ArrowLeft size={16} /> Sair
      </button>

      <div className="mode-toggle" role="group" aria-label="Modo de estudo" style={{ flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`mode-toggle-btn ${settings.studyMode === 'classic' ? 'active' : ''}`}
          onClick={() => onChangeStudyMode('classic')}
        >
          <Layers size={14} /> Clássico
        </button>
        <button
          type="button"
          className={`mode-toggle-btn ${settings.studyMode === 'typing' ? 'active' : ''}`}
          onClick={() => onChangeStudyMode('typing')}
        >
          <Keyboard size={14} /> Digitação
        </button>
        <button
          type="button"
          className={`mode-toggle-btn ${settings.studyMode === 'listen' ? 'active' : ''}`}
          onClick={() => onChangeStudyMode('listen')}
        >
          <Headphones size={14} /> Ouvir e Escrever
        </button>
        <button
          type="button"
          className={`mode-toggle-btn ${settings.studyMode === 'match' ? 'active' : ''}`}
          onClick={() => onChangeStudyMode('match')}
        >
          <Link2 size={14} /> Combinar
        </button>
        <button
          type="button"
          className={`mode-toggle-btn ${settings.studyMode === 'truefalse' ? 'active' : ''}`}
          onClick={() => onChangeStudyMode('truefalse')}
        >
          <HelpCircle size={14} /> V ou F
        </button>
        <button
          type="button"
          className={`mode-toggle-btn ${settings.studyMode === 'memory' ? 'active' : ''}`}
          onClick={() => onChangeStudyMode('memory')}
        >
          <Grid2x2 size={14} /> Jogo Duplo
        </button>
      </div>

      {!isGameMode && currentCard ? (
        <button className="btn btn-sm" onClick={() => onEditCard(currentCard)} title="Editar card">
          <Edit3 size={15} /> Editar
        </button>
      ) : (
        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>{deck.name}</span>
      )}
    </div>
  );

  if (settings.studyMode === 'match') {
    return (
      <div className="study-container">
        {modeBar}
        <MatchMode cards={deckCards} language={deck.language} />
      </div>
    );
  }

  if (settings.studyMode === 'truefalse') {
    return (
      <div className="study-container">
        {modeBar}
        <TrueFalseMode cards={deckCards} language={deck.language} />
      </div>
    );
  }

  if (settings.studyMode === 'memory') {
    return (
      <div className="study-container">
        {modeBar}
        <OpenMemoryMode cards={deckCards} language={deck.language} />
      </div>
    );
  }

  if (!currentCard) {
    return (
      <div className="study-container">
        {modeBar}
        <div className="flashcard">
          <CheckCircle2 size={56} color="var(--success)" />
          <h2 style={{ margin: 0 }}>{isFreePractice ? 'Treino livre concluído!' : 'Sessão concluída!'}</h2>
          <p className="deck-desc" style={{ maxWidth: 420 }}>
            {isFreePractice
              ? `Você praticou todos os ${deckCards.length} cards de ${deck.name}. Quer jogar mais uma rodada?`
              : `Você revisou todos os cards pendentes de ${deck.name} por agora. Você pode praticar livremente quantas vezes quiser!`}
          </p>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            {deckCards.length > 0 && (
              <button className="btn btn-primary" onClick={startFreePractice}>
                <RotateCcw size={16} /> Praticar Novamente (Modo Livre)
              </button>
            )}
            <button className="btn" onClick={onBack}>
              <ArrowLeft size={16} /> Voltar aos baralhos
            </button>
          </div>
        </div>
      </div>
    );
  }

  const comparison = (() => {
    if (!revealed || !isWriteChallenge || !currentCard) return null;
    if (isListenMode) {
      return compareTypedAnswer(typedAnswer, currentCard.front);
    }
    const equivalentTargets = deckCards
      .filter((c) => c.back.trim().toLowerCase() === currentCard.back.trim().toLowerCase())
      .map((c) => c.front);
    const targets = equivalentTargets.length > 0 ? equivalentTargets : [currentCard.front];
    for (const target of targets) {
      const candidate = compareTypedAnswer(typedAnswer, target);
      if (candidate.isNormalizedMatch) {
        return candidate;
      }
    }
    return compareTypedAnswer(typedAnswer, currentCard.front);
  })();

  const handleTypingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRevealedCardId(currentCard.id);
  };

  return (
    <div className="study-container">
      {modeBar}

      <div className="progress-bar-track" aria-label="Progresso da sessão">
        <div className="progress-bar-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        <span>
          {deck.name} · {isFreePractice ? 'Modo Livre' : 'Revisão'} · Fila: {activeQueue.length}
        </span>
        <span>
          Estado:{' '}
          {currentCard.state === 'new'
            ? 'Novo'
            : currentCard.state === 'review'
              ? 'Revisão'
              : 'Aprendendo'}
        </span>
      </div>

      <div className="flashcard">
        {!isWriteChallenge ? (
          <>
            <div className="flashcard-front">{currentCard.front}</div>

            {settings.showPhonetic && currentCard.phonetic && (
              <div className="flashcard-phonetic">{currentCard.phonetic}</div>
            )}

            {isSpeechSupported() && (
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  className="btn btn-sm"
                  onClick={() => speakText(currentCard.front, deck.language, 0.95)}
                  type="button"
                >
                  <Volume2 size={15} /> Ouvir
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => speakText(currentCard.front, deck.language, 0.68)}
                  type="button"
                >
                  <RotateCcw size={14} /> Lento
                </button>
              </div>
            )}

            {revealed && (
              <>
                <div className="flashcard-divider" />
                <div className="flashcard-back">{currentCard.back}</div>
              </>
            )}
          </>
        ) : (
          <>
            {isListenMode ? (
              <>
                <div className="stat-label">Ouça o áudio e escreva o que foi dito:</div>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    className="btn btn-primary"
                    onClick={() => speakText(currentCard.front, deck.language, 0.95)}
                    type="button"
                  >
                    <Volume2 size={18} /> Ouvir Áudio
                  </button>
                  <button
                    className="btn"
                    onClick={() => speakText(currentCard.front, deck.language, 0.65)}
                    type="button"
                  >
                    <RotateCcw size={16} /> Lento
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="stat-label">Traduza e digite no idioma do baralho:</div>
                <div className="flashcard-front">{currentCard.back}</div>
              </>
            )}

            {!revealed ? (
              <form className="typing-form" onSubmit={handleTypingSubmit}>
                <input
                  className="input typing-input"
                  autoFocus
                  placeholder={
                    isListenMode ? 'Escreva o que você ouviu e aperte Enter...' : 'Digite sua resposta aqui e aperte Enter...'
                  }
                  value={typedAnswer}
                  onChange={(e) =>
                    setTypedByCardId((prev) => ({
                      ...prev,
                      [currentCard.id]: e.target.value,
                    }))
                  }
                />
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {!isListenMode && isSpeechSupported() && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => speakText(currentCard.front, deck.language, 0.9)}
                    >
                      <Volume2 size={15} /> Dica (Áudio)
                    </button>
                  )}
                  <button type="submit" className="btn btn-primary">
                    <Eye size={16} /> Verificar Resposta (Enter)
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="typing-diff-box">
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                    {comparison?.isNormalizedMatch ? 'Mandou bem! Resposta correta:' : 'Sua digitação comparada:'}
                  </div>
                  <div className="typing-diff-chars">
                    {typedAnswer.trim() ? (
                      comparison?.chars.map((item, idx) => (
                        <span key={idx} className={`diff-${item.status}`}>
                          {item.char}
                        </span>
                      ))
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>(em branco)</span>
                    )}
                  </div>
                </div>

                <div className="flashcard-divider" />
                <div className="flashcard-back">{currentCard.front}</div>
                {isListenMode && (
                  <div style={{ color: 'var(--text-muted)', fontSize: '1rem', fontWeight: 600 }}>
                    {currentCard.back}
                  </div>
                )}
                {settings.showPhonetic && currentCard.phonetic && (
                  <div className="flashcard-phonetic">{currentCard.phonetic}</div>
                )}
                {isSpeechSupported() && (
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => speakText(currentCard.front, deck.language, 0.95)}
                      type="button"
                    >
                      <Volume2 size={15} /> Ouvir
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => speakText(currentCard.front, deck.language, 0.68)}
                      type="button"
                    >
                      <RotateCcw size={14} /> Lento
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {revealed && (
          <>
            {currentCard.example && (
              <div className="flashcard-example">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <strong>Exemplo:</strong>
                  {isSpeechSupported() && (
                    <button
                      className="btn btn-sm"
                      type="button"
                      onClick={() => speakText(currentCard.example!, deck.language, 0.92)}
                    >
                      <Volume2 size={14} />
                    </button>
                  )}
                </div>
                <div style={{ marginTop: '0.35rem' }}>{currentCard.example}</div>
                {currentCard.exampleTranslation && (
                  <div style={{ marginTop: '0.25rem', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                    {currentCard.exampleTranslation}
                  </div>
                )}
              </div>
            )}

            {currentCard.notes && <div className="flashcard-notes">Nota: {currentCard.notes}</div>}

            <a
              className="btn btn-sm"
              href={getGoogleTranslateUrl(currentCard.front, deck.language, deck.nativeLanguage)}
              target="_blank"
              rel="noopener noreferrer"
              style={{ textDecoration: 'none' }}
            >
              <ExternalLink size={14} /> Ver no Google Tradutor
            </a>
          </>
        )}
      </div>

      {!revealed && !isWriteChallenge && (
        <button
          className="btn btn-primary"
          style={{ padding: '0.9rem', fontSize: '1rem' }}
          onClick={() => setRevealedCardId(currentCard.id)}
        >
          <Eye size={18} /> Mostrar Resposta (Espaço)
        </button>
      )}

      {revealed && (
        <div className="rating-grid">
          <button className="rating-btn rating-again" onClick={() => handleRate(currentCard, 1)}>
            1 · Errei
            <span>{isFreePractice ? 'Repetir' : formatIntervalPreview(currentCard, 1)}</span>
          </button>
          <button className="rating-btn rating-hard" onClick={() => handleRate(currentCard, 2)}>
            2 · Difícil
            <span>{isFreePractice ? 'Próximo' : formatIntervalPreview(currentCard, 2)}</span>
          </button>
          <button className="rating-btn rating-good" onClick={() => handleRate(currentCard, 3)}>
            3 · Médio
            <span>{isFreePractice ? 'Próximo' : formatIntervalPreview(currentCard, 3)}</span>
          </button>
          <button className="rating-btn rating-easy" onClick={() => handleRate(currentCard, 4)}>
            4 · Fácil
            <span>{isFreePractice ? 'Próximo' : formatIntervalPreview(currentCard, 4)}</span>
          </button>
        </div>
      )}
    </div>
  );
}

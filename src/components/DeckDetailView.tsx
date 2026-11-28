import { useMemo, useState } from 'react';
import { ArrowLeft, Edit3, Play, Plus, RotateCcw, Search, Trash2, Upload, Volume2 } from 'lucide-react';
import type { Card, Deck } from '../types/anki';
import { isSpeechSupported, speakText } from '../utils/speech';

interface DeckDetailViewProps {
  deck: Deck;
  cards: Card[];
  onBack: () => void;
  onStartStudy: () => void;
  onAddCard: () => void;
  onBulkImport: () => void;
  onEditCard: (card: Card) => void;
  onDeleteCard: (cardId: string) => void;
  onResetCard: (cardId: string) => void;
}

export function DeckDetailView({
  deck,
  cards,
  onBack,
  onStartStudy,
  onAddCard,
  onBulkImport,
  onEditCard,
  onDeleteCard,
  onResetCard,
}: DeckDetailViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        (c.example && c.example.toLowerCase().includes(q)) ||
        c.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }, [cards, query]);

  return (
    <div>
      <div className="section-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button className="btn btn-sm" onClick={onBack}>
            <ArrowLeft size={16} /> Baralhos
          </button>
          <div>
            <h2 className="section-title">{deck.name}</h2>
            <div className="stat-label">{cards.length} cards no baralho</div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className="btn btn-sm" onClick={onBulkImport}>
            <Upload size={15} /> Importar em Lote
          </button>
          <button className="btn btn-sm" onClick={onAddCard}>
            <Plus size={15} /> Novo Card
          </button>
          <button className="btn btn-primary btn-sm" onClick={onStartStudy} disabled={cards.length === 0}>
            <Play size={15} /> Estudar
          </button>
        </div>
      </div>

      <div className="search-bar">
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <Search
            size={16}
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            className="input"
            style={{ paddingLeft: '2.2rem' }}
            placeholder="Buscar por palavra, tradução, exemplo ou tag..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="deck-card" style={{ textAlign: 'center', padding: '2rem' }}>
          <p className="deck-desc">Nenhum card encontrado. Crie um novo card ou importe uma lista.</p>
        </div>
      ) : (
        <div className="cards-list">
          {filtered.map((card) => (
            <div key={card.id} className="card-row">
              <div className="card-row-main">
                <div className="card-row-front">{card.front}</div>
                <div className="card-row-back">{card.back}</div>
                {card.example && (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    “{card.example}”
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <span className="pill">
                  {card.state === 'new' ? 'Novo' : card.state === 'review' ? `${card.interval}d` : 'Aprendendo'}
                </span>
                {isSpeechSupported() && (
                  <button
                    className="btn btn-sm btn-icon"
                    title="Ouvir pronúncia"
                    onClick={() => speakText(card.front, deck.language)}
                  >
                    <Volume2 size={15} />
                  </button>
                )}
                <button className="btn btn-sm btn-icon" title="Editar card" onClick={() => onEditCard(card)}>
                  <Edit3 size={15} />
                </button>
                <button
                  className="btn btn-sm btn-icon"
                  title="Zerar progresso do card"
                  onClick={() => onResetCard(card.id)}
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  className="btn btn-sm btn-icon btn-danger"
                  title="Excluir card"
                  onClick={() => onDeleteCard(card.id)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

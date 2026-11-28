import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Clapperboard,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { loadShorts, saveShorts } from '../storage/storage';
import type { Deck, ShortVideoItem } from '../types/anki';
import { extractYouTubeId, fetchYouTubeMeta } from '../utils/lyrics';
import {
  buildForYouQuery,
  clearShortsAlgoState,
  fetchYouTubeShortsFeed,
  loadShortsAlgoState,
  recordShortWatchSignal,
  type ShortsAlgoState,
} from '../utils/youtubeShorts';

const TOPIC_QUERIES = [
  { id: 'foryou', label: 'Para Você (Algoritmo)', query: '' },
  { id: 'movies', label: 'Filmes / Séries', query: 'movie tv series scenes english shorts' },
  { id: 'learn', label: 'Inglês Geral', query: 'learn english shorts' },
  { id: 'pronunciation', label: 'Pronúncia', query: 'english pronunciation shorts' },
  { id: 'phrasal', label: 'Phrasal Verbs', query: 'english phrasal verbs shorts' },
  { id: 'daily', label: 'Conversação', query: 'daily english conversation shorts' },
  { id: 'saved', label: 'Meus Salvos', query: '' },
] as const;

interface ShortsViewProps {
  youtubeApiKey: string;
  decks: Deck[];
  onOpenSettings: () => void;
  onSaveWordToDeck: (deckId: string, word: string) => void;
}

export function ShortsView({ youtubeApiKey, decks, onOpenSettings, onSaveWordToDeck }: ShortsViewProps) {
  const [topicId, setTopicId] = useState<(typeof TOPIC_QUERIES)[number]['id']>(
    youtubeApiKey.trim() ? 'foryou' : 'saved',
  );
  const [savedShorts, setSavedShorts] = useState<ShortVideoItem[]>(() => loadShorts());
  const [algoState, setAlgoState] = useState<ShortsAlgoState>(() => loadShortsAlgoState());
  const [algoReason, setAlgoReason] = useState('Explorando Shorts em inglês');
  const [feedItems, setFeedItems] = useState<ShortVideoItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState('');

  const [quickWord, setQuickWord] = useState('');
  const [savedToast, setSavedToast] = useState('');

  const wheelLockRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);
  const watchStartRef = useRef<number>(Date.now());
  const algoStateRef = useRef(algoState);
  algoStateRef.current = algoState;

  useEffect(() => {
    saveShorts(savedShorts);
  }, [savedShorts]);

  const activeTopic = TOPIC_QUERIES.find((t) => t.id === topicId) ?? TOPIC_QUERIES[0];
  const isSavedTab = topicId === 'saved';
  const isForYouTab = topicId === 'foryou';
  const items = isSavedTab ? savedShorts : feedItems;

  const loadFeedPage = useCallback(
    async (queryOverride?: string, pageToken?: string | null, append = false) => {
      if (!youtubeApiKey.trim()) return;
      let queryToRun = queryOverride ?? activeTopic.query;
      if (isForYouTab && !queryOverride) {
        const built = buildForYouQuery(algoStateRef.current);
        queryToRun = built.query;
        setAlgoReason(built.reason);
      }
      if (!queryToRun) return;

      setLoading(true);
      setError('');
      try {
        const seenSet = new Set(algoStateRef.current.seenIds);
        let cursorToken = pageToken ?? null;
        let unseenItems: ShortVideoItem[] = [];

        // Fetch up to 3 pages if earlier pages only contain already-seen Shorts
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const res = await fetchYouTubeShortsFeed(
            youtubeApiKey,
            queryToRun,
            cursorToken,
            isForYouTab || topicId === 'movies' ? 'US' : undefined,
          );
          cursorToken = res.nextPageToken;
          const fresh = res.items.filter((it) => !seenSet.has(it.youtubeId));
          unseenItems = [...unseenItems, ...fresh];
          if (unseenItems.length >= 5 || !cursorToken) {
            break;
          }
        }

        setFeedItems((prev) => {
          const existingIds = new Set(prev.map((p) => p.youtubeId));
          const deduped = unseenItems.filter((it) => !existingIds.has(it.youtubeId));
          return append ? [...prev, ...deduped] : deduped;
        });
        setNextPageToken(cursorToken);
        if (!append) setActiveIndex(0);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar Shorts.');
      } finally {
        setLoading(false);
      }
    },
    [youtubeApiKey, activeTopic.query, isForYouTab, topicId],
  );

  useEffect(() => {
    if (!isSavedTab && youtubeApiKey.trim()) {
      loadFeedPage(undefined, null, false);
    }
  }, [isSavedTab, topicId, youtubeApiKey, loadFeedPage]);

  // Auto-fetch next page when approaching the bottom for infinite scroll
  useEffect(() => {
    if (!isSavedTab && !loading && items.length > 0 && activeIndex >= items.length - 3) {
      if (isForYouTab) {
        // Re-query algorithm with newly learned watch signals for endless personalized feed
        loadFeedPage(undefined, nextPageToken, true);
      } else if (nextPageToken) {
        loadFeedPage(activeTopic.query, nextPageToken, true);
      }
    }
  }, [isSavedTab, isForYouTab, nextPageToken, loading, items.length, activeIndex, activeTopic.query, loadFeedPage]);

  const recordCurrentWatch = useCallback(
    (liked = false) => {
      const current = items[activeIndex];
      if (!current) return;
      const elapsed = Date.now() - watchStartRef.current;
      setAlgoState((prev) => recordShortWatchSignal(prev, current, elapsed, liked));
    },
    [items, activeIndex],
  );

  const goNext = useCallback(() => {
    if (items.length === 0) return;
    recordCurrentWatch(false);
    watchStartRef.current = Date.now();
    setActiveIndex((prev) => {
      if (prev + 1 < items.length) return prev + 1;
      return isSavedTab || !nextPageToken ? 0 : prev;
    });
  }, [items.length, isSavedTab, nextPageToken, recordCurrentWatch]);

  const goPrev = useCallback(() => {
    if (items.length === 0) return;
    recordCurrentWatch(false);
    watchStartRef.current = Date.now();
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : items.length - 1));
  }, [items.length, recordCurrentWatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (addModalOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addModalOpen, goNext, goPrev]);

  const currentShort = items[activeIndex] ?? null;
  const isCurrentSaved = currentShort ? savedShorts.some((s) => s.youtubeId === currentShort.youtubeId) : false;

  // Mark every displayed Short as seen immediately so leaving and returning never repeats it
  useEffect(() => {
    if (!currentShort || isSavedTab) return;
    setAlgoState((prev) => {
      if (prev.seenIds.includes(currentShort.youtubeId)) return prev;
      return recordShortWatchSignal(prev, currentShort, 0, false);
    });
  }, [currentShort, isSavedTab]);

  const handleToggleSaveCurrent = () => {
    if (!currentShort) return;
    if (isCurrentSaved) {
      setSavedShorts((prev) => prev.filter((s) => s.youtubeId !== currentShort.youtubeId));
    } else {
      recordCurrentWatch(true);
      setSavedShorts((prev) => [{ ...currentShort, id: `saved-${Date.now()}` }, ...prev]);
    }
  };

  const handleAddShortSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const videoId = extractYouTubeId(urlInput);
    if (!videoId) {
      setAddError('Cole um link válido de YouTube Shorts.');
      return;
    }
    setAddError('');
    setAdding(true);
    try {
      let title = titleInput.trim();
      let channel = 'YouTube Shorts';
      if (!title) {
        try {
          const meta = await fetchYouTubeMeta(videoId);
          title = meta.title;
          channel = meta.artist || channel;
        } catch {
          title = 'English Short';
        }
      }
      const newItem: ShortVideoItem = {
        id: `short-${Date.now()}`,
        youtubeId: videoId,
        title,
        channel,
        createdAt: Date.now(),
      };
      setSavedShorts((prev) => [newItem, ...prev]);
      setTopicId('saved');
      setActiveIndex(0);
      setUrlInput('');
      setTitleInput('');
      setAddModalOpen(false);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="shorts-page">
      <div className="section-header" style={{ marginBottom: '0.65rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Clapperboard size={21} /> Shorts
          </h2>
          <div className="shorts-topic-pills">
            {TOPIC_QUERIES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`btn btn-sm ${topicId === t.id ? 'btn-primary' : ''}`}
                onClick={() => {
                  setTopicId(t.id);
                  setActiveIndex(0);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <button className="btn btn-primary btn-sm" onClick={() => setAddModalOpen(true)}>
          <Plus size={15} /> Adicionar Short
        </button>
      </div>

      {!isSavedTab && !youtubeApiKey.trim() ? (
        <div className="deck-card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', alignItems: 'center' }}>
          <Clapperboard size={42} color="var(--text-muted)" />
          <h3 style={{ margin: 0 }}>Feed Infinito de Shorts do YouTube</h3>
          <p className="deck-desc" style={{ maxWidth: 460 }}>
            Para buscar vídeos curtos em inglês automaticamente direto do YouTube, cole sua{' '}
            <strong>Chave API do YouTube (YouTube Data API v3)</strong> nas Configurações — ou adicione seus links na aba{' '}
            <strong>Meus Salvos</strong>.
          </p>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={onOpenSettings}>
              <Settings size={15} /> Configurar Chave do YouTube
            </button>
            <button className="btn" onClick={() => setAddModalOpen(true)}>
              <Plus size={15} /> Adicionar Short Manualmente
            </button>
          </div>
        </div>
      ) : error ? (
        <div className="deck-card" style={{ textAlign: 'center', padding: '2rem', alignItems: 'center' }}>
          <p className="deck-desc" style={{ color: 'var(--warning)' }}>{error}</p>
          <button className="btn btn-sm" onClick={() => loadFeedPage(isForYouTab ? undefined : activeTopic.query, null, false)}>
            <RefreshCw size={14} /> Tentar Novamente
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="deck-card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', alignItems: 'center' }}>
          <Clapperboard size={42} color="var(--text-muted)" />
          <h3 style={{ margin: 0 }}>{loading ? 'Carregando Shorts...' : 'Nenhum Short salvo ainda'}</h3>
          {!loading && (
            <>
              <p className="deck-desc" style={{ maxWidth: 420 }}>
                Adicione links do YouTube Shorts em inglês para assistir em scroll infinito vertical.
              </p>
              <button className="btn btn-primary" onClick={() => setAddModalOpen(true)}>
                <Plus size={15} /> Adicionar Primeiro Short
              </button>
            </>
          )}
        </div>
      ) : (
        <div
          className="shorts-stage"
          onWheel={(e) => {
            const now = Date.now();
            if (now - wheelLockRef.current < 450) return;
            if (Math.abs(e.deltaY) > 25) {
              wheelLockRef.current = now;
              if (e.deltaY > 0) goNext();
              else goPrev();
            }
          }}
          onTouchStart={(e) => {
            touchStartYRef.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartYRef.current === null) return;
            const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
            const diff = touchStartYRef.current - endY;
            touchStartYRef.current = null;
            if (diff > 50) goNext();
            else if (diff < -50) goPrev();
          }}
        >
          <div className="shorts-player-box">
            {currentShort && (
              <iframe
                key={currentShort.youtubeId}
                className="shorts-iframe"
                src={`https://www.youtube.com/embed/${currentShort.youtubeId}?autoplay=1&loop=1&playlist=${currentShort.youtubeId}&rel=0&modestbranding=1&playsinline=1`}
                title={currentShort.title}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            )}
          </div>

          <div className="shorts-side-panel">
            {isForYouTab && (
              <div className="shorts-meta-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Sparkles size={14} color="var(--warning)" /> {algoReason}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    const reset = clearShortsAlgoState();
                    setAlgoState(reset);
                    algoStateRef.current = reset;
                    loadFeedPage(undefined, null, false);
                  }}
                  title="Reiniciar preferências do algoritmo"
                >
                  <RefreshCw size={13} />
                </button>
              </div>
            )}
            <div className="shorts-meta-card">
              <div className="stat-label">
                Short {activeIndex + 1} de {items.length}
                {loading ? ' (carregando mais...)' : ''}
              </div>
              <h3 style={{ margin: '0.25rem 0', fontSize: '1rem' }}>{currentShort?.title}</h3>
              <div className="stat-label">{currentShort?.channel}</div>

              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={goPrev} title="Anterior (Seta ↑)">
                  <ArrowUp size={15} /> Anterior
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={goNext} title="Próximo (Seta ↓)">
                  <ArrowDown size={15} /> Próximo
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${isCurrentSaved ? 'btn-primary' : ''}`}
                  onClick={handleToggleSaveCurrent}
                >
                  <Bookmark size={14} /> {isCurrentSaved ? 'Salvo' : 'Salvar'}
                </button>
                {isSavedTab && currentShort && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => {
                      setSavedShorts((prev) => prev.filter((s) => s.id !== currentShort.id));
                      setActiveIndex((i) => Math.max(0, i - 1));
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {decks.length > 0 && (
              <form
                className="shorts-meta-card"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!quickWord.trim()) return;
                  onSaveWordToDeck(decks[0].id, quickWord.trim());
                  setSavedToast(`"${quickWord.trim()}" salvo em ${decks[0].name}!`);
                  setQuickWord('');
                  window.setTimeout(() => setSavedToast(''), 2500);
                }}
              >
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                  Anotar palavra do vídeo em {decks[0].name}
                </label>
                <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.45rem' }}>
                  <input
                    className="input"
                    placeholder="Ex: figure out"
                    value={quickWord}
                    onChange={(e) => setQuickWord(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Plus size={15} />
                  </button>
                </div>
                {savedToast && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--accent-review)', marginTop: '0.35rem' }}>
                    {savedToast}
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {addModalOpen && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={handleAddShortSubmit}>
            <div className="modal-header">
              <h3>Adicionar YouTube Short</h3>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setAddModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-field">
              <label>Link do Short (ou vídeo do YouTube)</label>
              <input
                className="input"
                placeholder="https://www.youtube.com/shorts/..."
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label>Título (opcional — detecta automático)</label>
              <input
                className="input"
                placeholder="Ex: Pronúncia de TH em inglês"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
              />
            </div>
            {addError && <div style={{ color: 'var(--warning)', fontSize: '0.84rem' }}>{addError}</div>}
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setAddModalOpen(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={adding}>
                {adding ? 'Salvando...' : 'Adicionar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

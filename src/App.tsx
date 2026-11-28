import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  BookOpen,
  Cloud,
  Edit3,
  Flame,
  Gamepad2,
  Layers,
  LogOut,
  Moon,
  Music,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Trash2,
  Trophy,
  Upload,
  User as UserIcon,
  Volume2,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { GamesHubView } from './components/GamesHubView';
import { BulkImportModal, CardModal, SettingsBackupModal } from './components/Modals';
import { MusicView } from './components/MusicView';
import { StudyView } from './components/StudyView';
import { createNewCard, getDeckDueCounts, getStudyQueue, scheduleCard } from './engine/srs';
import { auth } from './firebase/config';
import { loadUserCloudData, saveUserCloudData } from './firebase/sync';
import {
  createInitialAppData,
  loadAppData,
  parseBulkCardsText,
  recordReviewInStats,
  saveAppData,
} from './storage/storage';
import type { AppData, Card, Deck, ReviewRating, SongItem } from './types/anki';
import { isSpeechSupported, speakText } from './utils/speech';

type Screen =
  | { name: 'home' }
  | { name: 'study' }
  | { name: 'music' }
  | { name: 'games' };

const DEFAULT_ENGLISH_DECK: Deck = {
  id: 'deck-en',
  name: 'Inglês',
  description: 'Seu vocabulário de inglês',
  language: 'en-US',
  nativeLanguage: 'pt-BR',
  newCardsPerDay: 50,
  reviewsPerDay: 200,
  createdAt: 0,
};

export function App() {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [wordQuery, setWordQuery] = useState('');
  const [wordSort, setWordSort] = useState<'recent' | 'az' | 'za'>('recent');

  const primaryDeck = data.decks[0] ?? DEFAULT_ENGLISH_DECK;
  const effectiveDecks = data.decks.length > 0 ? data.decks : [DEFAULT_ENGLISH_DECK];

  const [cardModal, setCardModal] = useState<{ open: boolean; editing: Card | null }>({
    open: false,
    editing: null,
  });
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const cloudReadyForUidRef = useRef<string | null>(null);
  const latestDataRef = useRef<AppData>(data);

  useEffect(() => {
    latestDataRef.current = data;
  }, [data]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        cloudReadyForUidRef.current = null;
        setSyncStatus('idle');
        return;
      }

      setSyncStatus('syncing');
      try {
        const cloudData = await loadUserCloudData(nextUser.uid);
        if (cloudData) {
          setData(cloudData);
        } else {
          await saveUserCloudData(nextUser.uid, latestDataRef.current);
        }
        cloudReadyForUidRef.current = nextUser.uid;
        setSyncStatus('synced');
      } catch (err) {
        console.error('Erro ao sincronizar com a nuvem:', err);
        cloudReadyForUidRef.current = nextUser.uid;
        setSyncStatus('error');
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || cloudReadyForUidRef.current !== user.uid) return;
    setSyncStatus('syncing');
    const timer = window.setTimeout(async () => {
      try {
        await saveUserCloudData(user.uid, data);
        setSyncStatus('synced');
      } catch (err) {
        console.error('Erro ao salvar na nuvem:', err);
        setSyncStatus('error');
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [data, user]);

  useEffect(() => {
    saveAppData(data);
  }, [data]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', data.settings.theme);
  }, [data.settings.theme]);

  const dueCounts = useMemo(() => getDeckDueCounts(data.cards), [data.cards]);

  const studyQueue = useMemo(() => {
    if (screen.name !== 'study') return [];
    return getStudyQueue(data.cards, undefined, Math.max(50, primaryDeck.newCardsPerDay));
  }, [screen.name, data.cards, primaryDeck.newCardsPerDay]);

  const filteredWords = useMemo(() => {
    const q = wordQuery.trim().toLowerCase();
    const list = q
      ? data.cards.filter(
          (c) =>
            c.front.toLowerCase().includes(q) ||
            c.back.toLowerCase().includes(q) ||
            (c.phonetic && c.phonetic.toLowerCase().includes(q)),
        )
      : [...data.cards];

    if (wordSort === 'az') {
      return [...list].sort((a, b) => a.front.localeCompare(b.front, 'en', { sensitivity: 'base' }));
    }
    if (wordSort === 'za') {
      return [...list].sort((a, b) => b.front.localeCompare(a.front, 'en', { sensitivity: 'base' }));
    }
    return list;
  }, [data.cards, wordQuery, wordSort]);

  const handleRateCard = (card: Card, rating: ReviewRating) => {
    const updatedCard = scheduleCard(card, rating);
    const wasNew = card.state === 'new';

    setData((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => (c.id === card.id ? updatedCard : c)),
      stats: recordReviewInStats(prev.stats, wasNew),
    }));
  };

  const handleSaveCard = (values: {
    deckId: string;
    front: string;
    back: string;
    phonetic: string;
    example: string;
    exampleTranslation: string;
    notes: string;
    tags: string[];
  }) => {
    if (cardModal.editing) {
      const editingId = cardModal.editing.id;
      setData((prev) => ({
        ...prev,
        cards: prev.cards.map((c) =>
          c.id === editingId
            ? {
                ...c,
                deckId: values.deckId,
                front: values.front,
                back: values.back,
                phonetic: values.phonetic || undefined,
                example: values.example || undefined,
                exampleTranslation: values.exampleTranslation || undefined,
                notes: values.notes || undefined,
                tags: values.tags,
                updatedAt: Date.now(),
              }
            : c,
        ),
      }));
    } else {
      const newCard = createNewCard({
        id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        deckId: values.deckId || primaryDeck.id,
        front: values.front,
        back: values.back,
        phonetic: values.phonetic || undefined,
        example: values.example || undefined,
        exampleTranslation: values.exampleTranslation || undefined,
        notes: values.notes || undefined,
        tags: values.tags,
      });
      setData((prev) => ({
        ...prev,
        decks: prev.decks.length > 0 ? prev.decks : [DEFAULT_ENGLISH_DECK],
        cards: [newCard, ...prev.cards],
      }));
    }
    setCardModal({ open: false, editing: null });
  };

  const handleBulkImport = (text: string) => {
    const targetDeckId = primaryDeck.id;
    const imported = parseBulkCardsText(text, targetDeckId);
    if (imported.length > 0) {
      setData((prev) => {
        const existingSet = new Set(prev.cards.map((c) => c.front.trim().toLowerCase()));
        const uniqueNew: Card[] = [];
        for (const card of imported) {
          const key = card.front.trim().toLowerCase();
          if (!existingSet.has(key)) {
            existingSet.add(key);
            uniqueNew.push(card);
          }
        }
        return {
          ...prev,
          decks: prev.decks.length > 0 ? prev.decks : [DEFAULT_ENGLISH_DECK],
          cards: [...uniqueNew, ...prev.cards],
        };
      });
    }
    setBulkImportOpen(false);
  };

  const handleDeleteCard = (cardId: string) => {
    setData((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== cardId),
    }));
  };

  const handleResetCard = (cardId: string) => {
    setData((prev) => ({
      ...prev,
      cards: prev.cards.map((c) =>
        c.id === cardId
          ? createNewCard({
              id: c.id,
              deckId: c.deckId,
              front: c.front,
              back: c.back,
              phonetic: c.phonetic,
              example: c.example,
              exampleTranslation: c.exampleTranslation,
              notes: c.notes,
              tags: c.tags,
            })
          : c,
      ),
    }));
  };

  const handleAddSong = (values: Omit<SongItem, 'id' | 'createdAt'>) => {
    const newSong: SongItem = {
      ...values,
      id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
    };
    setData((prev) => ({
      ...prev,
      songs: [newSong, ...prev.songs],
    }));
  };

  const handleUpdateSong = (songId: string, values: Omit<SongItem, 'id' | 'createdAt'>) => {
    setData((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => (s.id === songId ? { ...s, ...values } : s)),
    }));
  };

  const handleDeleteSong = (songId: string) => {
    setData((prev) => ({
      ...prev,
      songs: prev.songs.filter((s) => s.id !== songId),
    }));
  };

  const handleUpdateSongScore = (songId: string, score: number) => {
    setData((prev) => ({
      ...prev,
      songs: prev.songs.map((s) =>
        s.id === songId ? { ...s, bestScore: Math.max(s.bestScore ?? 0, score) } : s,
      ),
    }));
  };

  const handleSaveWord = (word: string): boolean => {
    const clean = word.trim();
    if (!clean) return false;
    const key = clean.toLowerCase();
    const alreadyExists = data.cards.some((c) => c.front.trim().toLowerCase() === key);
    if (alreadyExists) {
      return false;
    }
    const newCard = createNewCard({
      id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      deckId: primaryDeck.id,
      front: clean,
      back: '(Adicione a tradução)',
      tags: ['inglês'],
    });
    setData((prev) => ({
      ...prev,
      decks: prev.decks.length > 0 ? prev.decks : [DEFAULT_ENGLISH_DECK],
      cards: [newCard, ...prev.cards],
    }));
    return true;
  };

  const isWordsSection = screen.name === 'home' || screen.name === 'study';

  const toggleTheme = () =>
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'dark' ? 'light' : 'dark',
      },
    }));

  return (
    <div className="app-layout">
      {/* Desktop Minimalist Sidebar */}
      <aside className="sidebar" aria-label="Navegação principal">
        <div className="sidebar-top">
          <div className="brand" onClick={() => setScreen({ name: 'home' })}>
            <div className="brand-badge">
              <BookOpen size={18} />
            </div>
            <span>LingHub</span>
          </div>

          <nav className="sidebar-nav">
            <button
              type="button"
              className={`sidebar-link ${isWordsSection ? 'active' : ''}`}
              onClick={() => setScreen({ name: 'home' })}
            >
              <BookOpen size={17} />
              <span>Vocabulário</span>
            </button>

            <button
              type="button"
              className={`sidebar-link ${screen.name === 'music' ? 'active' : ''}`}
              onClick={() => setScreen({ name: 'music' })}
            >
              <Music size={17} />
              <span>Music</span>
            </button>

            <button
              type="button"
              className={`sidebar-link ${screen.name === 'games' ? 'active' : ''}`}
              onClick={() => setScreen({ name: 'games' })}
            >
              <Gamepad2 size={17} />
              <span>Jogos</span>
            </button>
          </nav>
        </div>

        <div className="sidebar-bottom">
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: '100%' }}
            onClick={() => setCardModal({ open: true, editing: null })}
          >
            <Plus size={15} /> Nova Palavra
          </button>

          <div className="sidebar-tools-row">
            <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={toggleTheme} title="Alternar tema">
              {data.settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              {data.settings.theme === 'dark' ? 'Claro' : 'Escuro'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              title="Configurações e Backup"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings size={15} />
            </button>
          </div>

          {user ? (
            <div className="sidebar-account">
              <div className="sidebar-account-info" title={user.email ?? undefined}>
                <Cloud
                  size={14}
                  color={
                    syncStatus === 'synced'
                      ? 'var(--accent-review)'
                      : syncStatus === 'error'
                        ? 'var(--danger)'
                        : 'var(--text-muted)'
                  }
                />
                <span className="sidebar-account-name">{user.displayName || user.email}</span>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-icon"
                title="Sair da conta"
                onClick={() => signOut(auth)}
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ width: '100%' }}
              onClick={() => setAuthModalOpen(true)}
            >
              <UserIcon size={15} /> Criar Conta
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="app-shell">
        <header className="topbar mobile-only-topbar">
          <div className="topbar-inner">
            <div className="brand" onClick={() => setScreen({ name: 'home' })}>
              <div className="brand-badge">
                <BookOpen size={18} />
              </div>
              <span>LingHub</span>
            </div>

            <div className="topbar-actions">
              <button className="btn btn-sm btn-icon" title="Alternar tema" onClick={toggleTheme}>
                {data.settings.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              {user ? (
                <button
                  className="btn btn-sm"
                  title="Sair da conta"
                  onClick={() => signOut(auth)}
                  style={{ gap: '0.35rem' }}
                >
                  <Cloud
                    size={13}
                    color={
                      syncStatus === 'synced'
                        ? 'var(--accent-review)'
                        : syncStatus === 'error'
                          ? 'var(--danger)'
                          : 'var(--text-muted)'
                    }
                  />
                  <LogOut size={14} />
                </button>
              ) : (
                <button className="btn btn-primary btn-sm" onClick={() => setAuthModalOpen(true)}>
                  <UserIcon size={15} /> Conta
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="container">
          {screen.name === 'music' ? (
            <MusicView
              songs={data.songs}
              onAddSong={handleAddSong}
              onUpdateSong={handleUpdateSong}
              onDeleteSong={handleDeleteSong}
              onUpdateBestScore={handleUpdateSongScore}
              onSaveWord={handleSaveWord}
            />
          ) : screen.name === 'games' ? (
            <GamesHubView
              cards={data.cards}
              records={data.gameRecords}
              onUpdateRecords={(updater) =>
                setData((prev) => ({
                  ...prev,
                  gameRecords: updater(prev.gameRecords),
                }))
              }
            />
          ) : screen.name === 'study' ? (
            <StudyView
              deck={primaryDeck}
              deckCards={data.cards}
              queue={studyQueue}
              settings={data.settings}
              onRateCard={handleRateCard}
              onEditCard={(card) => setCardModal({ open: true, editing: card })}
              onChangeStudyMode={(studyMode) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, studyMode },
                }))
              }
              onBack={() => setScreen({ name: 'home' })}
            />
          ) : (
            <>
              <div className="stats-strip">
                <div className="stat-box">
                  <Flame size={24} color="var(--accent-learn)" />
                  <div>
                    <div className="stat-value">{data.stats.streak}</div>
                    <div className="stat-label">Dias seguidos</div>
                  </div>
                </div>
                <div className="stat-box">
                  <Trophy size={24} color="var(--accent-review)" />
                  <div>
                    <div className="stat-value">{data.stats.todayReviewed}</div>
                    <div className="stat-label">Revisados hoje</div>
                  </div>
                </div>
                <div className="stat-box">
                  <Layers size={24} color="var(--accent-new)" />
                  <div>
                    <div className="stat-value">{dueCounts.totalDue}</div>
                    <div className="stat-label">Pendentes agora</div>
                  </div>
                </div>
                <div className="stat-box">
                  <BookOpen size={24} color="var(--primary)" />
                  <div>
                    <div className="stat-value">{data.cards.length}</div>
                    <div className="stat-label">Total de palavras</div>
                  </div>
                </div>
              </div>

              {/* Unified English Study Hero Card */}
              <div className="deck-card" style={{ marginBottom: '1.5rem' }}>
                <div className="section-header" style={{ marginBottom: 0 }}>
                  <div>
                    <h2 className="section-title">Vocabulário de Inglês</h2>
                    <p className="deck-desc">
                      Suas palavras salvas com repetição espaçada, pronúncia e modos de prática.
                    </p>
                  </div>

                  <div className="due-pills">
                    <span className="pill pill-new">Novas: {dueCounts.newCount}</span>
                    <span className="pill pill-learn">Aprendendo: {dueCounts.learningCount}</span>
                    <span className="pill pill-review">Revisão: {dueCounts.reviewCount}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1, minWidth: 180 }}
                    onClick={() => setScreen({ name: 'study' })}
                    disabled={data.cards.length === 0}
                  >
                    <Play size={16} />{' '}
                    {dueCounts.totalDue > 0
                      ? `Estudar (${dueCounts.totalDue})`
                      : data.cards.length > 0
                        ? 'Praticar / Jogos'
                        : 'Sem palavras'}
                  </button>
                  <button className="btn" onClick={() => setCardModal({ open: true, editing: null })}>
                    <Plus size={16} /> Nova Palavra
                  </button>
                  <button className="btn" onClick={() => setBulkImportOpen(true)}>
                    <Upload size={15} /> Importar em Lote
                  </button>
                </div>
              </div>

              <div className="section-header">
                <h3 className="section-title" style={{ fontSize: '1.08rem' }}>
                  Minhas Palavras ({data.cards.length})
                </h3>
              </div>

              <div className="search-bar">
                <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
                  <Search
                    size={16}
                    style={{
                      position: 'absolute',
                      left: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    className="input"
                    style={{ paddingLeft: '2.2rem' }}
                    placeholder="Buscar palavra, tradução ou pronúncia..."
                    value={wordQuery}
                    onChange={(e) => setWordQuery(e.target.value)}
                  />
                </div>
                <select
                  className="select"
                  style={{ width: 'auto', minWidth: 165 }}
                  value={wordSort}
                  onChange={(e) => setWordSort(e.target.value as 'recent' | 'az' | 'za')}
                  aria-label="Ordenar palavras"
                >
                  <option value="recent">Mais recentes</option>
                  <option value="az">Ordem: A → Z</option>
                  <option value="za">Ordem: Z → A</option>
                </select>
              </div>

              {filteredWords.length === 0 ? (
                <div className="deck-card" style={{ textAlign: 'center', padding: '2.25rem 1.25rem', alignItems: 'center' }}>
                  <p className="deck-desc" style={{ maxWidth: 420 }}>
                    {data.cards.length === 0
                      ? 'Você ainda não salvou nenhuma palavra. Adicione sua primeira palavra em inglês acima!'
                      : 'Nenhuma palavra encontrada para essa busca.'}
                  </p>
                  {data.cards.length === 0 && (
                    <button className="btn btn-primary" onClick={() => setCardModal({ open: true, editing: null })}>
                      <Plus size={16} /> Adicionar Primeira Palavra
                    </button>
                  )}
                </div>
              ) : (
                <div className="cards-list">
                  {filteredWords.map((card) => (
                    <div key={card.id} className="card-row">
                      <div className="card-row-main">
                        <div className="card-row-front">{card.front}</div>
                        <div className="card-row-back">{card.back}</div>
                        {card.phonetic && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                            {card.phonetic}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <span className="pill">
                          {card.state === 'new'
                            ? 'Nova'
                            : card.state === 'review'
                              ? `${card.interval}d`
                              : 'Aprendendo'}
                        </span>
                        {isSpeechSupported() && (
                          <button
                            className="btn btn-sm btn-icon"
                            title="Ouvir pronúncia"
                            onClick={() => speakText(card.front, 'en-US')}
                          >
                            <Volume2 size={15} />
                          </button>
                        )}
                        <button
                          className="btn btn-sm btn-icon"
                          title="Editar palavra"
                          onClick={() => setCardModal({ open: true, editing: card })}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          className="btn btn-sm btn-icon"
                          title="Zerar progresso"
                          onClick={() => handleResetCard(card.id)}
                        >
                          <RotateCcw size={15} />
                        </button>
                        <button
                          className="btn btn-sm btn-icon btn-danger"
                          title="Excluir palavra"
                          onClick={() => handleDeleteCard(card.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="mobile-bottom-nav" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }} aria-label="Navegação mobile">
          <button
            type="button"
            className={`mobile-nav-btn ${isWordsSection ? 'active' : ''}`}
            onClick={() => setScreen({ name: 'home' })}
          >
            <BookOpen size={18} />
            Vocabulário
          </button>
          <button
            type="button"
            className={`mobile-nav-btn ${screen.name === 'music' ? 'active' : ''}`}
            onClick={() => setScreen({ name: 'music' })}
          >
            <Music size={18} />
            Music
          </button>
          <button
            type="button"
            className={`mobile-nav-btn ${screen.name === 'games' ? 'active' : ''}`}
            onClick={() => setScreen({ name: 'games' })}
          >
            <Gamepad2 size={18} />
            Jogos
          </button>
          <button
            type="button"
            className="mobile-nav-btn"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={18} />
            Config
          </button>
        </nav>
      </div>

      {cardModal.open && (
        <CardModal
          decks={effectiveDecks}
          cards={data.cards}
          defaultDeckId={primaryDeck.id}
          initial={cardModal.editing}
          geminiApiKey={data.settings.geminiApiKey ?? ''}
          onClose={() => setCardModal({ open: false, editing: null })}
          onSave={handleSaveCard}
        />
      )}

      {bulkImportOpen && (
        <BulkImportModal
          deckName="Minhas Palavras"
          onClose={() => setBulkImportOpen(false)}
          onImport={handleBulkImport}
        />
      )}

      {settingsOpen && (
        <SettingsBackupModal
          settings={data.settings}
          appData={data}
          onClose={() => setSettingsOpen(false)}
          onUpdateSettings={(next) => setData((prev) => ({ ...prev, settings: next }))}
          onImportJson={(imported) => setData(imported)}
          onResetAll={() => setData(createInitialAppData())}
        />
      )}

      {authModalOpen && <AuthModal onClose={() => setAuthModalOpen(false)} />}
    </div>
  );
}

export default App;

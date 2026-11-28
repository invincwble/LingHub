import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  BookOpen,
  Clapperboard,
  Cloud,
  Edit3,
  Flame,
  FolderOpen,
  Gamepad2,
  Layers,
  LogOut,
  Moon,
  Music,
  Play,
  Plus,
  Settings,
  Sun,
  Trash2,
  Trophy,
  User as UserIcon,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { DeckDetailView } from './components/DeckDetailView';
import { GamesHubView } from './components/GamesHubView';
import { BulkImportModal, CardModal, DeckModal, SettingsBackupModal } from './components/Modals';
import { MusicView } from './components/MusicView';
import { ShortsView } from './components/ShortsView';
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

type Screen =
  | { name: 'home' }
  | { name: 'deck'; deckId: string }
  | { name: 'study'; deckId: string }
  | { name: 'music' }
  | { name: 'shorts' }
  | { name: 'games' };

export function App() {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  const [deckModal, setDeckModal] = useState<{ open: boolean; editing: Deck | null }>({
    open: false,
    editing: null,
  });
  const [cardModal, setCardModal] = useState<{ open: boolean; editing: Card | null; deckId: string }>({
    open: false,
    editing: null,
    deckId: data.decks[0]?.id ?? '',
  });
  const [bulkImportDeckId, setBulkImportDeckId] = useState<string | null>(null);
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

  const totalDueAll = useMemo(
    () => data.decks.reduce((acc, d) => acc + getDeckDueCounts(data.cards, d.id).totalDue, 0),
    [data.decks, data.cards],
  );

  const activeDeck = useMemo(() => {
    if (screen.name !== 'deck' && screen.name !== 'study') return null;
    return data.decks.find((d) => d.id === screen.deckId) ?? null;
  }, [screen, data.decks]);

  const studyQueue = useMemo(() => {
    if (screen.name !== 'study' || !activeDeck) return [];
    const remainingNewToday = Math.max(0, activeDeck.newCardsPerDay - data.stats.todayNew);
    return getStudyQueue(data.cards, activeDeck.id, remainingNewToday);
  }, [screen, activeDeck, data.cards, data.stats.todayNew]);

  const handleRateCard = (card: Card, rating: ReviewRating) => {
    const updatedCard = scheduleCard(card, rating);
    const wasNew = card.state === 'new';

    setData((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => (c.id === card.id ? updatedCard : c)),
      stats: recordReviewInStats(prev.stats, wasNew),
    }));
  };

  const handleSaveDeck = (values: {
    name: string;
    description: string;
    language: string;
    newCardsPerDay: number;
  }) => {
    if (deckModal.editing) {
      const editingId = deckModal.editing.id;
      setData((prev) => ({
        ...prev,
        decks: prev.decks.map((d) => (d.id === editingId ? { ...d, ...values } : d)),
      }));
    } else {
      const newDeck: Deck = {
        id: `deck-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: values.name,
        description: values.description,
        language: values.language,
        nativeLanguage: 'pt-BR',
        newCardsPerDay: values.newCardsPerDay,
        reviewsPerDay: 100,
        createdAt: Date.now(),
      };
      setData((prev) => ({
        ...prev,
        decks: [...prev.decks, newDeck],
      }));
    }
    setDeckModal({ open: false, editing: null });
  };

  const handleDeleteDeck = (deckId: string) => {
    if (!window.confirm('Excluir este baralho e todos os seus cards?')) return;
    setData((prev) => ({
      ...prev,
      decks: prev.decks.filter((d) => d.id !== deckId),
      cards: prev.cards.filter((c) => c.deckId !== deckId),
    }));
    if ((screen.name === 'deck' || screen.name === 'study') && screen.deckId === deckId) {
      setScreen({ name: 'home' });
    }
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
        deckId: values.deckId,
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
        cards: [newCard, ...prev.cards],
      }));
    }
    setCardModal({ open: false, editing: null, deckId: values.deckId });
  };

  const handleBulkImport = (text: string) => {
    if (!bulkImportDeckId) return;
    const imported = parseBulkCardsText(text, bulkImportDeckId);
    if (imported.length > 0) {
      setData((prev) => {
        const existingSet = new Set(
          prev.cards
            .filter((c) => c.deckId === bulkImportDeckId)
            .map((c) => c.front.trim().toLowerCase()),
        );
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
          cards: [...uniqueNew, ...prev.cards],
        };
      });
    }
    setBulkImportDeckId(null);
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

  const handleSaveSongWordToDeck = (deckId: string, word: string) => {
    const clean = word.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const alreadyExists = data.cards.some(
      (c) => c.deckId === deckId && c.front.trim().toLowerCase() === key,
    );
    if (alreadyExists) {
      window.alert('Essa palavra já existe neste baralho.');
      return;
    }
    const newCard = createNewCard({
      id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      deckId,
      front: clean,
      back: '(Adicione a tradução)',
      tags: ['music'],
    });
    setData((prev) => ({
      ...prev,
      cards: [newCard, ...prev.cards],
    }));
  };

  const isDecksSection = screen.name === 'home' || screen.name === 'deck' || screen.name === 'study';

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
              className={`sidebar-link ${isDecksSection ? 'active' : ''}`}
              onClick={() => setScreen({ name: 'home' })}
            >
              <BookOpen size={17} />
              <span>Baralhos</span>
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
              className={`sidebar-link ${screen.name === 'shorts' ? 'active' : ''}`}
              onClick={() => setScreen({ name: 'shorts' })}
            >
              <Clapperboard size={17} />
              <span>Shorts</span>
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
            disabled={data.decks.length === 0}
            onClick={() =>
              setCardModal({
                open: true,
                editing: null,
                deckId: activeDeck?.id ?? data.decks[0]?.id ?? '',
              })
            }
          >
            <Plus size={15} /> Novo Card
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
              decks={data.decks}
              onAddSong={handleAddSong}
              onUpdateSong={handleUpdateSong}
              onDeleteSong={handleDeleteSong}
              onUpdateBestScore={handleUpdateSongScore}
              onSaveWordToDeck={handleSaveSongWordToDeck}
            />
          ) : screen.name === 'shorts' ? (
            <ShortsView
              youtubeApiKey={data.settings.youtubeApiKey ?? ''}
              decks={data.decks}
              onOpenSettings={() => setSettingsOpen(true)}
              onSaveWordToDeck={handleSaveSongWordToDeck}
            />
          ) : screen.name === 'games' ? (
            <GamesHubView
              decks={data.decks}
              cards={data.cards}
              records={data.gameRecords}
              onUpdateRecords={(updater) =>
                setData((prev) => ({
                  ...prev,
                  gameRecords: updater(prev.gameRecords),
                }))
              }
            />
          ) : screen.name === 'study' && activeDeck ? (
            <StudyView
              deck={activeDeck}
              deckCards={data.cards.filter((c) => c.deckId === activeDeck.id)}
              queue={studyQueue}
              settings={data.settings}
              onRateCard={handleRateCard}
              onEditCard={(card) => setCardModal({ open: true, editing: card, deckId: card.deckId })}
              onChangeStudyMode={(studyMode) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, studyMode },
                }))
              }
              onBack={() => setScreen({ name: 'home' })}
            />
          ) : screen.name === 'deck' && activeDeck ? (
            <DeckDetailView
              deck={activeDeck}
              cards={data.cards.filter((c) => c.deckId === activeDeck.id)}
              onBack={() => setScreen({ name: 'home' })}
              onStartStudy={() => setScreen({ name: 'study', deckId: activeDeck.id })}
              onAddCard={() => setCardModal({ open: true, editing: null, deckId: activeDeck.id })}
              onBulkImport={() => setBulkImportDeckId(activeDeck.id)}
              onEditCard={(card) => setCardModal({ open: true, editing: card, deckId: card.deckId })}
              onDeleteCard={handleDeleteCard}
              onResetCard={handleResetCard}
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
                    <div className="stat-value">{totalDueAll}</div>
                    <div className="stat-label">Pendentes agora</div>
                  </div>
                </div>
                <div className="stat-box">
                  <BookOpen size={24} color="var(--primary)" />
                  <div>
                    <div className="stat-value">{data.cards.length}</div>
                    <div className="stat-label">Total de cards</div>
                  </div>
                </div>
              </div>

              <div className="section-header">
                <h2 className="section-title">Seus Baralhos</h2>
                <button className="btn btn-primary btn-sm" onClick={() => setDeckModal({ open: true, editing: null })}>
                  <Plus size={16} /> Novo Baralho
                </button>
              </div>

              {data.decks.length === 0 ? (
                <div className="deck-card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', alignItems: 'center' }}>
                  <p className="deck-desc" style={{ maxWidth: 420 }}>
                    Você ainda não tem baralhos. Crie seu primeiro baralho de inglês ou de outro idioma para começar!
                  </p>
                  <button className="btn btn-primary" onClick={() => setDeckModal({ open: true, editing: null })}>
                    <Plus size={16} /> Criar Primeiro Baralho
                  </button>
                </div>
              ) : (
                <div className="decks-grid">
                  {data.decks.map((deck) => {
                    const counts = getDeckDueCounts(data.cards, deck.id);
                    return (
                      <div key={deck.id} className="deck-card">
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                            <h3 className="deck-title">{deck.name}</h3>
                            <div style={{ display: 'flex', gap: '0.25rem' }}>
                              <button
                                className="btn btn-sm btn-icon"
                                title="Editar baralho"
                                onClick={() => setDeckModal({ open: true, editing: deck })}
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                className="btn btn-sm btn-icon btn-danger"
                                title="Excluir baralho"
                                onClick={() => handleDeleteDeck(deck.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                          <p className="deck-desc">{deck.description || 'Sem descrição.'}</p>
                        </div>

                        <div className="due-pills">
                          <span className="pill pill-new">Novos: {counts.newCount}</span>
                          <span className="pill pill-learn">Aprendendo: {counts.learningCount}</span>
                          <span className="pill pill-review">Revisão: {counts.reviewCount}</span>
                        </div>

                        <div className="deck-actions">
                          <button
                            className="btn btn-primary"
                            style={{ flex: 1 }}
                            onClick={() => setScreen({ name: 'study', deckId: deck.id })}
                            disabled={counts.totalCards === 0}
                          >
                            <Play size={16} />{' '}
                            {counts.totalDue > 0
                              ? `Estudar (${counts.totalDue})`
                              : counts.totalCards > 0
                                ? 'Praticar / Jogos'
                                : 'Sem cards'}
                          </button>
                          <button className="btn" onClick={() => setScreen({ name: 'deck', deckId: deck.id })}>
                            <FolderOpen size={16} /> Cards ({counts.totalCards})
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="mobile-bottom-nav" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }} aria-label="Navegação mobile">
          <button
            type="button"
            className={`mobile-nav-btn ${isDecksSection ? 'active' : ''}`}
            onClick={() => setScreen({ name: 'home' })}
          >
            <BookOpen size={18} />
            Baralhos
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
            className={`mobile-nav-btn ${screen.name === 'shorts' ? 'active' : ''}`}
            onClick={() => setScreen({ name: 'shorts' })}
          >
            <Clapperboard size={18} />
            Shorts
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

      {deckModal.open && (
        <DeckModal
          initial={deckModal.editing}
          onClose={() => setDeckModal({ open: false, editing: null })}
          onSave={handleSaveDeck}
        />
      )}

      {cardModal.open && (
        <CardModal
          decks={data.decks}
          cards={data.cards}
          defaultDeckId={cardModal.deckId}
          initial={cardModal.editing}
          geminiApiKey={data.settings.geminiApiKey ?? ''}
          onClose={() => setCardModal({ open: false, editing: null, deckId: cardModal.deckId })}
          onSave={handleSaveCard}
        />
      )}

      {bulkImportDeckId && (
        <BulkImportModal
          deckName={data.decks.find((d) => d.id === bulkImportDeckId)?.name ?? 'Baralho'}
          onClose={() => setBulkImportDeckId(null)}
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

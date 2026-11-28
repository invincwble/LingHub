import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  FastForward,
  Flame,
  Keyboard,
  ListChecks,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { SongItem } from '../types/anki';
import {
  buildLyricBlanks,
  extractYouTubeId,
  fetchYouTubeMeta,
  formatLrcTimestamp,
  getYouTubeThumbnail,
  normalizeLyricWord,
  parseLyrics,
  searchSyncedLyrics,
  serializeLrcLines,
  type LrcSearchResult,
  type MusicDifficulty,
} from '../utils/lyrics';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number }) => void;
          };
        },
      ) => YTPlayerInstance;
      PlayerState?: {
        PLAYING: number;
        PAUSED: number;
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  getCurrentTime: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  destroy: () => void;
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const existing = document.getElementById('yt-iframe-api');
    if (!existing) {
      const tag = document.createElement('script');
      tag.id = 'yt-iframe-api';
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
  });

  return ytApiPromise;
}

interface SongModalProps {
  initial?: SongItem | null;
  onClose: () => void;
  onSave: (values: {
    youtubeId: string;
    title: string;
    artist: string;
    language: string;
    lyrics: string;
  }) => void;
}

function SongImportModal({ initial, onClose, onSave }: SongModalProps) {
  const [urlInput, setUrlInput] = useState(
    initial ? `https://www.youtube.com/watch?v=${initial.youtubeId}` : '',
  );
  const [title, setTitle] = useState(initial?.title ?? '');
  const [artist, setArtist] = useState(initial?.artist ?? '');
  const [language, setLanguage] = useState(initial?.language ?? 'en-US');
  const [lyrics, setLyrics] = useState(initial?.lyrics ?? '');

  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [searchingLyrics, setSearchingLyrics] = useState(false);
  const [lrcResults, setLrcResults] = useState<LrcSearchResult[]>([]);
  const [error, setError] = useState('');

  const detectedId = extractYouTubeId(urlInput);

  const handleFetchMeta = async () => {
    if (!detectedId) {
      setError('Cole um link válido do YouTube primeiro.');
      return;
    }
    setError('');
    setFetchingMeta(true);
    try {
      const meta = await fetchYouTubeMeta(detectedId);
      setTitle(meta.title);
      setArtist(meta.artist);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar informações do vídeo.');
    } finally {
      setFetchingMeta(false);
    }
  };

  const handleSearchLyrics = async () => {
    const query = [artist, title].filter(Boolean).join(' ').trim();
    if (!query) {
      setError('Informe o nome da música ou clique em "Detectar Título" primeiro.');
      return;
    }
    setError('');
    setSearchingLyrics(true);
    try {
      const results = await searchSyncedLyrics(query);
      setLrcResults(results);
      if (results.length === 0) {
        setError('Nenhuma letra encontrada automaticamente. Você pode colar a letra manualmente abaixo.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar letra.');
    } finally {
      setSearchingLyrics(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detectedId) {
      setError('Link do YouTube inválido.');
      return;
    }
    if (!title.trim() || !lyrics.trim()) {
      setError('Preencha o título e a letra da música.');
      return;
    }
    onSave({
      youtubeId: detectedId,
      title: title.trim(),
      artist: artist.trim(),
      language,
      lyrics: lyrics.trim(),
    });
  };

  return (
    <div className="modal-backdrop">
      <form className="modal" style={{ maxWidth: 620 }} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h3>{initial ? 'Editar Música' : 'Importar Música do YouTube'}</h3>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="form-field">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <label>Link do YouTube</label>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleFetchMeta}
              disabled={!detectedId || fetchingMeta}
            >
              <Sparkles size={14} /> {fetchingMeta ? 'Buscando...' : 'Detectar Título'}
            </button>
          </div>
          <input
            className="input"
            placeholder="https://www.youtube.com/watch?v=..."
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            required
          />
        </div>

        {detectedId && (
          <div className="music-preview-strip">
            <img src={getYouTubeThumbnail(detectedId)} alt="Preview" className="music-preview-thumb" />
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Vídeo detectado: <code>{detectedId}</code>
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
          <div className="form-field">
            <label>Título da Música</label>
            <input
              className="input"
              placeholder="Ex: Counting Stars"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="form-field">
            <label>Artista</label>
            <input
              className="input"
              placeholder="Ex: OneRepublic"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
            />
          </div>
        </div>

        <div className="form-field">
          <label>Idioma</label>
          <select className="select" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="en-US">Inglês</option>
            <option value="es-ES">Espanhol</option>
            <option value="fr-FR">Francês</option>
            <option value="de-DE">Alemão</option>
            <option value="it-IT">Italiano</option>
          </select>
        </div>

        <div className="form-field">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <label>Letra (Sincronizada LRC ou texto normal)</label>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleSearchLyrics}
              disabled={searchingLyrics}
            >
              <Search size={14} /> {searchingLyrics ? 'Buscando letra...' : 'Buscar Letra Sincronizada'}
            </button>
          </div>

          {lrcResults.length > 0 && (
            <div className="lrc-results-box">
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                Selecione uma letra encontrada:
              </div>
              {lrcResults.map((item) => {
                const hasSync = Boolean(item.syncedLyrics);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="lrc-result-item"
                    onClick={() => {
                      setLyrics(item.syncedLyrics || item.plainLyrics || '');
                      if (!title.trim()) setTitle(item.trackName);
                      if (!artist.trim()) setArtist(item.artistName);
                      setLrcResults([]);
                    }}
                  >
                    <div>
                      <strong>{item.trackName}</strong> · {item.artistName}
                    </div>
                    <span className={`pill ${hasSync ? 'pill-review' : ''}`}>
                      {hasSync ? 'Sincronizada' : 'Texto'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <textarea
            className="textarea"
            rows={7}
            placeholder={'[00:12.50] Lately I\'ve been, I\'ve been losing sleep\n[00:16.20] Dreaming about the things that we could be'}
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            required
          />
        </div>

        {error && <div style={{ color: 'var(--warning)', fontSize: '0.84rem' }}>{error}</div>}

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary">
            Salvar Música
          </button>
        </div>
      </form>
    </div>
  );
}

interface LyricsSyncEditorProps {
  song: SongItem;
  onCancel: () => void;
  onSaveLyrics: (lyrics: string) => void;
}

function LyricsSyncEditor({ song, onCancel, onSaveLyrics }: LyricsSyncEditorProps) {
  const [lines, setLines] = useState<Array<{ time: number | null; text: string }>>(() =>
    parseLyrics(song.lyrics).map((l) => ({ time: l.time, text: l.text })),
  );
  const [cursor, setCursor] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    loadYouTubeIframeAPI().then(() => {
      if (!active || !playerContainerRef.current || !window.YT?.Player) return;
      playerContainerRef.current.innerHTML = '';
      const mountEl = document.createElement('div');
      playerContainerRef.current.appendChild(mountEl);

      playerRef.current = new window.YT.Player(mountEl, {
        videoId: song.youtubeId,
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onStateChange: (ev) => {
            setIsPlaying(ev.data === 1);
          },
        },
      });
    });

    return () => {
      active = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
    };
  }, [song.youtubeId]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || typeof player.getCurrentTime !== 'function') return;
      setCurrentTime(player.getCurrentTime());
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    activeLineRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [cursor]);

  const stampCurrentLine = () => {
    if (cursor >= lines.length) return;
    const t = playerRef.current?.getCurrentTime?.() ?? currentTime;
    setLines((prev) => prev.map((l, idx) => (idx === cursor ? { ...l, time: Number(t.toFixed(2)) } : l)));
    setCursor((c) => Math.min(lines.length - 1, c + 1));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        stampCurrentLine();
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setCursor((c) => Math.max(0, c - 1));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setCursor((c) => Math.min(lines.length - 1, c + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const stampedCount = lines.filter((l) => l.time !== null).length;

  return (
    <div className="music-player-shell">
      <div className="study-header" style={{ flexWrap: 'wrap' }}>
        <button className="btn btn-sm" onClick={onCancel}>
          <ArrowLeft size={16} /> Voltar
        </button>
        <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Sincronizar Letra · {song.title}</div>
        <button
          className="btn btn-primary btn-sm"
          onClick={() => onSaveLyrics(serializeLrcLines(lines))}
        >
          <Check size={15} /> Salvar Sincronização
        </button>
      </div>

      <div className="music-stage-grid">
        <div className="music-video-column">
          <div className="yt-frame-wrap">
            <div ref={playerContainerRef} className="yt-frame-mount" />
          </div>

          <div className="music-hud-row">
            <div className="music-hud-pill">
              <span className="stat-label">Tempo Atual</span>
              <strong>{formatLrcTimestamp(currentTime)}</strong>
            </div>
            <div className="music-hud-pill">
              <span className="stat-label">Linha</span>
              <strong>
                {Math.min(cursor + 1, lines.length)}/{lines.length}
              </strong>
            </div>
            <div className="music-hud-pill">
              <span className="stat-label">Marcadas</span>
              <strong>
                {stampedCount}/{lines.length}
              </strong>
            </div>
          </div>

          <div className="music-controls-row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                const t = Math.max(0, (playerRef.current?.getCurrentTime?.() ?? 0) - 3);
                playerRef.current?.seekTo(t, true);
              }}
            >
              <RotateCcw size={14} /> -3s
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => (isPlaying ? playerRef.current?.pauseVideo() : playerRef.current?.playVideo())}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />} {isPlaying ? 'Pausar' : 'Tocar'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setLines((prev) => prev.map((l) => ({ ...l, time: null })))}
            >
              Limpar Tempos
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '0.9rem', fontSize: '0.98rem' }}
            onClick={stampCurrentLine}
          >
            <Clock size={17} /> Marcar Tempo Nesta Linha (Espaço)
          </button>
        </div>

        <div className="music-lyrics-column">
          <div className="stat-label">
            Dê Play no vídeo e aperte <strong>Espaço</strong> (ou clique no botão) exatamente quando cada linha começar a ser cantada:
          </div>

          <div className="sync-lines-list">
            {lines.map((line, idx) => {
              const isSelected = idx === cursor;
              return (
                <div
                  key={idx}
                  ref={isSelected ? activeLineRef : null}
                  className={`sync-line-row ${isSelected ? 'active' : ''}`}
                  onClick={() => setCursor(idx)}
                >
                  <button
                    type="button"
                    className={`pill ${line.time !== null ? 'pill-review' : ''}`}
                    style={{ border: 'none', cursor: 'pointer', flexShrink: 0 }}
                    title="Pular vídeo para este tempo"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCursor(idx);
                      if (line.time !== null) {
                        playerRef.current?.seekTo(line.time, true);
                        playerRef.current?.playVideo();
                      }
                    }}
                  >
                    {line.time !== null ? formatLrcTimestamp(line.time) : '--:--.--'}
                  </button>

                  <span className="sync-line-text">{line.text}</span>

                  {line.time !== null && (
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      title="Limpar tempo desta linha"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, time: null } : l)));
                      }}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

interface LingoClipPlayerProps {
  song: SongItem;
  onBack: () => void;
  onOpenSync: () => void;
  onUpdateBestScore: (songId: string, score: number) => void;
  onSaveWord: (word: string) => boolean;
}

function LingoClipPlayer({ song, onBack, onOpenSync, onUpdateBestScore, onSaveWord }: LingoClipPlayerProps) {
  const [difficulty, setDifficulty] = useState<MusicDifficulty>('medium');
  const [inputMode, setInputMode] = useState<'choice' | 'type'>('choice');
  const [autoPause, setAutoPause] = useState(true);
  const [roundSeed, setRoundSeed] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);

  const parsedLines = useMemo(() => parseLyrics(song.lyrics), [song.lyrics]);
  const hasTimestamps = useMemo(() => parsedLines.some((l) => l.time !== null), [parsedLines]);
  const challengeLines = useMemo(
    () => buildLyricBlanks(parsedLines, difficulty, roundSeed),
    [parsedLines, difficulty, roundSeed],
  );

  const allBlanks = useMemo(
    () =>
      challengeLines.flatMap((line) =>
        line.tokens
          .filter((t) => t.isBlank)
          .map((t) => ({
            lineIndex: line.index,
            lineTime: line.time,
            token: t,
          })),
      ),
    [challengeLines],
  );

  const [solvedMap, setSolvedMap] = useState<Record<string, 'correct' | 'skipped'>>({});
  const [typedWord, setTypedWord] = useState('');
  const [wrongFlash, setWrongFlash] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPausedWaiting, setIsPausedWaiting] = useState(false);
  const [savedToast, setSavedToast] = useState('');

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const autoPausedForIdRef = useRef<string | null>(null);

  const activeBlankEntry = useMemo(
    () => allBlanks.find((b) => !solvedMap[b.token.id]) ?? null,
    [allBlanks, solvedMap],
  );

  const activeLineIndex = useMemo(() => {
    if (hasTimestamps) {
      let idx = 0;
      for (let i = 0; i < challengeLines.length; i += 1) {
        const t = challengeLines[i].time;
        if (t !== null && t <= currentTime + 0.35) {
          idx = i;
        }
      }
      if (isPausedWaiting && activeBlankEntry) {
        return activeBlankEntry.lineIndex;
      }
      return idx;
    }
    return activeBlankEntry?.lineIndex ?? Math.max(0, challengeLines.length - 1);
  }, [hasTimestamps, challengeLines, currentTime, isPausedWaiting, activeBlankEntry]);

  // Mount YouTube IFrame Player
  useEffect(() => {
    let active = true;
    loadYouTubeIframeAPI().then(() => {
      if (!active || !playerContainerRef.current || !window.YT?.Player) return;
      playerContainerRef.current.innerHTML = '';
      const mountEl = document.createElement('div');
      playerContainerRef.current.appendChild(mountEl);

      playerRef.current = new window.YT.Player(mountEl, {
        videoId: song.youtubeId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onStateChange: (ev) => {
            setIsPlaying(ev.data === 1);
          },
        },
      });
    });

    return () => {
      active = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore destroy errors
      }
      playerRef.current = null;
    };
  }, [song.youtubeId]);

  // Poll video time & handle LingoClip auto-pause
  useEffect(() => {
    const id = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || typeof player.getCurrentTime !== 'function') return;
      const t = player.getCurrentTime();
      setCurrentTime(t);

      if (autoPause && hasTimestamps && isPlaying && activeBlankEntry) {
        const nextLine = challengeLines[activeBlankEntry.lineIndex + 1];
        const deadline = nextLine?.time ?? (activeBlankEntry.lineTime !== null ? activeBlankEntry.lineTime + 4.5 : null);
        if (
          deadline !== null &&
          t >= deadline + 3.0 &&
          autoPausedForIdRef.current !== activeBlankEntry.token.id
        ) {
          autoPausedForIdRef.current = activeBlankEntry.token.id;
          player.pauseVideo();
          player.seekTo(Math.max(0, t - 6), true);
          setIsPausedWaiting(true);
        }
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [autoPause, hasTimestamps, isPlaying, activeBlankEntry, challengeLines]);

  const resetRound = (nextDifficulty?: MusicDifficulty) => {
    if (nextDifficulty) setDifficulty(nextDifficulty);
    setRoundSeed(`${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    setSolvedMap({});
    setTypedWord('');
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setIsPausedWaiting(false);
    autoPausedForIdRef.current = null;
    playerRef.current?.seekTo(0, true);
  };

  const handleCorrectAnswer = (tokenId: string) => {
    const nextStreak = streak + 1;
    const nextScore = score + 100 + Math.min(nextStreak, 10) * 15;
    setSolvedMap((prev) => ({ ...prev, [tokenId]: 'correct' }));
    setScore(nextScore);
    setStreak(nextStreak);
    setBestStreak((b) => Math.max(b, nextStreak));
    setTypedWord('');
    setWrongFlash(false);

    if (nextScore > (song.bestScore ?? 0)) {
      onUpdateBestScore(song.id, nextScore);
    }

    if (isPausedWaiting) {
      setIsPausedWaiting(false);
      playerRef.current?.playVideo();
    }
  };

  const handleWrongAttempt = () => {
    setStreak(0);
    setWrongFlash(true);
    window.setTimeout(() => setWrongFlash(false), 380);
  };

  const handleChoicePick = (option: string) => {
    if (!activeBlankEntry) return;
    if (normalizeLyricWord(option) === activeBlankEntry.token.cleanWord) {
      handleCorrectAnswer(activeBlankEntry.token.id);
    } else {
      handleWrongAttempt();
    }
  };

  const handleSkip = () => {
    if (!activeBlankEntry) return;
    setSolvedMap((prev) => ({ ...prev, [activeBlankEntry.token.id]: 'skipped' }));
    setStreak(0);
    setTypedWord('');
    if (isPausedWaiting) {
      setIsPausedWaiting(false);
      playerRef.current?.playVideo();
    }
  };

  const handleRewind = () => {
    const player = playerRef.current;
    if (!player) return;
    const target = Math.max(0, player.getCurrentTime() - 3.5);
    player.seekTo(target, true);
    player.playVideo();
    setIsPausedWaiting(false);
  };

  // Keyboard shortcuts for choice mode (1-4)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!activeBlankEntry || inputMode !== 'choice') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx >= 0 && activeBlankEntry.token.options[idx]) {
        e.preventDefault();
        handleChoicePick(activeBlankEntry.token.options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const correctCount = Object.values(solvedMap).filter((v) => v === 'correct').length;
  const totalBlanks = allBlanks.length;
  const isFinished = totalBlanks > 0 && Object.keys(solvedMap).length >= totalBlanks;
  const accuracy = totalBlanks > 0 ? Math.round((correctCount / totalBlanks) * 100) : 0;

  const visibleLineIndexes = [
    activeLineIndex - 1,
    activeLineIndex,
    activeLineIndex + 1,
    activeLineIndex + 2,
    activeLineIndex + 3,
    activeLineIndex + 4,
  ].filter((i) => i >= 0 && i < challengeLines.length);

  return (
    <div className="music-player-shell">
      <div className="study-header" style={{ flexWrap: 'wrap' }}>
        <button className="btn btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Minhas Músicas
        </button>

        <div className="mode-toggle" role="group">
          {(['easy', 'medium', 'hard'] as MusicDifficulty[]).map((level) => (
            <button
              key={level}
              type="button"
              className={`mode-toggle-btn ${difficulty === level ? 'active' : ''}`}
              onClick={() => resetRound(level)}
            >
              {level === 'easy' ? 'Iniciante' : level === 'medium' ? 'Intermediário' : 'Avançado'}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={onOpenSync}>
            <Clock size={14} /> Sincronizar Letra
          </button>
          <div className="mode-toggle" role="group">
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
      </div>

      <div className="music-stage-grid">
        <div className="music-video-column">
          <div className="yt-frame-wrap">
            <div ref={playerContainerRef} className="yt-frame-mount" />
          </div>

          <div className="music-hud-row">
            <div className="music-hud-pill">
              <span className="stat-label">Pontos</span>
              <strong>{score}</strong>
            </div>
            <div className="music-hud-pill">
              <span className="stat-label">Combo</span>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <Flame size={14} color="var(--accent-learn)" /> {streak}x
              </strong>
            </div>
            <div className="music-hud-pill">
              <span className="stat-label">Lacunas</span>
              <strong>
                {Object.keys(solvedMap).length}/{totalBlanks}
              </strong>
            </div>
          </div>

          <div className="music-controls-row">
            <button type="button" className="btn btn-sm" onClick={handleRewind}>
              <RotateCcw size={14} /> -3.5s
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => (isPlaying ? playerRef.current?.pauseVideo() : playerRef.current?.playVideo())}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />} {isPlaying ? 'Pausar' : 'Tocar'}
            </button>
            <button type="button" className="btn btn-sm" onClick={handleSkip} disabled={!activeBlankEntry}>
              <FastForward size={14} /> Pular
            </button>
            {hasTimestamps && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: 'var(--text-muted)', cursor: 'pointer', marginLeft: 'auto' }}>
                <input type="checkbox" checked={autoPause} onChange={(e) => setAutoPause(e.target.checked)} />
                Auto-pausar (3s)
              </label>
            )}
          </div>
        </div>

        <div className="music-lyrics-column">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{song.title}</h3>
              <div className="stat-label">{song.artist || 'YouTube'}</div>
            </div>
            {isPausedWaiting && (
              <span className="pill pill-learn">Aguardando resposta...</span>
            )}
          </div>

          {isFinished ? (
            <div className="flashcard" style={{ minHeight: 240 }}>
              <CheckCircle2 size={48} color="var(--success)" />
              <h2 style={{ margin: 0 }}>Música concluída!</h2>
              <p className="deck-desc">
                Pontuação: <strong>{score}</strong> · Precisão: <strong>{accuracy}%</strong> · Melhor combo:{' '}
                <strong>{bestStreak}x</strong>
              </p>
              <button className="btn btn-primary" onClick={() => resetRound()}>
                <RotateCcw size={16} /> Jogar Novamente
              </button>
            </div>
          ) : (
            <>
              <div className={`lyrics-stage ${wrongFlash ? 'stage-shake-wrong' : ''}`}>
                {visibleLineIndexes.map((lineIdx) => {
                  const line = challengeLines[lineIdx];
                  const isCurrent = lineIdx === activeLineIndex;
                  return (
                    <div
                      key={line.index}
                      className={`lyric-line ${isCurrent ? 'active' : 'muted'}`}
                      onClick={() => {
                        if (line.time !== null) {
                          playerRef.current?.seekTo(line.time, true);
                          playerRef.current?.playVideo();
                          setIsPausedWaiting(false);
                        }
                      }}
                    >
                      {line.tokens.map((token) => {
                        if (!token.isBlank) {
                          return <span key={token.id}>{token.raw}</span>;
                        }
                        const status = solvedMap[token.id];
                        const isTarget = activeBlankEntry?.token.id === token.id;
                        if (status === 'correct') {
                          return (
                            <span key={token.id} className="lyric-blank solved">
                              {token.raw}
                            </span>
                          );
                        }
                        if (status === 'skipped') {
                          return (
                            <span key={token.id} className="lyric-blank skipped">
                              {token.raw}
                            </span>
                          );
                        }
                        return (
                          <span key={token.id} className={`lyric-blank ${isTarget ? 'target' : ''}`}>
                            {'•'.repeat(Math.max(4, Math.min(10, token.cleanWord.length)))}
                          </span>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {activeBlankEntry && (
                <div className="music-input-area">
                  {inputMode === 'choice' ? (
                    <div className="music-choice-grid">
                      {activeBlankEntry.token.options.map((opt, idx) => (
                        <button
                          key={opt}
                          type="button"
                          className="btn music-choice-btn"
                          onClick={() => handleChoicePick(opt)}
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
                        if (normalizeLyricWord(typedWord) === activeBlankEntry.token.cleanWord) {
                          handleCorrectAnswer(activeBlankEntry.token.id);
                        } else {
                          handleWrongAttempt();
                        }
                      }}
                    >
                      <input
                        className="input typing-input"
                        autoFocus
                        placeholder="Digite a palavra que falta..."
                        value={typedWord}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTypedWord(val);
                          if (normalizeLyricWord(val) === activeBlankEntry.token.cleanWord) {
                            handleCorrectAnswer(activeBlankEntry.token.id);
                          }
                        }}
                      />
                    </form>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        const clean = activeBlankEntry.token.raw.replace(/^[^A-Za-zÀ-ÿ0-9']+|[^A-Za-zÀ-ÿ0-9']+$/g, '');
                        const added = onSaveWord(clean);
                        setSavedToast(added ? `"${clean}" salvo em Minhas Palavras!` : `"${clean}" já está salva!`);
                        window.setTimeout(() => setSavedToast(''), 2500);
                      }}
                    >
                      <Plus size={14} /> Salvar palavra
                    </button>
                    {savedToast && <span style={{ fontSize: '0.8rem', color: 'var(--accent-review)' }}>{savedToast}</span>}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface MusicViewProps {
  songs: SongItem[];
  onAddSong: (song: Omit<SongItem, 'id' | 'createdAt'>) => void;
  onUpdateSong: (songId: string, values: Omit<SongItem, 'id' | 'createdAt'>) => void;
  onDeleteSong: (songId: string) => void;
  onUpdateBestScore: (songId: string, score: number) => void;
  onSaveWord: (word: string) => boolean;
}

export function MusicView({
  songs,
  onAddSong,
  onUpdateSong,
  onDeleteSong,
  onUpdateBestScore,
  onSaveWord,
}: MusicViewProps) {
  const [activeSongId, setActiveSongId] = useState<string | null>(null);
  const [syncingSongId, setSyncingSongId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<{ open: boolean; editing: SongItem | null }>({
    open: false,
    editing: null,
  });

  const syncingSong = songs.find((s) => s.id === syncingSongId) ?? null;
  const activeSong = songs.find((s) => s.id === activeSongId) ?? null;

  if (syncingSong) {
    return (
      <LyricsSyncEditor
        song={syncingSong}
        onCancel={() => setSyncingSongId(null)}
        onSaveLyrics={(lyrics) => {
          onUpdateSong(syncingSong.id, {
            youtubeId: syncingSong.youtubeId,
            title: syncingSong.title,
            artist: syncingSong.artist,
            language: syncingSong.language,
            lyrics,
          });
          setSyncingSongId(null);
          setActiveSongId(syncingSong.id);
        }}
      />
    );
  }

  if (activeSong) {
    return (
      <LingoClipPlayer
        song={activeSong}
        onBack={() => setActiveSongId(null)}
        onOpenSync={() => setSyncingSongId(activeSong.id)}
        onUpdateBestScore={onUpdateBestScore}
        onSaveWord={onSaveWord}
      />
    );
  }

  return (
    <div>
      <div className="section-header">
        <div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Music size={22} /> Music · LingoClip
          </h2>
          <div className="stat-label">
            Importe qualquer música do YouTube, sincronize a letra e complete as lacunas ouvindo.
          </div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setModalState({ open: true, editing: null })}>
          <Plus size={16} /> Importar Música
        </button>
      </div>

      {songs.length === 0 ? (
        <div className="deck-card" style={{ textAlign: 'center', padding: '3rem 1.25rem', alignItems: 'center' }}>
          <Music size={42} color="var(--text-muted)" />
          <h3 style={{ margin: 0 }}>Nenhuma música importada ainda</h3>
          <p className="deck-desc" style={{ maxWidth: 440 }}>
            Cole um link do YouTube e busque a letra sincronizada em 1 clique para treinar inglês com músicas no estilo LingoClip.
          </p>
          <button className="btn btn-primary" onClick={() => setModalState({ open: true, editing: null })}>
            <Plus size={16} /> Importar Primeira Música
          </button>
        </div>
      ) : (
        <div className="music-grid">
          {songs.map((song) => {
            const hasSync = parseLyrics(song.lyrics).some((l) => l.time !== null);
            return (
              <div key={song.id} className="music-card">
                <div className="music-card-thumb-wrap" onClick={() => setActiveSongId(song.id)}>
                  <img src={getYouTubeThumbnail(song.youtubeId)} alt={song.title} className="music-card-thumb" />
                  <div className="music-play-overlay">
                    <Play size={22} />
                  </div>
                </div>

                <div className="music-card-body">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.4rem' }}>
                    <div style={{ minWidth: 0 }}>
                      <h3 className="deck-title" style={{ fontSize: '1rem' }}>
                        {song.title}
                      </h3>
                      <div className="stat-label">{song.artist || 'YouTube'}</div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                      <button
                        className="btn btn-sm btn-icon"
                        title="Sincronizar letra manualmente"
                        onClick={() => setSyncingSongId(song.id)}
                      >
                        <Clock size={14} />
                      </button>
                      <button
                        className="btn btn-sm btn-icon"
                        title="Editar música"
                        onClick={() => setModalState({ open: true, editing: song })}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        className="btn btn-sm btn-icon btn-danger"
                        title="Excluir música"
                        onClick={() => {
                          if (window.confirm(`Excluir "${song.title}"?`)) {
                            onDeleteSong(song.id);
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="due-pills">
                    <span className={`pill ${hasSync ? 'pill-review' : ''}`}>
                      {hasSync ? 'Letra Sincronizada' : 'Letra Manual'}
                    </span>
                    {song.bestScore ? <span className="pill">Recorde: {song.bestScore}</span> : null}
                  </div>

                  <button className="btn btn-primary" onClick={() => setActiveSongId(song.id)}>
                    <Play size={15} /> Jogar Música
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalState.open && (
        <SongImportModal
          initial={modalState.editing}
          onClose={() => setModalState({ open: false, editing: null })}
          onSave={(values) => {
            if (modalState.editing) {
              onUpdateSong(modalState.editing.id, values);
            } else {
              onAddSong(values);
            }
            setModalState({ open: false, editing: null });
          }}
        />
      )}
    </div>
  );
}

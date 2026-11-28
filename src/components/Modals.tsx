import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Download, ExternalLink, Languages, RefreshCw, Sparkles, Upload, X } from 'lucide-react';
import type { AppData, AppSettings, Card, Deck } from '../types/anki';
import { checkLatestApkRelease, CURRENT_APP_TAG, isNewerRelease, type ApkReleaseInfo } from '../utils/appUpdate';
import { translateWithGemini } from '../utils/gemini';
import { getGoogleTranslateUrl, translateWithGoogle } from '../utils/translate';

interface DeckModalProps {
  initial?: Deck | null;
  onClose: () => void;
  onSave: (values: { name: string; description: string; language: string; newCardsPerDay: number }) => void;
  onDelete?: () => void;
}

export function DeckModal({ initial, onClose, onSave, onDelete }: DeckModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [language, setLanguage] = useState(initial?.language ?? 'en-US');
  const [newCardsPerDay, setNewCardsPerDay] = useState(initial?.newCardsPerDay ?? 20);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      description: description.trim(),
      language,
      newCardsPerDay: Math.max(1, Number(newCardsPerDay) || 20),
    });
  };

  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h3>{initial ? 'Editar Baralho' : 'Novo Baralho'}</h3>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="form-field">
          <label>Nome do Baralho</label>
          <input
            className="input"
            placeholder="Ex: Inglês para Viagens"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="form-field">
          <label>Descrição</label>
          <textarea
            className="textarea"
            rows={2}
            placeholder="O que você vai praticar neste baralho?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label>Idioma do Áudio (Frente do Card)</label>
          <select className="select" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="en-US">Inglês (EUA)</option>
            <option value="en-GB">Inglês (Reino Unido)</option>
            <option value="es-ES">Espanhol</option>
            <option value="fr-FR">Francês</option>
            <option value="de-DE">Alemão</option>
            <option value="it-IT">Italiano</option>
            <option value="ja-JP">Japonês</option>
          </select>
        </div>

        <div className="form-field">
          <label>Limite de novos cards por dia</label>
          <input
            className="input"
            type="number"
            min={1}
            max={200}
            value={newCardsPerDay}
            onChange={(e) => setNewCardsPerDay(Number(e.target.value))}
          />
        </div>

        <div className="modal-footer" style={{ justifyContent: onDelete ? 'space-between' : 'flex-end' }}>
          {onDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              Excluir Baralho
            </button>
          )}
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary">
              Salvar Baralho
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

interface CardModalProps {
  decks: Deck[];
  cards: Card[];
  defaultDeckId: string;
  initial?: Card | null;
  geminiApiKey: string;
  onClose: () => void;
  onSave: (values: {
    deckId: string;
    front: string;
    back: string;
    phonetic: string;
    example: string;
    exampleTranslation: string;
    notes: string;
    tags: string[];
  }) => void;
}

export function CardModal({
  decks,
  cards,
  defaultDeckId,
  initial,
  geminiApiKey,
  onClose,
  onSave,
}: CardModalProps) {
  const [deckId, setDeckId] = useState(initial?.deckId ?? defaultDeckId);
  const [front, setFront] = useState(initial?.front ?? '');
  const [back, setBack] = useState(initial?.back ?? '');
  const [phonetic, setPhonetic] = useState(initial?.phonetic ?? '');
  const [aiFillTranslation, setAiFillTranslation] = useState(true);
  const [aiFillPhonetic, setAiFillPhonetic] = useState(true);
  const [translating, setTranslating] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [translateError, setTranslateError] = useState('');
  const [duplicateError, setDuplicateError] = useState('');

  const selectedDeck = decks.find((d) => d.id === deckId);
  const sourceLang = selectedDeck?.language ?? 'en-US';
  const targetLang = selectedDeck?.nativeLanguage ?? 'pt-BR';

  const handleGoogleTranslate = async () => {
    if (!front.trim()) {
      setTranslateError('Digite a palavra ou frase na Frente primeiro.');
      return;
    }
    setTranslateError('');
    setTranslating(true);
    try {
      const result = await translateWithGoogle(front, sourceLang, targetLang);
      setBack(result);
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Erro ao consultar o Google Tradutor.');
    } finally {
      setTranslating(false);
    }
  };

  const handleGeminiTranslate = async () => {
    if (!front.trim()) {
      setTranslateError('Digite a palavra ou frase na Frente primeiro.');
      return;
    }
    if (!geminiApiKey.trim()) {
      setTranslateError('Configure sua chave API do Gemini nas Configurações (ícone de engrenagem).');
      return;
    }
    if (!aiFillTranslation && !aiFillPhonetic) {
      setTranslateError('Selecione pelo menos Tradução ou Fonética para a IA preencher.');
      return;
    }
    setTranslateError('');
    setAiLoading(true);
    try {
      const result = await translateWithGemini(geminiApiKey, front, sourceLang, targetLang);
      if (aiFillTranslation && result.translation) {
        setBack(result.translation);
      }
      if (aiFillPhonetic && result.phonetic) {
        setPhonetic(result.phonetic);
      }
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Erro ao consultar a API do Gemini.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFront = front.trim();
    const cleanBack = back.trim();
    if (!cleanFront || !cleanBack) return;

    const normalized = cleanFront.toLowerCase();
    const isDuplicate = cards.some(
      (c) => c.deckId === deckId && c.id !== initial?.id && c.front.trim().toLowerCase() === normalized,
    );
    if (isDuplicate) {
      setDuplicateError('Essa palavra/frase já existe neste baralho.');
      return;
    }
    setDuplicateError('');

    onSave({
      deckId,
      front: cleanFront,
      back: cleanBack,
      phonetic: phonetic.trim(),
      example: initial?.example ?? '',
      exampleTranslation: initial?.exampleTranslation ?? '',
      notes: initial?.notes ?? '',
      tags: initial?.tags ?? [],
    });
  };

  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h3>{initial ? 'Editar Card' : 'Novo Card'}</h3>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="form-field">
          <label>Baralho</label>
          <select className="select" value={deckId} onChange={(e) => setDeckId(e.target.value)}>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <label>Frente (Palavra ou frase no idioma de estudo)</label>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleGoogleTranslate}
                disabled={translating || aiLoading || !front.trim()}
                title="Traduzir usando o Google Tradutor"
              >
                <Languages size={14} /> {translating ? 'Traduzindo...' : 'Google Tradutor'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleGeminiTranslate}
                disabled={aiLoading || translating || !front.trim()}
                title="Gerar tradução e/ou fonética com sua chave do Gemini"
              >
                <Sparkles size={14} /> {aiLoading ? 'Gerando...' : 'IA'}
              </button>
              <a
                className="btn btn-sm"
                href={getGoogleTranslateUrl(front, sourceLang, targetLang)}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir no site oficial do Google Tradutor"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={14} />
              </a>
            </div>
          </div>
          <input
            className="input"
            placeholder="Ex: Look forward to"
            value={front}
            onChange={(e) => {
              setFront(e.target.value);
              if (duplicateError) setDuplicateError('');
            }}
            required
          />
          {duplicateError && <span style={{ fontSize: '0.82rem', color: 'var(--danger)' }}>{duplicateError}</span>}
          <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={aiFillTranslation}
                onChange={(e) => setAiFillTranslation(e.target.checked)}
              />
              IA preenche Tradução
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={aiFillPhonetic}
                onChange={(e) => setAiFillPhonetic(e.target.checked)}
              />
              IA preenche Pronúncia
            </label>
          </div>
          {translateError && <span style={{ fontSize: '0.8rem', color: 'var(--warning)' }}>{translateError}</span>}
        </div>

        <div className="form-field">
          <label>Verso (Tradução / Significado)</label>
          <input
            className="input"
            placeholder="Ex: Estar ansioso por / Aguardar com expectativa"
            value={back}
            onChange={(e) => setBack(e.target.value)}
            required
          />
        </div>

        <div className="form-field">
          <label>Pronúncia (opcional)</label>
          <input
            className="input"
            placeholder="Ex: lúk fór-uard tu"
            value={phonetic}
            onChange={(e) => setPhonetic(e.target.value)}
          />
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary">
            Salvar Card
          </button>
        </div>
      </form>
    </div>
  );
}

interface BulkImportModalProps {
  deckName: string;
  onClose: () => void;
  onImport: (text: string) => void;
}

export function BulkImportModal({ deckName, onClose, onImport }: BulkImportModalProps) {
  const [text, setText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onImport(text);
  };

  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h3>Importar Cards em Lote</h3>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <p className="deck-desc">
          Adicione vários cards de uma vez em <strong>{deckName}</strong>. Use 1 linha por card, separando com{' '}
          <code>;</code>, vírgula ou TAB (formato Anki):
          <br />
          <code>frente ; verso ; exemplo (opcional)</code>
        </p>

        <textarea
          className="textarea"
          rows={8}
          placeholder={'Good morning ; Bom dia ; Good morning, everyone!\nActually ; Na verdade ; Actually, I agree with you.'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          required
        />

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary">
            Importar Cards
          </button>
        </div>
      </form>
    </div>
  );
}

interface SettingsBackupModalProps {
  settings: AppSettings;
  appData: AppData;
  onClose: () => void;
  onUpdateSettings: (next: AppSettings) => void;
  onImportJson: (data: AppData) => void;
  onResetAll: () => void;
}

export function SettingsBackupModal({
  settings,
  appData,
  onClose,
  onUpdateSettings,
  onImportJson,
  onResetAll,
}: SettingsBackupModalProps) {
  const [importError, setImportError] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<ApkReleaseInfo | null>(null);
  const [updateError, setUpdateError] = useState('');
  const isNativeApp = Capacitor.isNativePlatform();

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateError('');
    try {
      const info = await checkLatestApkRelease();
      setUpdateInfo(info);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Erro ao buscar atualização.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(appData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `linghub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = JSON.parse(content) as AppData;
      if (!Array.isArray(parsed.decks) || !Array.isArray(parsed.cards)) {
        setImportError('Arquivo JSON inválido para o LingHub.');
        return;
      }
      onImportJson(parsed);
      onClose();
    } catch {
      setImportError('Não foi possível ler o arquivo selecionado.');
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="modal-header">
          <h3>Configurações e Backup</h3>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
          <span>Reproduzir áudio automaticamente ao abrir card</span>
          <input
            type="checkbox"
            checked={settings.autoPlayAudio}
            onChange={(e) => onUpdateSettings({ ...settings, autoPlayAudio: e.target.checked })}
          />
        </label>

        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
          <span>Mostrar transcrição fonética</span>
          <input
            type="checkbox"
            checked={settings.showPhonetic}
            onChange={(e) => onUpdateSettings({ ...settings, showPhonetic: e.target.checked })}
          />
        </label>

        <div className="form-field">
          <label>Chave API do YouTube (opcional — para feed infinito de Shorts)</label>
          <input
            className="input"
            type="password"
            placeholder="Cole sua chave da YouTube Data API v3"
            value={settings.youtubeApiKey ?? ''}
            onChange={(e) => onUpdateSettings({ ...settings, youtubeApiKey: e.target.value })}
          />
        </div>

        <div className="form-field">
          <label>Chave API do Gemini (para tradução e fonética por IA)</label>
          <input
            className="input"
            type="password"
            placeholder="Cole sua chave AIza... do Google AI Studio"
            value={settings.geminiApiKey ?? ''}
            onChange={(e) => onUpdateSettings({ ...settings, geminiApiKey: e.target.value })}
          />
        </div>

        <div className="flashcard-divider" />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <strong style={{ fontSize: '0.92rem' }}>Sincronizar / Backup (PC ↔ Android)</strong>
          <p className="deck-desc">
            Exporte seus baralhos, cards e histórico de revisões para um arquivo JSON e importe no outro dispositivo.
          </p>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={handleExport}>
              <Download size={16} /> Exportar Backup (.json)
            </button>
            <label className="btn" style={{ cursor: 'pointer' }}>
              <Upload size={16} /> Importar Backup
              <input type="file" accept=".json,application/json" hidden onChange={handleFileChange} />
            </label>
          </div>
          {importError && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{importError}</div>}
        </div>

        <div className="flashcard-divider" />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.92rem' }}>Atualizar App (Android APK)</strong>
            {CURRENT_APP_TAG !== 'dev' && <span className="stat-label">{CURRENT_APP_TAG}</span>}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn btn-sm" onClick={handleCheckUpdate} disabled={checkingUpdate}>
              <RefreshCw size={14} /> {checkingUpdate ? 'Verificando...' : 'Verificar Atualização'}
            </button>
            {updateInfo && isNewerRelease(updateInfo.tagName, CURRENT_APP_TAG) && (
              <a
                className="btn btn-primary btn-sm"
                href={updateInfo.apkUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ textDecoration: 'none' }}
              >
                <Download size={14} /> Baixar {updateInfo.tagName} (.apk)
              </a>
            )}
          </div>
          {updateInfo && !isNewerRelease(updateInfo.tagName, CURRENT_APP_TAG) && (
            <span style={{ fontSize: '0.84rem', color: 'var(--accent-review)', fontWeight: 600 }}>
              Você já está na última versão ({CURRENT_APP_TAG})!
            </span>
          )}
          {updateError && <span style={{ fontSize: '0.82rem', color: 'var(--warning)' }}>{updateError}</span>}
        </div>

        {!isNativeApp && (
          <>
            <div className="flashcard-divider" />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="deck-desc">Apagar todos os baralhos e dados locais</span>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => {
                  if (window.confirm('Tem certeza que deseja apagar todos os dados locais? Isso apagará seus baralhos atuais.')) {
                    onResetAll();
                    onClose();
                  }
                }}
              >
                Resetar Tudo
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { LogIn, UserPlus, X } from 'lucide-react';
import { auth } from '../firebase/config';

interface AuthModalProps {
  onClose: () => void;
}

function getFriendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Tente entrar na sua conta.';
    case 'auth/invalid-email':
      return 'Formato de e-mail inválido.';
    case 'auth/weak-password':
      return 'A senha precisa ter pelo menos 6 caracteres.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas. Aguarde alguns instantes e tente novamente.';
    default:
      return 'Não foi possível concluir a autenticação. Verifique sua conexão e tente novamente.';
  }
}

export function AuthModal({ onClose }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      onClose();
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setError('Digite seu e-mail acima para receber o link de redefinição.');
      return;
    }
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo('E-mail de redefinição de senha enviado! Verifique sua caixa de entrada.');
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h3>{mode === 'register' ? 'Criar Conta no LingHub' : 'Entrar na Conta'}</h3>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="mode-toggle" style={{ width: '100%' }}>
          <button
            type="button"
            className={`mode-toggle-btn ${mode === 'register' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => {
              setMode('register');
              setError('');
              setInfo('');
            }}
          >
            <UserPlus size={14} /> Criar Conta
          </button>
          <button
            type="button"
            className={`mode-toggle-btn ${mode === 'login' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => {
              setMode('login');
              setError('');
              setInfo('');
            }}
          >
            <LogIn size={14} /> Entrar
          </button>
        </div>

        {mode === 'register' && (
          <div className="form-field">
            <label>Nome</label>
            <input
              className="input"
              placeholder="Seu nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
        )}

        <div className="form-field">
          <label>E-mail</label>
          <input
            className="input"
            type="email"
            placeholder="voce@exemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="form-field">
          <label>Senha</label>
          <input
            className="input"
            type="password"
            placeholder="Mínimo 6 caracteres"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {error && <div style={{ color: 'var(--danger)', fontSize: '0.86rem' }}>{error}</div>}
        {info && <div style={{ color: 'var(--accent-review)', fontSize: '0.86rem' }}>{info}</div>}

        <div className="modal-footer" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          {mode === 'login' ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={handlePasswordReset}
              disabled={loading}
            >
              Esqueci a senha
            </button>
          ) : (
            <span />
          )}
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Aguarde...' : mode === 'register' ? 'Criar Conta' : 'Entrar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

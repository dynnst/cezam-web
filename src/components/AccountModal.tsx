import React, { useState } from 'react';
import { LogIn, LogOut, ShieldCheck, UserPlus, X } from 'lucide-react';
import { ADMIN_EMAIL } from '../config/authConfig';
import { type SupportedLang, tr, trValue } from '../i18n/translations';
import {
  loginFirebaseWithEmail,
  loginFirebaseWithGoogle,
  logoutFirebase,
  registerFirebaseWithEmail,
} from '../services/firebaseAuthService';
import type { LocalUserRecord } from '../types/cezam';

interface AccountModalProps {
  lang: SupportedLang;
  currentUser: LocalUserRecord | null;
  onUserChanged: (user: LocalUserRecord | null) => void;
  onClose: () => void;
  onOpenPlans: () => void;
  onNotify: (msg: string) => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
    return 'E-posta veya şifre hatalı.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'Bu e-posta adresi zaten kayıtlı.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Şifre en az 6 karakter olmalıdır.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Google giriş penceresi kapatıldı.';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    return 'Bu alan adı Firebase Yetkili Alan Adları listesinde tanımlı değil.';
  }
  return msg;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  lang,
  currentUser,
  onUserChanged,
  onClose,
  onOpenPlans,
  onNotify,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'admin' || currentUser?.planCode === 'admin';
  const remaining =
    currentUser && currentUser.dailyLimit > 0
      ? Math.max(0, currentUser.dailyLimit - currentUser.usedToday)
      : 0;

  const handleGoogleLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      const user = await loginFirebaseWithGoogle();
      onUserChanged(user);
      onNotify(trValue(lang, 'msg_login_success', `${user.email} (${user.planName})`));
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError(tr(lang, 'msg_credentials'));
      return;
    }
    setBusy(true);
    try {
      const user =
        mode === 'login'
          ? await loginFirebaseWithEmail(email, password)
          : await registerFirebaseWithEmail(email, password);
      onUserChanged(user);
      onNotify(trValue(lang, 'msg_login_success', `${user.email} (${user.planName})`));
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logoutFirebase();
      onUserChanged(null);
      onNotify(tr(lang, 'msg_logout'));
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{tr(lang, 'account')}</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {currentUser ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                {currentUser.picture && (
                  <img
                    src={currentUser.picture}
                    alt={currentUser.name || currentUser.email}
                    style={{ width: 46, height: 46, borderRadius: '50%', border: '1px solid #dce4f0' }}
                  />
                )}
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>
                    {currentUser.name || currentUser.email}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#5a697d' }}>{currentUser.email}</div>
                </div>
              </div>

              <div className="result-row">
                <span className="result-label">{tr(lang, 'signed_in')}</span>
                <span className="result-value">{currentUser.email}</span>
              </div>
              <div className="result-row">
                <span className="result-label">{tr(lang, 'role')}</span>
                <span className="result-value">
                  <span className={`badge ${isAdmin ? 'badge-danger' : 'badge-blue'}`}>
                    {isAdmin ? tr(lang, 'admin') : tr(lang, 'user')}
                  </span>
                </span>
              </div>
              <div className="result-row">
                <span className="result-label">{tr(lang, 'plan')}</span>
                <span className="result-value">{currentUser.planName}</span>
              </div>
              <div className="result-row">
                <span className="result-label">Abonelik Bitiş</span>
                <span className="result-value">{currentUser.subscriptionExpiresAtIso.slice(0, 10)}</span>
              </div>

              {isAdmin ? (
                <div className="result-row">
                  <span className="result-label">{tr(lang, 'daily_unlimited')}</span>
                  <span className="result-value">∞</span>
                </div>
              ) : (
                <>
                  <div className="result-row">
                    <span className="result-label">
                      {trValue(lang, 'daily_limit', currentUser.dailyLimit)}
                    </span>
                    <span className="result-value">{currentUser.dailyLimit}</span>
                  </div>
                  <div className="result-row">
                    <span className="result-label">
                      {trValue(lang, 'used_today', currentUser.usedToday)}
                    </span>
                    <span className="result-value">{currentUser.usedToday}</span>
                  </div>
                  <div className="result-row highlight">
                    <span className="result-label">
                      {trValue(lang, 'remaining', remaining)}
                    </span>
                    <span className="result-value">{remaining}</span>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="btn btn-secondary"
                style={{
                  width: '100%',
                  padding: '11px 16px',
                  marginBottom: 14,
                  background: '#fff',
                  borderColor: '#cbd5e1',
                  fontSize: 14.5,
                  justifyContent: 'center',
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                {busy ? 'Bağlanıyor...' : 'Google (Gmail) ile Giriş Yap'}
              </button>

              <div className="tabs">
                <button
                  type="button"
                  className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                >
                  <LogIn size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {tr(lang, 'login')}
                </button>
                <button
                  type="button"
                  className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                >
                  <UserPlus size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Kayıt Ol
                </button>
              </div>

              {error && <div className="error-banner">{error}</div>}

              <form onSubmit={handleEmailSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="field">
                  <label>{tr(lang, 'email')}</label>
                  <input
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="adiniz@gmail.com"
                  />
                </div>
                <div className="field">
                  <label>{tr(lang, 'password')}</label>
                  <input
                    type="password"
                    className="input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="En az 6 karakter"
                  />
                </div>
                <button type="submit" disabled={busy} className="btn btn-primary">
                  {mode === 'login' ? tr(lang, 'login') : 'Hesap Oluştur'}
                </button>
              </form>

              <div style={{ fontSize: 12, color: '#5a697d', display: 'flex', gap: 6, alignItems: 'center', marginTop: 10 }}>
                <ShieldCheck size={14} style={{ color: '#0a7cff', flexShrink: 0 }} />
                <span>
                  Admin hesabı (<code>{ADMIN_EMAIL}</code>) Google ile Giriş yaptığında sınırsız yetkiyle açılır.
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onClose();
              onOpenPlans();
            }}
          >
            {tr(lang, 'plans')}
          </button>
          {currentUser && (
            <button
              type="button"
              disabled={busy}
              className="btn btn-danger-outline"
              onClick={handleLogout}
            >
              <LogOut size={15} />
              {tr(lang, 'logout')}
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {tr(lang, 'close')}
          </button>
        </div>
      </div>
    </div>
  );
};

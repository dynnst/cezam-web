import React, { useEffect, useRef, useState } from 'react';
import { Info, KeyRound, LogIn, LogOut, ShieldCheck, UserPlus, X } from 'lucide-react';
import { ADMIN_EMAIL, getGoogleClientId } from '../config/authConfig';
import { type SupportedLang, tr, trValue } from '../i18n/translations';
import {
  loadGoogleIdentityScript,
  parseAndVerifyGoogleIdToken,
} from '../services/googleAuthService';
import {
  loginUser,
  loginWithGoogleProfile,
  logoutUser,
  redeemActivationCode,
  registerUser,
} from '../services/quotaAuthService';
import type { LocalUserRecord } from '../types/cezam';

interface AccountModalProps {
  lang: SupportedLang;
  currentUser: LocalUserRecord | null;
  onUserChanged: (user: LocalUserRecord | null) => void;
  onClose: () => void;
  onOpenPlans: () => void;
  onNotify: (msg: string) => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  lang,
  currentUser,
  onUserChanged,
  onClose,
  onOpenPlans,
  onNotify,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'activate'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [googleStatus, setGoogleStatus] = useState<'idle' | 'ready' | 'unconfigured' | 'error'>(
    'idle'
  );
  const googleBtnRef = useRef<HTMLDivElement>(null);

  const clientId = getGoogleClientId();
  const isAdmin = currentUser?.role === 'admin' || currentUser?.planCode === 'admin';
  const remaining =
    currentUser && currentUser.dailyLimit > 0
      ? Math.max(0, currentUser.dailyLimit - currentUser.usedToday)
      : 0;

  useEffect(() => {
    if (currentUser) return;
    if (!clientId) {
      setGoogleStatus('unconfigured');
      return;
    }

    let cancelled = false;
    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !googleBtnRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (resp) => {
            try {
              if (!resp.credential) {
                setError('Google kimlik doğrulaması tamamlanamadı.');
                return;
              }
              const profile = parseAndVerifyGoogleIdToken(resp.credential, clientId);
              const signedIn = loginWithGoogleProfile(profile);
              onUserChanged(signedIn);
              onNotify(trValue(lang, 'msg_login_success', `${signedIn.email} (${signedIn.planName})`));
              onClose();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Google girişi başarısız.');
            }
          },
        });
        googleBtnRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          width: 340,
          locale: lang,
        });
        setGoogleStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setGoogleStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, currentUser, lang, onClose, onNotify, onUserChanged]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = loginUser(email, password);
    if (!res.ok) {
      setError(res.error === 'msg_credentials' ? tr(lang, 'msg_credentials') : res.error);
      return;
    }
    onUserChanged(res.user);
    onNotify(trValue(lang, 'msg_login_success', res.user.planName));
    onClose();
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = registerUser(email, password, 'standard');
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onUserChanged(res.user);
    onNotify(trValue(lang, 'msg_login_success', res.user.planName));
    onClose();
  };

  const handleActivate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = redeemActivationCode(activationCode);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onUserChanged(res.user);
    onNotify(`Paket aktive edildi: ${res.user.email} (${res.user.planName})`);
    onClose();
  };

  const handleLogout = () => {
    logoutUser();
    onUserChanged(null);
    onNotify(tr(lang, 'msg_logout'));
    onClose();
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
              {currentUser.picture && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                  <img
                    src={currentUser.picture}
                    alt={currentUser.name || currentUser.email}
                    style={{ width: 46, height: 46, borderRadius: '50%', border: '1px solid #dce4f0' }}
                  />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 15 }}>
                      {currentUser.name || currentUser.email}
                    </div>
                    <div style={{ fontSize: 12.5, color: '#5a697d' }}>{currentUser.email}</div>
                  </div>
                </div>
              )}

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

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #dce4f0' }}>
                <form onSubmit={handleActivate}>
                  <div className="field">
                    <label>
                      <KeyRound size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      Admin Aktivasyon Kodu ile Paket Tanımla / Yükselt
                    </label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        className="input"
                        placeholder="CEZAM1...."
                        value={activationCode}
                        onChange={(e) => setActivationCode(e.target.value)}
                      />
                      <button type="submit" className="btn btn-secondary" style={{ whiteSpace: 'nowrap' }}>
                        Uygula
                      </button>
                    </div>
                  </div>
                </form>
                {error && <div className="error-banner" style={{ marginTop: 10 }}>{error}</div>}
              </div>
            </div>
          ) : (
            <div>
              {/* GOOGLE (GMAIL) ILE GIRIS ALANI */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #dce4f0',
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 14,
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                  Gmail / Google Hesabı ile Hızlı Giriş
                </div>
                {clientId ? (
                  <>
                    <div
                      ref={googleBtnRef}
                      style={{ display: 'flex', justifyContent: 'center', minHeight: 40 }}
                    />
                    {googleStatus === 'error' && (
                      <div style={{ fontSize: 12, color: '#dc2626', marginTop: 6 }}>
                        Google giriş servisi yüklenemedi. E-posta/Şifre ile giriş yapabilirsiniz.
                      </div>
                    )}
                  </>
                ) : (
                  <div
                    style={{
                      fontSize: 12,
                      color: '#475569',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      textAlign: 'left',
                    }}
                  >
                    <Info size={16} style={{ flexShrink: 0, marginTop: 2, color: '#0a7cff' }} />
                    <span>
                      Gmail ile tek tık giriş için <strong>Google OAuth Client ID</strong> tanımlanması gerekir.
                      İlk açılışta Admin (<code>{ADMIN_EMAIL}</code>) olarak <strong>Kayıt Ol</strong> sekmesinden
                      veya GitHub Variables üzerinden Client ID ekleyebilirsiniz.
                    </span>
                  </div>
                )}
              </div>

              <div className="tabs">
                <button
                  type="button"
                  className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
                  onClick={() => { setMode('login'); setError(null); }}
                >
                  <LogIn size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {tr(lang, 'login')}
                </button>
                <button
                  type="button"
                  className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
                  onClick={() => { setMode('register'); setError(null); }}
                >
                  <UserPlus size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Kayıt Ol
                </button>
                <button
                  type="button"
                  className={`tab-btn ${mode === 'activate' ? 'active' : ''}`}
                  onClick={() => { setMode('activate'); setError(null); }}
                >
                  <KeyRound size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Aktivasyon Kodu
                </button>
              </div>

              {error && <div className="error-banner">{error}</div>}

              {mode === 'activate' ? (
                <form onSubmit={handleActivate} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="field">
                    <label>Admin Tarafından Verilen Aktivasyon Kodu</label>
                    <textarea
                      className="textarea"
                      rows={3}
                      placeholder="CEZAM1...."
                      value={activationCode}
                      onChange={(e) => setActivationCode(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    Kodu Doğrula ve Giriş Yap
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={mode === 'login' ? handleLogin : handleRegister}
                  style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                >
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
                  <button type="submit" className="btn btn-primary">
                    {mode === 'login' ? tr(lang, 'login') : 'Hesap Oluştur'}
                  </button>

                  {mode === 'register' && (
                    <div style={{ fontSize: 12, color: '#5a697d', display: 'flex', gap: 6, alignItems: 'center' }}>
                      <ShieldCheck size={14} style={{ color: '#0a7cff', flexShrink: 0 }} />
                      <span>
                        <code>{ADMIN_EMAIL}</code> adresi sistem yöneticisi (Admin) olarak tanımlıdır.
                      </span>
                    </div>
                  )}
                </form>
              )}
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

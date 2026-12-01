import React, { useState } from 'react';
import { KeyRound, LogIn, LogOut, UserPlus, X } from 'lucide-react';
import { type SupportedLang, tr, trValue } from '../i18n/translations';
import {
  loginUser,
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

  const isAdmin = currentUser?.role === 'admin' || currentUser?.planCode === 'admin';
  const remaining =
    currentUser && currentUser.dailyLimit > 0
      ? Math.max(0, currentUser.dailyLimit - currentUser.usedToday)
      : 0;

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
                      placeholder="ornek@test.local"
                    />
                  </div>
                  <div className="field">
                    <label>{tr(lang, 'password')}</label>
                    <input
                      type="password"
                      className="input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    {mode === 'login' ? tr(lang, 'login') : 'Hesap Oluştur (Standart 1/gün)'}
                  </button>

                  <div style={{ fontSize: 12, color: '#5a697d', marginTop: 6 }}>
                    <div><strong>Hazır test hesapları</strong> (şifre: <code>123456</code>):</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                      {['admin@test.local', 'standard@test.local', 'gumus@test.local', 'altin@test.local'].map((demo) => (
                        <button
                          key={demo}
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '4px 8px', fontSize: 11.5 }}
                          onClick={() => {
                            setEmail(demo);
                            setPassword('123456');
                          }}
                        >
                          {demo}
                        </button>
                      ))}
                    </div>
                  </div>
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

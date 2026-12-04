import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  ChevronDown,
  Settings,
  Shield,
  Upload,
  UserCheck,
  UserCircle,
  Users,
} from 'lucide-react';
import {
  LANGUAGE_FLAG_CODES,
  LANGUAGE_NAMES,
  type SupportedLang,
  tr,
} from '../i18n/translations';
import type { LocalUserRecord } from '../types/cezam';
import { FlagIcon } from './FlagIcon';

interface HeaderBarProps {
  lang: SupportedLang;
  onChangeLang: (lang: SupportedLang) => void;
  borderGate: string;
  currentUser: LocalUserRecord | null;
  onOpenAccount: () => void;
  onOpenPlans: () => void;
  onOpenAdminUsers: () => void;
  onOpenSettings: () => void;
  onImportJsonFile: (file: File) => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  lang,
  onChangeLang,
  borderGate,
  currentUser,
  onOpenAccount,
  onOpenPlans,
  onOpenAdminUsers,
  onOpenSettings,
  onImportJsonFile,
}) => {
  const isAdmin = currentUser?.role === 'admin' || currentUser?.planCode === 'admin';
  const remaining =
    currentUser && currentUser.dailyLimit > 0
      ? Math.max(0, currentUser.dailyLimit - currentUser.usedToday)
      : 0;
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (langWrapRef.current && !langWrapRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [langMenuOpen]);

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-area">
          <img
            src="./img/app_logo.jpg"
            alt="CEZAM"
            className="brand-logo"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
          <div className="brand-titles">
            <h1 className="brand-title">{tr(lang, 'app_title')}</h1>
            <div className="brand-sub" title={borderGate || tr(lang, 'app_title')}>
              <Shield size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {borderGate ? borderGate : 'Vize İhlal Hesaplayıcı'}
            </div>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className={`quota-pill ${isAdmin ? 'is-admin' : currentUser ? '' : 'is-guest'}`}
            onClick={onOpenAccount}
            title={tr(lang, 'account')}
          >
            {isAdmin
              ? `Admin (${tr(lang, 'daily_unlimited').replace('Günlük limit: ', '')})`
              : currentUser
                ? `${currentUser.planName} • ${remaining}/${currentUser.dailyLimit}`
                : tr(lang, 'login')}
          </button>

          <div className="lang-picker-wrap" ref={langWrapRef}>
            <button
              type="button"
              aria-label={tr(lang, 'language')}
              aria-haspopup="listbox"
              aria-expanded={langMenuOpen}
              className="icon-btn lang-picker-btn"
              onClick={() => setLangMenuOpen((prev) => !prev)}
            >
              <FlagIcon code={LANGUAGE_FLAG_CODES[lang]} size="sm" />
              <span>{LANGUAGE_NAMES[lang]}</span>
              <ChevronDown size={13} />
            </button>
            {langMenuOpen && (
              <div className="lang-picker-menu" role="listbox" aria-label={tr(lang, 'language')}>
                {(Object.keys(LANGUAGE_NAMES) as SupportedLang[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    role="option"
                    aria-selected={code === lang}
                    className={`lang-picker-option ${code === lang ? 'selected' : ''}`}
                    onClick={() => {
                      onChangeLang(code);
                      setLangMenuOpen(false);
                    }}
                  >
                    <FlagIcon code={LANGUAGE_FLAG_CODES[code]} size="sm" />
                    <span>{LANGUAGE_NAMES[code]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className={`icon-btn ${isAdmin ? 'active-admin' : currentUser ? 'active-user' : ''}`}
            onClick={onOpenAccount}
            title={tr(lang, 'account')}
          >
            {currentUser?.picture ? (
              <img
                src={currentUser.picture}
                alt={currentUser.email}
                style={{ width: 18, height: 18, borderRadius: '50%' }}
              />
            ) : currentUser ? (
              <UserCheck size={16} />
            ) : (
              <UserCircle size={16} />
            )}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onOpenPlans}
            title={tr(lang, 'plans')}
          >
            <Award size={16} />
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                className="icon-btn"
                onClick={onOpenAdminUsers}
                title={tr(lang, 'user_management')}
              >
                <Users size={16} />
              </button>

              <button
                type="button"
                className="icon-btn"
                onClick={onOpenSettings}
                title={tr(lang, 'settings')}
              >
                <Settings size={16} />
              </button>

              <label className="icon-btn" title={tr(lang, 'import_json')} style={{ margin: 0 }}>
                <Upload size={16} />
                <input
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportJsonFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

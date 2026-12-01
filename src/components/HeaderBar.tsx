import React from 'react';
import {
  Award,
  Languages,
  Settings,
  Shield,
  Upload,
  UserCheck,
  UserCircle,
  Users,
} from 'lucide-react';
import { LANGUAGE_NAMES, type SupportedLang, tr } from '../i18n/translations';
import type { LocalUserRecord } from '../types/cezam';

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

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-area">
          <img
            src="./img/app_logo.png"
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

          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <Languages size={14} style={{ position: 'absolute', left: 9, pointerEvents: 'none', color: '#475569' }} />
            <select
              aria-label={tr(lang, 'language')}
              className="select"
              style={{ padding: '6px 10px 6px 28px', fontSize: 12.5, width: 'auto', borderRadius: 10 }}
              value={lang}
              onChange={(e) => onChangeLang(e.target.value as SupportedLang)}
            >
              {(Object.keys(LANGUAGE_NAMES) as SupportedLang[]).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_NAMES[code]}
                </option>
              ))}
            </select>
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

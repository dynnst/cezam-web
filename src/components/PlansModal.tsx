import React from 'react';
import { Award, X } from 'lucide-react';
import { type SupportedLang, tr } from '../i18n/translations';
import { PLAN_CATALOG } from '../services/quotaAuthService';
import type { LocalUserRecord, PlanCode } from '../types/cezam';

interface PlansModalProps {
  lang: SupportedLang;
  currentUser: LocalUserRecord | null;
  onClose: () => void;
  onGoToAccount: () => void;
}

const DISPLAY_PLANS: PlanCode[] = ['standard', 'silver', 'gold'];

export const PlansModal: React.FC<PlansModalProps> = ({
  lang,
  currentUser,
  onClose,
  onGoToAccount,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>
            <Award size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {tr(lang, 'subscription_plans')}
          </h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          {DISPLAY_PLANS.map((code) => {
            const p = PLAN_CATALOG[code];
            const isCurrent = currentUser?.planCode === code;
            return (
              <div key={code} className={`plan-card ${isCurrent ? 'current' : ''}`}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>
                    {tr(lang, p.nameKey)} — {tr(lang, p.limitKey)}
                  </div>
                  <div style={{ fontSize: 13, color: '#5a697d', marginTop: 3 }}>
                    {tr(lang, p.descKey)}
                  </div>
                </div>
                <div>
                  {isCurrent ? (
                    <span className="badge badge-success">{tr(lang, 'current_plan')}</span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        onClose();
                        onGoToAccount();
                      }}
                    >
                      {tr(lang, 'buy')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <p style={{ fontSize: 12.5, color: '#5a697d', marginTop: 12, marginBottom: 0 }}>
            Admin tarafından size verilen aktivasyon kodunu Hesap penceresinden girerek paketinizi cihazınızda tanımlayabilirsiniz.
          </p>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {tr(lang, 'close')}
          </button>
        </div>
      </div>
    </div>
  );
};

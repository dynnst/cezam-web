import React, { useEffect } from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import { type SupportedLang, tr } from '../i18n/translations';
import type { PenaltyResult } from '../types/cezam';
import { ResultCard } from './ResultCard';

interface ResultModalProps {
  lang: SupportedLang;
  result: PenaltyResult;
  isAdmin: boolean;
  showPrint: boolean;
  onPrint: () => void;
  onClose: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  lang,
  result,
  isAdmin,
  showPrint,
  onPrint,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop result-backdrop" onClick={onClose}>
      <div className="modal-box result-modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>
            <CheckCircle2
              size={18}
              style={{ verticalAlign: 'middle', marginInlineEnd: 7, color: '#0a7cff' }}
            />
            {tr(lang, 'result')}
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={tr(lang, 'close')}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <ResultCard
            lang={lang}
            result={result}
            isAdmin={isAdmin}
            showPrint={showPrint}
            onPrint={onPrint}
            embedded
          />
        </div>

        <div className="modal-foot">
          {showPrint && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: 'auto' }}
              onClick={() => {
                onClose();
                onPrint();
              }}
            >
              <Printer size={16} />
              {tr(lang, 'print_pdf')}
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

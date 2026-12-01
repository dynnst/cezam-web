import React from 'react';
import { Printer } from 'lucide-react';
import { formatDate } from '../engine/dateUtils';
import { type SupportedLang, tr, trValue } from '../i18n/translations';
import type { PenaltyResult } from '../types/cezam';

interface ResultCardProps {
  lang: SupportedLang;
  result: PenaltyResult;
  showPrint: boolean;
  onPrint: () => void;
}

export const ResultCard: React.FC<ResultCardProps> = ({
  lang,
  result,
  showPrint,
  onPrint,
}) => {
  const penaltyText =
    result.penaltyMonths === 0
      ? trValue(lang, 'day_short', result.penaltyDays)
      : trValue(
          lang,
          'month_short',
          result.penaltyMonths + (result.penaltyDays > 0 ? 1 : 0)
        );

  const entryBanText = result.hasEntryBan
    ? `${result.tahditCode} / ${trValue(lang, 'day_short', result.tahditPenaltyDays)}`
    : tr(lang, 'not_applied');

  const rows: Array<{ label: string; value: string; highlight?: boolean; badge?: 'danger' | 'blue' }> = [
    { label: tr(lang, 'stay_days'), value: String(result.stayDays) },
    { label: tr(lang, 'penalty'), value: penaltyText },
    { label: tr(lang, 'total_violation'), value: trValue(lang, 'day_short', result.violationDays) },
    { label: tr(lang, 'should_exit'), value: formatDate(result.shouldExitDate) },
    {
      label: tr(lang, 'entry_ban'),
      value: entryBanText,
      badge: result.hasEntryBan ? 'danger' : undefined,
    },
    { label: tr(lang, 'earliest_reentry'), value: formatDate(result.earliestReEntryDate) },
    {
      label: tr(lang, 'penalty_fee'),
      value: `${result.penaltyAmount.toFixed(2)} ${result.currency}`,
    },
    {
      label: tr(lang, 'exchange_rate'),
      value: `${result.currency} = ${result.exchangeRate.toFixed(4)} TRY`,
    },
    { label: tr(lang, 'penalty_fee_try'), value: `${result.penaltyTry.toFixed(2)} TRY` },
    { label: tr(lang, 'visa_fee_try'), value: `${result.visaFee.toFixed(2)} TRY` },
    { label: tr(lang, 'document_fee_try'), value: `${result.defter.toFixed(2)} TRY` },
    { label: tr(lang, 'administrative_try'), value: `${result.administrativeFine.toFixed(2)} TRY` },
    { label: tr(lang, 'total_try'), value: `${result.total.toFixed(2)} TRY`, highlight: true },
    { label: tr(lang, 'restriction_code'), value: result.tahditCode, badge: 'blue' },
    { label: tr(lang, 'administrative_code'), value: result.idariTahditCode || '-' },
    {
      label: tr(lang, 'restriction_duration'),
      value: trValue(lang, 'day_short', result.tahditPenaltyDays),
    },
  ];

  return (
    <section className="card">
      <h2 className="section-title">{tr(lang, 'result')}</h2>
      <div>
        {rows.map((row) => (
          <div key={row.label} className={`result-row ${row.highlight ? 'highlight' : ''}`}>
            <span className="result-label">{row.label}</span>
            <span className="result-value">
              {row.badge === 'danger' ? (
                <span className="badge badge-danger">{row.value}</span>
              ) : row.badge === 'blue' ? (
                <span className="badge badge-blue">{row.value}</span>
              ) : (
                row.value
              )}
            </span>
          </div>
        ))}
      </div>

      {showPrint && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onPrint}
            style={{ background: '#0a7cff', color: '#fff', borderColor: '#0a7cff' }}
          >
            <Printer size={16} />
            {tr(lang, 'print_pdf')}
          </button>
        </div>
      )}
    </section>
  );
};

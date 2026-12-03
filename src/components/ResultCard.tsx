import React from 'react';
import { Printer } from 'lucide-react';
import { formatDate } from '../engine/dateUtils';
import { type SupportedLang, tr, trValue } from '../i18n/translations';
import type { PenaltyResult } from '../types/cezam';

export interface ResultRowItem {
  key: string;
  label: string;
  value: string;
  highlight?: boolean;
  badge?: 'danger' | 'blue';
}

interface ResultCardProps {
  lang: SupportedLang;
  result: PenaltyResult;
  isAdmin: boolean;
  showPrint: boolean;
  onPrint: () => void;
  embedded?: boolean;
}

/** Builds visible result rows according to admin vs standard user visibility rules. */
export function buildResultRows(
  lang: SupportedLang,
  result: PenaltyResult,
  isAdmin: boolean
): ResultRowItem[] {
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

  const commonBeforeRates: ResultRowItem[] = [
    { key: 'stay_days', label: tr(lang, 'stay_days'), value: String(result.stayDays) },
    { key: 'penalty', label: tr(lang, 'penalty'), value: penaltyText },
    {
      key: 'total_violation',
      label: tr(lang, 'total_violation'),
      value: trValue(lang, 'day_short', result.violationDays),
    },
    { key: 'should_exit', label: tr(lang, 'should_exit'), value: formatDate(result.shouldExitDate) },
    {
      key: 'entry_ban',
      label: tr(lang, 'entry_ban'),
      value: entryBanText,
      badge: result.hasEntryBan ? 'danger' : undefined,
    },
    {
      key: 'earliest_reentry',
      label: tr(lang, 'earliest_reentry'),
      value: formatDate(result.earliestReEntryDate),
    },
  ];

  if (!isAdmin) {
    return [
      ...commonBeforeRates,
      {
        key: 'administrative_code',
        label: tr(lang, 'administrative_code'),
        value: result.idariTahditCode || '-',
      },
      {
        key: 'total_try',
        label: tr(lang, 'total_try'),
        value: `${result.total.toFixed(2)} TRY`,
        highlight: true,
      },
    ];
  }

  return [
    ...commonBeforeRates,
    {
      key: 'penalty_fee',
      label: tr(lang, 'penalty_fee'),
      value: `${result.penaltyAmount.toFixed(2)} ${result.currency}`,
    },
    {
      key: 'exchange_rate',
      label: tr(lang, 'exchange_rate'),
      value: `${result.currency} = ${result.exchangeRate.toFixed(4)} TRY`,
    },
    { key: 'penalty_fee_try', label: tr(lang, 'penalty_fee_try'), value: `${result.penaltyTry.toFixed(2)} TRY` },
    { key: 'visa_fee_try', label: tr(lang, 'visa_fee_try'), value: `${result.visaFee.toFixed(2)} TRY` },
    { key: 'document_fee_try', label: tr(lang, 'document_fee_try'), value: `${result.defter.toFixed(2)} TRY` },
    { key: 'administrative_try', label: tr(lang, 'administrative_try'), value: `${result.administrativeFine.toFixed(2)} TRY` },
    { key: 'total_try', label: tr(lang, 'total_try'), value: `${result.total.toFixed(2)} TRY`, highlight: true },
    { key: 'restriction_code', label: tr(lang, 'restriction_code'), value: result.tahditCode, badge: 'blue' },
    { key: 'administrative_code', label: tr(lang, 'administrative_code'), value: result.idariTahditCode || '-' },
    {
      key: 'restriction_duration',
      label: tr(lang, 'restriction_duration'),
      value: trValue(lang, 'day_short', result.tahditPenaltyDays),
    },
  ];
}

export const ResultCard: React.FC<ResultCardProps> = ({
  lang,
  result,
  isAdmin,
  showPrint,
  onPrint,
  embedded = false,
}) => {
  const rows = buildResultRows(lang, result, isAdmin);

  const body = (
    <>
      {!embedded && <h2 className="section-title">{tr(lang, 'result')}</h2>}
      <div>
        {rows.map((row) => (
          <div key={row.key} className={`result-row ${row.highlight ? 'highlight' : ''}`}>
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

      {showPrint && !embedded && (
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
    </>
  );

  if (embedded) {
    return body;
  }

  return <section className="card">{body}</section>;
};

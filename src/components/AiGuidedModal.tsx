import React, { useMemo, useState } from 'react';
import { Plus, Sparkles, Trash2, X } from 'lucide-react';
import { countriesForSelection, getCountryMeta } from '../engine/countryHelpers';
import { formatDate, isAfter, isChildOn, parseDate, todayUtc } from '../engine/dateUtils';
import { getAllCountries, usesSpecialVisaDate } from '../engine/penaltyCalculator';
import { type SupportedLang, tr, trValue } from '../i18n/translations';
import type { AiParsedQuery, AiPaymentStatus } from '../services/aiAssistantService';
import type { CezamData, EntryExitRow } from '../types/cezam';
import { CountrySelect } from './CountrySelect';
import { DateInput } from './DateInput';

interface AiGuidedModalProps {
  lang: SupportedLang;
  data: CezamData;
  initialCountry?: string;
  onClose: () => void;
  onSubmit: (summaryQuestion: string, structured: AiParsedQuery) => void;
}

export const AiGuidedModal: React.FC<AiGuidedModalProps> = ({
  lang,
  data,
  initialCountry,
  onClose,
  onSubmit,
}) => {
  const countries = useMemo(
    () => countriesForSelection(getAllCountries(data)),
    [data]
  );

  const [country, setCountry] = useState<string>(
    () => initialCountry || countries[0] || 'Rusya Federasyonu'
  );
  const [ageInput, setAgeInput] = useState<string>('');
  const [birthDate, setBirthDate] = useState<string>('');
  const [rows, setRows] = useState<EntryExitRow[]>([
    { id: `g-${Date.now()}`, entry: '', exit: formatDate(todayUtc()) },
  ]);
  const [visa, setVisa] = useState<number>(2);
  const [consularDays, setConsularDays] = useState<string>('');
  const [specialDate, setSpecialDate] = useState<string>('');
  const [paymentStatus, setPaymentStatus] = useState<AiPaymentStatus>('unspecified');
  const [formError, setFormError] = useState<string | null>(null);

  const parsedBirth = useMemo(() => parseDate(birthDate), [birthDate]);
  const parsedAge = useMemo(() => {
    const num = Number.parseInt(ageInput.trim(), 10);
    return Number.isFinite(num) && num >= 0 && num <= 120 ? num : null;
  }, [ageInput]);

  const resolvedAdultType: number | null = useMemo(() => {
    if (visa === 5) return 1;
    if (parsedBirth) return isChildOn(parsedBirth, todayUtc()) ? 1 : 2;
    if (parsedAge !== null) return parsedAge < 18 ? 1 : 2;
    return null;
  }, [visa, parsedBirth, parsedAge]);

  const handleAddRow = () => {
    if (visa === 7) {
      setFormError(tr(lang, 'msg_v84_single'));
      return;
    }
    setFormError(null);
    setRows((prev) => [...prev, { id: `g-${Date.now()}-${prev.length}`, entry: '', exit: '' }]);
  };

  const handleRemoveRow = (id: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!country) {
      setFormError(tr(lang, 'error_data_missing'));
      return;
    }

    if (resolvedAdultType === null) {
      setFormError(tr(lang, 'ai_error_guided_age'));
      return;
    }

    for (let i = 0; i < rows.length; i++) {
      const entry = parseDate(rows[i].entry);
      const exit = parseDate(rows[i].exit);
      if (!entry || !exit) {
        setFormError(trValue(lang, 'error_row_date', i + 1));
        return;
      }
      if (isAfter(entry, exit)) {
        setFormError(tr(lang, 'error_date_order'));
        return;
      }
    }

    const cDays = Number.parseInt(consularDays, 10) || 0;
    if (visa === 3 && cDays <= 0) {
      setFormError(tr(lang, 'error_consular_days'));
      return;
    }

    if (usesSpecialVisaDate(visa) && !parseDate(specialDate) && !parseDate(rows[0].entry)) {
      setFormError(tr(lang, 'error_notice_date'));
      return;
    }

    const countryName = getCountryMeta(country, lang).localizedName;
    const datesSummary = rows.map((r) => `${r.entry.trim()} → ${r.exit.trim()}`).join(', ');
    const ageLabel =
      parsedBirth
        ? `${tr(lang, 'birth_date')}: ${formatDate(parsedBirth)}`
        : parsedAge !== null
          ? `${tr(lang, 'ai_age_label')}: ${parsedAge}`
          : tr(lang, resolvedAdultType === 1 ? 'child' : 'adult');

    const summaryQuestion = `${countryName} • ${ageLabel} • ${datesSummary}`;

    const structured: AiParsedQuery = {
      intent: 'calculate_penalty',
      countryName: country,
      entryExitPairs: rows.map((r) => ({ entry: r.entry.trim(), exit: r.exit.trim() })),
      visa,
      consularVisaDays: visa === 3 ? cDays : null,
      specialVisaDate: usesSpecialVisaDate(visa) ? specialDate.trim() || rows[0].entry.trim() : null,
      passport: 1,
      calculateType: rows.length > 1 ? 2 : 1,
      adultType: resolvedAdultType,
      ageSpecified: true,
      birthDate: parsedBirth ? formatDate(parsedBirth) : null,
      ageYears: parsedAge,
      paymentStatus,
      missingFields: [],
      followUpQuestion: '',
      generalAnswer: '',
    };

    onSubmit(summaryQuestion, structured);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>
            <Sparkles size={17} style={{ verticalAlign: 'middle', marginInlineEnd: 6, color: '#0a7cff' }} />
            {tr(lang, 'ai_guided_title')}
          </h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 13, color: '#5a697d' }}>{tr(lang, 'ai_guided_desc')}</div>

            <div className="field">
              <label>{tr(lang, 'country')}</label>
              {countries.length > 0 ? (
                <CountrySelect
                  countries={countries}
                  value={country}
                  onChange={setCountry}
                  lang={lang}
                />
              ) : (
                <input
                  type="text"
                  className="input"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              )}
            </div>

            <div className="form-grid">
              <div className="field">
                <label>{tr(lang, 'ai_age_label')}</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  className="input"
                  placeholder={tr(lang, 'ai_age_placeholder')}
                  value={ageInput}
                  disabled={parsedBirth !== null || visa === 5}
                  onChange={(e) => setAgeInput(e.target.value)}
                />
              </div>

              <DateInput
                label={tr(lang, 'birth_date')}
                value={birthDate}
                onChange={setBirthDate}
              />
            </div>

            {resolvedAdultType !== null && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                <span style={{ color: '#5a697d' }}>{tr(lang, 'person_type')}:</span>
                <span className={`ai-age-pill ${resolvedAdultType === 1 ? 'child' : 'adult'}`}>
                  {tr(lang, resolvedAdultType === 1 ? 'child' : 'adult')}
                </span>
              </div>
            )}

            <div>
              <div className="section-title" style={{ marginBottom: 8 }}>
                <span>{tr(lang, 'date_and_type')}</span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={handleAddRow}
                >
                  <Plus size={14} />
                  {tr(lang, 'add_entry_exit')}
                </button>
              </div>

              {rows.map((row, idx) => (
                <div key={row.id} className="entry-row-card" style={{ marginBottom: 8 }}>
                  <div className="entry-row-grid">
                    <DateInput
                      label={tr(lang, idx === 0 ? 'last_entry' : 'past_entry')}
                      value={row.entry}
                      onChange={(val) =>
                        setRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, entry: val } : r))
                        )
                      }
                    />
                    <DateInput
                      label={tr(lang, idx === 0 ? 'last_exit' : 'past_exit')}
                      value={row.exit}
                      onChange={(val) =>
                        setRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, exit: val } : r))
                        )
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-danger-outline"
                      disabled={rows.length <= 1}
                      onClick={() => handleRemoveRow(row.id)}
                      title={tr(lang, 'delete_row')}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="form-grid">
              <div className="field">
                <label>{tr(lang, 'visa')}</label>
                <select
                  className="select"
                  value={visa}
                  onChange={(e) => setVisa(Number(e.target.value))}
                >
                  <option value={2}>{tr(lang, 'visa_exempt')}</option>
                  <option value={1}>{tr(lang, 'visa_required')}</option>
                  <option value={3}>{tr(lang, 'consular_visa')}</option>
                  <option value={4}>{tr(lang, 'residence_permit')}</option>
                  <option value={8}>{tr(lang, 'work_permit')}</option>
                  <option value={7}>{tr(lang, 'conditional_entry')}</option>
                  <option value={5}>{tr(lang, 'born_in_turkey')}</option>
                  <option value={11}>V-137 {tr(lang, 'unlimited')}</option>
                  <option value={13}>V-137 {tr(lang, 'limited')}</option>
                </select>
              </div>

              <div className="field">
                <label>{tr(lang, 'payment_status')}</label>
                <select
                  className="select"
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as AiPaymentStatus)}
                >
                  <option value="unspecified">{tr(lang, 'ai_both_scenarios')}</option>
                  <option value="paid">{tr(lang, 'paid')}</option>
                  <option value="unpaid">{tr(lang, 'unpaid')}</option>
                </select>
              </div>
            </div>

            {visa === 3 && (
              <div className="field">
                <label>{tr(lang, 'consular_days')}</label>
                <input
                  type="number"
                  min={1}
                  className="input"
                  value={consularDays}
                  onChange={(e) => setConsularDays(e.target.value)}
                />
              </div>
            )}

            {usesSpecialVisaDate(visa) && (
              <DateInput
                label={tr(lang, 'notice_date')}
                value={specialDate}
                onChange={setSpecialDate}
              />
            )}

            {formError && <div className="error-banner" style={{ marginBottom: 0 }}>{formError}</div>}
          </div>

          <div className="modal-foot">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {tr(lang, 'close')}
            </button>
            <button type="submit" className="btn btn-primary" style={{ width: 'auto' }}>
              <Sparkles size={15} />
              {tr(lang, 'ai_guided_submit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

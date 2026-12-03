import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  Bot,
  CalendarCheck,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  Info,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  User,
  Wallet,
} from 'lucide-react';
import { getCountryMeta } from '../engine/countryHelpers';
import { formatDate } from '../engine/dateUtils';
import { isPaidPaymentType } from '../engine/penaltyCalculator';
import { type SupportedLang, tr, trValue } from '../i18n/translations';
import {
  askCezamAiAssistant,
  type AiConversationTurn,
  type AiFormPrefill,
  type AiParsedQuery,
  type AiScenarioComputation,
} from '../services/aiAssistantService';
import type {
  CezamData,
  LocalUserRecord,
  ManualCalculationSettings,
} from '../types/cezam';
import { AiGuidedModal } from './AiGuidedModal';
import { FlagIcon } from './FlagIcon';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  kind?: 'calculation' | 'clarification' | 'general' | 'no_penalty' | 'error';
  quotaConsumed?: boolean;
  computation?: AiScenarioComputation;
  isError?: boolean;
}

interface AiAssistantCardProps {
  lang: SupportedLang;
  data: CezamData;
  dataReady: boolean;
  manualSettings: ManualCalculationSettings;
  visaFee: number;
  currentUser: LocalUserRecord | null;
  isAdmin: boolean;
  onUserUpdated: (user: LocalUserRecord) => void;
  onApplyPrefill: (prefill: AiFormPrefill, computation: AiScenarioComputation) => void;
  onOpenAccount: () => void;
  onOpenPlans: () => void;
}

function renderInlineFormatting(line: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isDisclaimerNote(line: string): string | null {
  const cleaned = line.replace(/^\*+|\*+$/g, '').trim();
  if (/^(not|note|bilgi notu|примечание|توجه|ملاحظة)\s*:/i.test(cleaned)) {
    return cleaned;
  }
  return null;
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-list`} className="ai-md-list">
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInlineFormatting(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(`b-${idx}`);
      return;
    }
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }
    flushList(`p-${idx}`);
    const noteText = isDisclaimerNote(trimmed);
    if (noteText) {
      blocks.push(
        <div key={`n-${idx}`} className="ai-note-callout">
          <Info size={14} className="ai-note-icon" />
          <span>{renderInlineFormatting(noteText)}</span>
        </div>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="ai-md-paragraph">
        {renderInlineFormatting(trimmed)}
      </p>
    );
  });

  flushList('end');
  return <div className="ai-msg-formatted">{blocks}</div>;
}

export const AiAssistantCard: React.FC<AiAssistantCardProps> = ({
  lang,
  data,
  dataReady,
  manualSettings,
  visaFee,
  currentUser,
  isAdmin,
  onUserUpdated,
  onApplyPrefill,
  onOpenAccount,
  onOpenPlans,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [showGuidedModal, setShowGuidedModal] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const remaining =
    currentUser && currentUser.dailyLimit > 0
      ? Math.max(0, currentUser.dailyLimit - currentUser.usedToday)
      : 0;

  const quotaLabel = isAdmin
    ? tr(lang, 'daily_unlimited')
    : currentUser
      ? trValue(lang, 'remaining', remaining)
      : tr(lang, 'login');

  const openGuidedOrAuth = () => {
    if (!currentUser?.uid) {
      onOpenAccount();
      return;
    }
    setShowGuidedModal(true);
  };

  const sendQuestion = async (rawQuestion: string, structuredInput?: AiParsedQuery) => {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    if (!currentUser?.uid) {
      onOpenAccount();
      return;
    }

    if (!isAdmin && currentUser.dailyLimit > 0 && remaining <= 0) {
      setMessages((prev) => [
        ...prev,
        {
          id: `u-${Date.now()}`,
          role: 'user',
          text: question,
        },
        {
          id: `a-${Date.now() + 1}`,
          role: 'assistant',
          text: tr(lang, 'msg_quota_exceeded'),
          kind: 'error',
          quotaConsumed: false,
          isError: true,
        },
      ]);
      onOpenPlans();
      return;
    }

    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
    };

    const history: AiConversationTurn[] = messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    if (!structuredInput) {
      setInput('');
    }
    setLoading(true);

    try {
      const response = await askCezamAiAssistant({
        question,
        history,
        currentUser,
        data,
        manualSettings,
        visaFee,
        lang,
        isAdmin,
        structuredInput,
      });

      if (response.updatedUser) {
        onUserUpdated(response.updatedUser);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now() + 1}`,
          role: 'assistant',
          text: response.answer,
          kind: response.kind,
          quotaConsumed: response.quotaConsumed,
          computation: response.computation,
          isError: !response.ok,
        },
      ]);

      if (response.errorCode === 'msg_login_required') {
        onOpenAccount();
      } else if (response.errorCode === 'msg_quota_exceeded') {
        onOpenPlans();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card ai-card">
      <div className="ai-hero-header">
        <div className="ai-title-wrap">
          <span className="ai-badge-icon">
            <Sparkles size={18} />
          </span>
          <div>
            <div className="ai-title-row">
              <h2 className="ai-title">{tr(lang, 'ai_title')}</h2>
              <span className="ai-live-chip">
                <span className="ai-live-dot" />
                AI
              </span>
            </div>
            <div className="ai-subtitle">{tr(lang, 'ai_subtitle')}</div>
          </div>
        </div>

        <div className="ai-header-actions">
          <button
            type="button"
            className="ai-glass-pill"
            disabled={!dataReady || loading}
            onClick={openGuidedOrAuth}
          >
            <SlidersHorizontal size={13} />
            {tr(lang, 'ai_guided_btn')}
          </button>
          <button
            type="button"
            className={`ai-glass-pill ${isAdmin ? 'is-admin' : currentUser ? '' : 'is-guest'}`}
            onClick={currentUser ? onOpenPlans : onOpenAccount}
          >
            {quotaLabel}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              className="ai-icon-btn"
              title={tr(lang, 'ai_clear')}
              onClick={() => setMessages([])}
            >
              <Trash2 size={14} />
            </button>
          )}
          <button
            type="button"
            className="ai-icon-btn"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="ai-body">
          {!currentUser && (
            <div className="ai-login-banner">
              <span>{tr(lang, 'ai_login_hint')}</span>
              <button
                type="button"
                className="btn ai-login-cta"
                onClick={onOpenAccount}
              >
                {tr(lang, 'login')}
                <ArrowUpRight size={14} />
              </button>
            </div>
          )}

          {messages.length === 0 && (
            <div className="ai-samples">
              <button
                type="button"
                className="ai-sample-card"
                onClick={() => setInput(tr(lang, 'ai_sample_1'))}
              >
                <span className="ai-sample-icon">
                  <CalendarClock size={16} />
                </span>
                <span className="ai-sample-text">{tr(lang, 'ai_sample_1')}</span>
                <ArrowUpRight size={14} className="ai-sample-arrow" />
              </button>
              <button
                type="button"
                className="ai-sample-card"
                onClick={() => setInput(tr(lang, 'ai_sample_2'))}
              >
                <span className="ai-sample-icon">
                  <FileCheck2 size={16} />
                </span>
                <span className="ai-sample-text">{tr(lang, 'ai_sample_2')}</span>
                <ArrowUpRight size={14} className="ai-sample-arrow" />
              </button>
            </div>
          )}

          {messages.length > 0 && (
            <div className="ai-thread" ref={threadRef}>
              {messages.map((msg) => {
                const comp = msg.computation;
                const countryMeta = comp ? getCountryMeta(comp.country, lang) : null;
                const trips = comp?.primaryResult.tripBreakdowns ?? [];
                const primaryBanText = comp
                  ? comp.primaryResult.hasEntryBan
                    ? `${comp.primaryResult.tahditCode} • ${trValue(lang, 'day_short', comp.primaryResult.tahditPenaltyDays)}`
                    : tr(lang, 'not_applied')
                  : '';

                return (
                  <div
                    key={msg.id}
                    className={`ai-msg ${msg.role === 'user' ? 'ai-msg-user' : 'ai-msg-assistant'} ${msg.isError ? 'is-error' : ''}`}
                  >
                    <div className="ai-msg-meta">
                      <span className={`ai-avatar ${msg.role === 'user' ? 'user' : 'bot'}`}>
                        {msg.role === 'user' ? <User size={12} /> : <Bot size={12} />}
                      </span>
                      <span>{msg.role === 'user' ? tr(lang, 'user') : tr(lang, 'ai_title')}</span>
                      {msg.role === 'assistant' && msg.quotaConsumed !== undefined && (
                        <span
                          className={`ai-quota-tag ${msg.quotaConsumed ? 'consumed' : 'free'}`}
                        >
                          {tr(lang, msg.quotaConsumed ? 'ai_quota_used' : 'ai_no_quota_used')}
                        </span>
                      )}
                    </div>

                    {comp && countryMeta && (
                      <div className="ai-kpi-panel">
                        <div className="ai-kpi-country-bar">
                          <FlagIcon
                            code={countryMeta.code}
                            label={countryMeta.localizedName}
                            size="sm"
                          />
                          <span>{countryMeta.localizedName}</span>
                          <span className={`ai-age-pill ${comp.adultType === 1 ? 'child' : 'adult'}`}>
                            {tr(lang, comp.adultType === 1 ? 'child' : 'adult')}
                          </span>
                          <span className="ai-stay-pill">
                            {trValue(lang, 'ai_stay_summary', comp.primaryResult.stayDays)}
                          </span>
                          <span className="ai-scenario-pill">
                            {tr(
                              lang,
                              isPaidPaymentType(comp.primaryPaymentType) ? 'paid' : 'unpaid'
                            )}
                          </span>
                        </div>

                        <div className="ai-kpi-grid">
                          <div className="ai-kpi-box primary">
                            <span className="ai-kpi-label">
                              <Wallet size={12} />
                              {tr(lang, 'total_try')}
                            </span>
                            <strong className="ai-kpi-value">
                              {comp.primaryResult.total.toFixed(2)} TRY
                            </strong>
                          </div>
                          <div className="ai-kpi-box">
                            <span className="ai-kpi-label">
                              <Clock size={12} />
                              {tr(lang, 'total_violation')}
                            </span>
                            <strong className="ai-kpi-value">
                              {trValue(lang, 'day_short', comp.primaryResult.violationDays)}
                            </strong>
                          </div>
                          <div
                            className={`ai-kpi-box ${comp.primaryResult.hasEntryBan ? 'danger' : 'safe'}`}
                          >
                            <span className="ai-kpi-label">
                              {comp.primaryResult.hasEntryBan ? (
                                <ShieldAlert size={12} />
                              ) : (
                                <ShieldCheck size={12} />
                              )}
                              {tr(lang, 'entry_ban')}
                            </span>
                            <strong className="ai-kpi-value">{primaryBanText}</strong>
                          </div>
                          <div className="ai-kpi-box">
                            <span className="ai-kpi-label">
                              <CalendarCheck size={12} />
                              {tr(lang, 'earliest_reentry')}
                            </span>
                            <strong className="ai-kpi-value">
                              {formatDate(comp.primaryResult.earliestReEntryDate)}
                            </strong>
                          </div>
                        </div>

                        {!isAdmin && trips.length > 1 && (
                          <div className="ai-stay-pills">
                            {trips.map((trip, idx) => (
                              <span key={`${trip.entry.getTime()}-${idx}`} className="ai-trip-chip">
                                {idx + 1}. ({formatDate(trip.entry)} – {formatDate(trip.exit)}):{' '}
                                <strong>{trValue(lang, 'day_short', trip.countedDays)}</strong>
                              </span>
                            ))}
                          </div>
                        )}

                        {isAdmin && trips.length > 1 && (
                          <div className="ai-trips-box">
                            <div className="ai-box-subtitle">
                              <span>{tr(lang, 'ai_trips_title')}</span>
                              <span>
                                {tr(lang, 'stay_days')}:{' '}
                                <strong>{trValue(lang, 'day_short', comp.primaryResult.stayDays)}</strong>
                                {' • '}
                                {tr(lang, 'ai_allowed_days')}:{' '}
                                <strong>
                                  {trValue(lang, 'day_short', comp.primaryResult.allowedStayDays)}
                                </strong>
                              </span>
                            </div>
                            <div className="ai-trips-list">
                              {trips.map((trip, idx) => (
                                <div key={`${trip.entry.getTime()}-${idx}`} className="ai-trip-row">
                                  <span className="ai-trip-idx">#{idx + 1}</span>
                                  <span className="ai-trip-dates">
                                    {formatDate(trip.entry)} → {formatDate(trip.exit)}
                                  </span>
                                  <span className="ai-trip-days">
                                    {tr(lang, 'ai_trip_raw_days')}:{' '}
                                    <strong>{trValue(lang, 'day_short', trip.rawDays)}</strong>
                                  </span>
                                  <span className="ai-trip-days">
                                    {tr(lang, 'ai_trip_window_days')}:{' '}
                                    <strong>{trValue(lang, 'day_short', trip.countedDays)}</strong>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {isAdmin && (
                          <div className="ai-ledger-box">
                            <div className="ai-box-subtitle">
                              <span>{tr(lang, 'ai_fee_breakdown_title')}</span>
                              <span>
                                {comp.primaryResult.currency} ={' '}
                                <strong>{comp.primaryResult.exchangeRate.toFixed(4)} TRY</strong>
                              </span>
                            </div>
                            <div className="ai-ledger-grid">
                              <div className="ai-ledger-item">
                                <span>{tr(lang, 'penalty_fee')}</span>
                                <strong>
                                  {comp.primaryResult.penaltyAmount.toFixed(2)}{' '}
                                  {comp.primaryResult.currency}
                                </strong>
                              </div>
                              <div className="ai-ledger-item">
                                <span>{tr(lang, 'penalty_fee_try')}</span>
                                <strong>{comp.primaryResult.penaltyTry.toFixed(2)} TRY</strong>
                              </div>
                              <div className="ai-ledger-item">
                                <span>{tr(lang, 'visa_fee_try')}</span>
                                <strong>{comp.primaryResult.visaFee.toFixed(2)} TRY</strong>
                              </div>
                              <div className="ai-ledger-item">
                                <span>{tr(lang, 'document_fee_try')}</span>
                                <strong>{comp.primaryResult.defter.toFixed(2)} TRY</strong>
                              </div>
                              {comp.primaryResult.administrativeFine > 0 && (
                                <div className="ai-ledger-item">
                                  <span>{tr(lang, 'administrative_try')}</span>
                                  <strong>
                                    {comp.primaryResult.administrativeFine.toFixed(2)} TRY
                                  </strong>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {comp.comparisonResult && comp.comparisonPaymentType !== null && (
                          <div className="ai-compare-grid">
                            <div className="ai-compare-card">
                              <span className="ai-compare-badge paid-badge">
                                {tr(
                                  lang,
                                  isPaidPaymentType(comp.primaryPaymentType) ? 'paid' : 'unpaid'
                                )}
                              </span>
                              <div className="ai-compare-row">
                                <span>{tr(lang, 'entry_ban')}</span>
                                <strong>{primaryBanText}</strong>
                              </div>
                              <div className="ai-compare-row">
                                <span>{tr(lang, 'earliest_reentry')}</span>
                                <strong>{formatDate(comp.primaryResult.earliestReEntryDate)}</strong>
                              </div>
                            </div>
                            <div className="ai-compare-card">
                              <span className="ai-compare-badge unpaid-badge">
                                {tr(
                                  lang,
                                  isPaidPaymentType(comp.comparisonPaymentType) ? 'paid' : 'unpaid'
                                )}
                              </span>
                              <div className="ai-compare-row">
                                <span>{tr(lang, 'entry_ban')}</span>
                                <strong>
                                  {comp.comparisonResult.hasEntryBan
                                    ? `${comp.comparisonResult.tahditCode} • ${trValue(lang, 'day_short', comp.comparisonResult.tahditPenaltyDays)}`
                                    : tr(lang, 'not_applied')}
                                </strong>
                              </div>
                              <div className="ai-compare-row">
                                <span>{tr(lang, 'earliest_reentry')}</span>
                                <strong>{formatDate(comp.comparisonResult.earliestReEntryDate)}</strong>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="ai-msg-text">{renderFormattedText(msg.text)}</div>

                    {msg.kind === 'clarification' && (
                      <div className="ai-msg-actions">
                        <button
                          type="button"
                          className="btn ai-prefill-btn"
                          onClick={openGuidedOrAuth}
                        >
                          <SlidersHorizontal size={14} />
                          {tr(lang, 'ai_guided_fill_missing')}
                        </button>
                      </div>
                    )}

                    {comp && (
                      <div className="ai-msg-actions">
                        <button
                          type="button"
                          className="btn ai-prefill-btn"
                          onClick={() => onApplyPrefill(comp.prefill, comp)}
                        >
                          <ArrowDownToLine size={14} />
                          {tr(lang, 'ai_apply_form')}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {loading && (
                <div className="ai-msg ai-msg-assistant">
                  <div className="ai-msg-meta">
                    <span className="ai-avatar bot">
                      <Bot size={12} />
                    </span>
                    <span>{tr(lang, 'ai_thinking')}</span>
                  </div>
                  <div className="ai-typing-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="ai-composer">
            <textarea
              className="textarea ai-textarea"
              rows={2}
              value={input}
              disabled={loading || !dataReady}
              placeholder={tr(lang, 'ai_placeholder')}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendQuestion(input);
                }
              }}
            />
            <button
              type="button"
              className="btn btn-primary ai-send-btn"
              disabled={loading || !dataReady || !input.trim()}
              onClick={() => void sendQuestion(input)}
            >
              <Send size={16} />
              <span>{loading ? tr(lang, 'ai_thinking') : tr(lang, 'ai_send')}</span>
            </button>
          </div>
        </div>
      )}

      {showGuidedModal && (
        <AiGuidedModal
          lang={lang}
          data={data}
          onClose={() => setShowGuidedModal(false)}
          onSubmit={(summaryQuestion, structured) => {
            void sendQuestion(summaryQuestion, structured);
          }}
        />
      )}
    </section>
  );
};

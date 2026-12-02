import React, { useState } from 'react';
import {
  ArrowDownToLine,
  Bot,
  ChevronDown,
  ChevronUp,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { type SupportedLang, tr, trValue } from '../i18n/translations';
import {
  askCezamAiAssistant,
  type AiConversationTurn,
  type AiFormPrefill,
  type AiScenarioComputation,
} from '../services/aiAssistantService';
import type {
  CezamData,
  LocalUserRecord,
  ManualCalculationSettings,
} from '../types/cezam';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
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

  const remaining =
    currentUser && currentUser.dailyLimit > 0
      ? Math.max(0, currentUser.dailyLimit - currentUser.usedToday)
      : 0;

  const quotaLabel = isAdmin
    ? tr(lang, 'daily_unlimited')
    : currentUser
      ? trValue(lang, 'remaining', remaining)
      : tr(lang, 'login');

  const sendQuestion = async (rawQuestion: string) => {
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
    setInput('');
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
      <div className="ai-header">
        <div className="ai-title-wrap">
          <span className="ai-badge-icon">
            <Sparkles size={16} />
          </span>
          <div>
            <h2 className="ai-title">{tr(lang, 'ai_title')}</h2>
            <div className="ai-subtitle">{tr(lang, 'ai_subtitle')}</div>
          </div>
        </div>

        <div className="ai-header-actions">
          <button
            type="button"
            className={`quota-pill ${isAdmin ? 'is-admin' : currentUser ? '' : 'is-guest'}`}
            onClick={currentUser ? onOpenPlans : onOpenAccount}
          >
            {quotaLabel}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              className="icon-btn"
              title={tr(lang, 'ai_clear')}
              onClick={() => setMessages([])}
            >
              <Trash2 size={14} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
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
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={onOpenAccount}
              >
                {tr(lang, 'login')}
              </button>
            </div>
          )}

          {messages.length === 0 && (
            <div className="ai-samples">
              <button
                type="button"
                className="ai-sample-chip"
                onClick={() => setInput(tr(lang, 'ai_sample_1'))}
              >
                {tr(lang, 'ai_sample_1')}
              </button>
              <button
                type="button"
                className="ai-sample-chip"
                onClick={() => setInput(tr(lang, 'ai_sample_2'))}
              >
                {tr(lang, 'ai_sample_2')}
              </button>
            </div>
          )}

          {messages.length > 0 && (
            <div className="ai-thread">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`ai-msg ${msg.role === 'user' ? 'ai-msg-user' : 'ai-msg-assistant'} ${msg.isError ? 'is-error' : ''}`}
                >
                  <div className="ai-msg-meta">
                    {msg.role === 'assistant' && <Bot size={14} />}
                    <span>{msg.role === 'user' ? tr(lang, 'user') : tr(lang, 'ai_title')}</span>
                    {msg.role === 'assistant' && msg.quotaConsumed !== undefined && (
                      <span
                        className={`ai-quota-tag ${msg.quotaConsumed ? 'consumed' : 'free'}`}
                      >
                        {tr(lang, msg.quotaConsumed ? 'ai_quota_used' : 'ai_no_quota_used')}
                      </span>
                    )}
                  </div>
                  <div className="ai-msg-text">{msg.text}</div>
                  {msg.computation && (
                    <div className="ai-msg-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '6px 11px', fontSize: 12.5 }}
                        onClick={() => onApplyPrefill(msg.computation!.prefill, msg.computation!)}
                      >
                        <ArrowDownToLine size={14} />
                        {tr(lang, 'ai_apply_form')}
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {loading && (
                <div className="ai-msg ai-msg-assistant">
                  <div className="ai-msg-meta">
                    <Bot size={14} />
                    <span>{tr(lang, 'ai_thinking')}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="ai-input-row">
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
              {loading ? tr(lang, 'ai_thinking') : tr(lang, 'ai_send')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

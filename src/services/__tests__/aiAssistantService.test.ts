import { describe, expect, it, vi } from 'vitest';
import rawJson from '../../../public/data/cezam_data.json';
import { parseCezamData } from '../../engine/penaltyCalculator';
import type { LocalUserRecord, ManualCalculationSettings } from '../../types/cezam';
import {
  askCezamAiAssistant,
  resolveCountryFromText,
  type AiParsedQuery,
} from '../aiAssistantService';

const data = parseCezamData(rawJson as unknown as Record<string, unknown>);
const manualSettings: ManualCalculationSettings = {
  oneTime: 90,
  longStay: 90,
  firstMonth: 0,
  monthStep: 0,
  dayStart: 0,
  dayStep: 0,
  currency: 'USD',
};
const visaFee = data.tgvh[data.tgvh.length - 1]?.price ?? 9376.4;

function makeUser(overrides: Partial<LocalUserRecord> = {}): LocalUserRecord {
  return {
    uid: 'user-1',
    email: 'test@example.com',
    role: 'user',
    planCode: 'silver',
    planName: 'Gümüş',
    dailyLimit: 3,
    subscriptionExpiresAtIso: new Date(Date.now() + 86400_000).toISOString(),
    usedToday: 0,
    lastUsageDate: '2026-12-03',
    ...overrides,
  };
}

describe('aiAssistantService', () => {
  it('resolves Turkish, English, and Russian country names/codes accurately', () => {
    expect(resolveCountryFromText('rusya', data)).toBe('Rusya Federasyonu');
    expect(resolveCountryFromText('Russia', data)).toBe('Rusya Federasyonu');
    expect(resolveCountryFromText('RU', data)).toBe('Rusya Federasyonu');
    expect(resolveCountryFromText('almanya', data)).toBe('Almanya');
  });

  it('requires login before calling AI or consuming quota', async () => {
    const parseSpy = vi.fn();
    const res = await askCezamAiAssistant({
      question: '01.01.2026 giriş 04.12.2026 çıkış rusya',
      history: [],
      currentUser: null,
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: false,
      deps: { parseQuestion: parseSpy },
    });

    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('msg_login_required');
    expect(res.quotaConsumed).toBe(false);
    expect(parseSpy).not.toHaveBeenCalled();
  });

  it('blocks request before calling AI if daily quota is exhausted', async () => {
    const parseSpy = vi.fn();
    const res = await askCezamAiAssistant({
      question: '01.01.2026 giriş 04.12.2026 çıkış rusya',
      history: [],
      currentUser: makeUser({ dailyLimit: 1, usedToday: 1 }),
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: false,
      deps: { parseQuestion: parseSpy },
    });

    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('msg_quota_exceeded');
    expect(res.quotaConsumed).toBe(false);
    expect(parseSpy).not.toHaveBeenCalled();
  });

  it('does not consume quota when asking for missing info or when there is no penalty', async () => {
    const consumeSpy = vi.fn();
    const user = makeUser();

    const missingRes = await askCezamAiAssistant({
      question: 'Rusya vatandaşıyım ne kadar ceza öderim?',
      history: [],
      currentUser: user,
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: false,
      deps: {
        consumeQuota: consumeSpy,
        parseQuestion: async (): Promise<AiParsedQuery> => ({
          intent: 'need_more_info',
          countryName: 'Rusya Federasyonu',
          entryExitPairs: [],
          visa: 2,
          consularVisaDays: null,
          specialVisaDate: null,
          passport: 1,
          calculateType: 1,
          adultType: 2,
          paymentStatus: 'unspecified',
          missingFields: ['entry_date', 'exit_date'],
          followUpQuestion: 'Giriş ve çıkış tarihlerinizi paylaşır mısınız?',
          generalAnswer: '',
        }),
      },
    });

    expect(missingRes.ok).toBe(true);
    expect(missingRes.kind).toBe('clarification');
    expect(missingRes.quotaConsumed).toBe(false);
    expect(consumeSpy).not.toHaveBeenCalled();

    const noPenaltyRes = await askCezamAiAssistant({
      question: '01.11.2026 giriş 10.11.2026 çıkış rusya',
      history: [],
      currentUser: user,
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: false,
      deps: {
        consumeQuota: consumeSpy,
        parseQuestion: async (): Promise<AiParsedQuery> => ({
          intent: 'calculate_penalty',
          countryName: 'Rusya Federasyonu',
          entryExitPairs: [{ entry: '01.11.2026', exit: '10.11.2026' }],
          visa: 2,
          consularVisaDays: null,
          specialVisaDate: null,
          passport: 1,
          calculateType: 1,
          adultType: 2,
          paymentStatus: 'unspecified',
          missingFields: [],
          followUpQuestion: '',
          generalAnswer: '',
        }),
      },
    });

    expect(noPenaltyRes.ok).toBe(true);
    expect(noPenaltyRes.kind).toBe('no_penalty');
    expect(noPenaltyRes.quotaConsumed).toBe(false);
    expect(consumeSpy).not.toHaveBeenCalled();
  });

  it('computes Russia 01.01.2026 - 04.12.2026 scenario accurately, consumes 1 quota, and hides admin-only breakdown in fallback', async () => {
    const user = makeUser({ usedToday: 0, dailyLimit: 3 });
    const updatedUser = makeUser({ usedToday: 1, dailyLimit: 3 });
    const consumeSpy = vi.fn().mockResolvedValue({ allowed: true, user: updatedUser });

    const res = await askCezamAiAssistant({
      question:
        '01.01.2026 tarihinde ülkeye girdim 04.12.2026 tarihinde çıkacağım rusya vatandaşıyım ne kadar ceza öderim kaç ay giris yasağı uygulanır tekrar ne zaman girebilirim',
      history: [],
      currentUser: user,
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: false,
      deps: {
        consumeQuota: consumeSpy,
        parseQuestion: async (): Promise<AiParsedQuery> => ({
          intent: 'calculate_penalty',
          countryName: 'Rusya',
          entryExitPairs: [{ entry: '01.01.2026', exit: '04.12.2026' }],
          visa: 2,
          consularVisaDays: null,
          specialVisaDate: null,
          passport: 1,
          calculateType: 1,
          adultType: 2,
          paymentStatus: 'unspecified',
          missingFields: [],
          followUpQuestion: '',
          generalAnswer: '',
        }),
        // Simulate formatting fallback to verify role-filtered deterministic output
        formatAnswer: async () => {
          throw new Error('format failed');
        },
      },
    });

    expect(res.ok).toBe(true);
    expect(res.kind).toBe('calculation');
    expect(res.quotaConsumed).toBe(true);
    expect(consumeSpy).toHaveBeenCalledTimes(1);
    expect(res.updatedUser?.usedToday).toBe(1);
    expect(res.computation?.country).toBe('Rusya Federasyonu');
    expect(res.computation?.primaryResult.total).toBeGreaterThan(0);
    expect(res.computation?.comparisonResult).not.toBeNull();
    // Non-admin answer should include Total TL and Entry Ban, not exchange rate breakdown
    expect(res.answer).toContain('Toplam TL');
    expect(res.answer).toContain('Giriş yasağı');
    expect(res.answer).not.toContain('Vize harcı TL');
  });
});

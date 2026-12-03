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

function makeParsed(overrides: Partial<AiParsedQuery> = {}): AiParsedQuery {
  return {
    intent: 'calculate_penalty',
    countryName: 'Rusya',
    entryExitPairs: [{ entry: '01.01.2026', exit: '04.12.2026' }],
    visa: 2,
    consularVisaDays: null,
    specialVisaDate: null,
    passport: 1,
    calculateType: 1,
    adultType: 2,
    ageSpecified: true,
    birthDate: null,
    ageYears: 28,
    paymentStatus: 'unspecified',
    missingFields: [],
    followUpQuestion: '',
    generalAnswer: '',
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
      question: '01.01.2026 giriş 04.12.2026 çıkış rusya 28 yaş',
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
      question: '01.01.2026 giriş 04.12.2026 çıkış rusya 28 yaş',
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

  it('asks for age without consuming quota when age/birthDate is missing', async () => {
    const consumeSpy = vi.fn();
    const res = await askCezamAiAssistant({
      question: '01.01.2026 giriş 04.12.2026 çıkış Rusya vatandaşıyım',
      history: [],
      currentUser: makeUser(),
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: false,
      deps: {
        consumeQuota: consumeSpy,
        parseQuestion: async () =>
          makeParsed({
            ageSpecified: false,
            ageYears: null,
            birthDate: null,
          }),
      },
    });

    expect(res.ok).toBe(true);
    expect(res.kind).toBe('clarification');
    expect(res.quotaConsumed).toBe(false);
    expect(consumeSpy).not.toHaveBeenCalled();
    expect(res.answer).toContain('18 yaş');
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
        parseQuestion: async () =>
          makeParsed({
            intent: 'need_more_info',
            entryExitPairs: [],
            missingFields: ['entry_date', 'exit_date'],
            followUpQuestion: 'Giriş ve çıkış tarihlerinizi paylaşır mısınız?',
          }),
      },
    });

    expect(missingRes.ok).toBe(true);
    expect(missingRes.kind).toBe('clarification');
    expect(missingRes.quotaConsumed).toBe(false);
    expect(consumeSpy).not.toHaveBeenCalled();

    const noPenaltyRes = await askCezamAiAssistant({
      question: '01.11.2026 giriş 10.11.2026 çıkış rusya 28 yaş',
      history: [],
      currentUser: user,
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: false,
      deps: {
        consumeQuota: consumeSpy,
        parseQuestion: async () =>
          makeParsed({
            entryExitPairs: [{ entry: '01.11.2026', exit: '10.11.2026' }],
          }),
      },
    });

    expect(noPenaltyRes.ok).toBe(true);
    expect(noPenaltyRes.kind).toBe('no_penalty');
    expect(noPenaltyRes.quotaConsumed).toBe(false);
    expect(consumeSpy).not.toHaveBeenCalled();
  });

  it('computes Russia 01.01.2026 - 04.12.2026 scenario accurately, differentiates child vs adult, consumes 1 quota, and hides admin-only breakdown', async () => {
    const user = makeUser({ usedToday: 0, dailyLimit: 3 });
    const updatedUser = makeUser({ usedToday: 1, dailyLimit: 3 });
    const consumeSpy = vi.fn().mockResolvedValue({ allowed: true, user: updatedUser });

    const adultRes = await askCezamAiAssistant({
      question:
        '01.01.2026 tarihinde ülkeye girdim 04.12.2026 tarihinde çıkacağım rusya vatandaşıyım 28 yaşındayım ne kadar ceza öderim',
      history: [],
      currentUser: user,
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: false,
      deps: {
        consumeQuota: consumeSpy,
        parseQuestion: async () => makeParsed({ ageYears: 28, ageSpecified: true }),
        formatAnswer: async () => {
          throw new Error('format failed');
        },
      },
    });

    expect(adultRes.ok).toBe(true);
    expect(adultRes.kind).toBe('calculation');
    expect(adultRes.quotaConsumed).toBe(true);
    expect(adultRes.computation?.adultType).toBe(2);
    expect(adultRes.computation?.primaryResult.total).toBeGreaterThan(0);
    expect(adultRes.computation?.comparisonResult).not.toBeNull();
    expect(adultRes.answer).toContain('Toplam TL');
    expect(adultRes.answer).not.toContain('Vize harcı TL');

    const childRes = await askCezamAiAssistant({
      question:
        '01.01.2026 tarihinde ülkeye girdim 04.12.2026 tarihinde çıkacağım rusya vatandaşıyım doğum tarihim 10.05.2014',
      history: [],
      currentUser: user,
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: false,
      deps: {
        consumeQuota: consumeSpy,
        parseQuestion: async () =>
          makeParsed({
            birthDate: '10.05.2014',
            ageYears: null,
            ageSpecified: true,
          }),
        formatAnswer: async () => {
          throw new Error('format failed');
        },
      },
    });

    expect(childRes.ok).toBe(true);
    expect(childRes.computation?.adultType).toBe(1);
    expect(childRes.computation?.prefill.birthDate).toBe('10.05.2014');
    expect(childRes.computation?.primaryResult.hasEntryBan).toBe(false);
    expect(childRes.computation?.primaryResult.tahditPenaltyDays).toBe(0);
    expect(childRes.computation?.comparisonResult?.hasEntryBan).toBe(false);
    expect(childRes.computation!.primaryResult.penaltyTry).toBeCloseTo(
      adultRes.computation!.primaryResult.penaltyTry / 2,
      1
    );
  });

  it('supports structuredInput from guided modal and provides per-trip stay breakdowns for multi-entry', async () => {
    const user = makeUser({ usedToday: 0, dailyLimit: 5 });
    const updatedUser = makeUser({ usedToday: 1, dailyLimit: 5 });
    const consumeSpy = vi.fn().mockResolvedValue({ allowed: true, user: updatedUser });
    const parseSpy = vi.fn();

    const structured = makeParsed({
      countryName: 'Ukrayna',
      entryExitPairs: [
        { entry: '01.01.2026', exit: '20.03.2026' },
        { entry: '10.06.2026', exit: '01.09.2026' },
      ],
      calculateType: 1,
      ageSpecified: true,
      ageYears: 30,
    });

    const res = await askCezamAiAssistant({
      question: 'Ukrayna • Yaş: 30 • 01.01.2026 → 20.03.2026, 10.06.2026 → 01.09.2026',
      history: [],
      currentUser: user,
      data,
      manualSettings,
      visaFee,
      lang: 'tr',
      isAdmin: true,
      structuredInput: structured,
      deps: {
        consumeQuota: consumeSpy,
        parseQuestion: parseSpy,
        formatAnswer: async () => 'Özet hazır.',
      },
    });

    expect(res.ok).toBe(true);
    expect(parseSpy).not.toHaveBeenCalled();
    expect(consumeSpy).toHaveBeenCalledTimes(1);
    expect(res.computation?.prefill.calculateType).toBe(2);
    expect(res.computation?.primaryResult.tripBreakdowns).toHaveLength(2);
    const breakdowns = res.computation!.primaryResult.tripBreakdowns!;
    expect(breakdowns[0].rawDays).toBe(78);
    expect(breakdowns[1].rawDays).toBe(83);
    expect(res.computation?.primaryResult.stayDays).toBe(
      breakdowns[0].countedDays + breakdowns[1].countedDays
    );
  });
});

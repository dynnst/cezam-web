import { describe, expect, it } from 'vitest';
import { PenaltyCalculator } from '../penaltyCalculator';
import { makeUtcDate } from '../dateUtils';
import type { CezamData, DateRange, PenaltySettings } from '../../types/cezam';

function buildSettings(
  ranges: DateRange[],
  opts: {
    calculateType?: number;
    country?: string;
    visa?: number;
    oneTime?: number;
    longStay?: number;
    day?: number;
  } = {}
): PenaltySettings {
  const calculateType = opts.calculateType ?? 2;
  const country = opts.country ?? 'Test';
  const visa = opts.visa ?? 2;
  const oneTime = opts.oneTime ?? 90;
  const longStay = opts.longStay ?? 90;
  const day = opts.day ?? 180;

  return {
    country,
    passport: 1,
    visa,
    consularVisaDays: 0,
    calculateType,
    adultType: 2,
    entryExitPairs: ranges,
    manualRule: {
      country,
      calculateType,
      passportType: 1,
      visaStatus: visa,
      day,
      longStay,
      oneTime,
      visaFeeEnabled: 0,
    },
    manualAuh: {
      country: 'Test',
      firstMonth: 0,
      monthStep: 0,
      dayStart: 0,
      dayStep: 0,
      currency: 'TRY',
    },
    exchange: { TRY: 1 },
    defterPrice: 0,
    visaFee: 0,
    paymentType: 1,
  };
}

function buildData(code = 'TEST', penaltyTime = 1): CezamData {
  return {
    version: 2,
    generatedAt: null,
    params: {
      v137IdariCeza: 20605,
      fGrubuDay9Kat: 467.6,
      kabahatlerM32Ceza: 1854,
    },
    exchange: { TRY: 1 },
    defterPrice: 0,
    embeddedCountries: [],
    tgvh: [],
    uvr: [],
    auh: [],
    tkod: [
      {
        code,
        penaltyTime,
        start: 1,
        finish: 999,
        idariCode: 'TEST',
        paidType: 1,
      },
    ],
  };
}

describe('PenaltyCalculator 180 gun penceresi ve coklu girisler', () => {
  const calculator = new PenaltyCalculator();

  it('Polnet Norvec ornegi: 80 gun ve 19 gun kalis ile tam 9 gun ceza verir', () => {
    const result = calculator.calculate(
      buildSettings([
        { entry: makeUtcDate(2026, 3, 7), exit: makeUtcDate(2026, 5, 26) },
        { entry: makeUtcDate(2026, 8, 15), exit: makeUtcDate(2026, 11, 3) },
      ]),
      buildData()
    );
    expect(result.stayDays).toBe(99);
    expect(result.ticketText).toBe('9 Gun');
  });

  it('coklu kayitta pencere disindaki gunleri tamamen yok sayar', () => {
    const result = calculator.calculate(
      buildSettings([
        { entry: makeUtcDate(2025, 1, 1), exit: makeUtcDate(2025, 1, 30) },
        { entry: makeUtcDate(2026, 3, 20), exit: makeUtcDate(2026, 6, 27) },
      ]),
      buildData()
    );
    expect(result.stayDays).toBe(99);
    expect(result.ticketText).toBe('9 Gun');
  });

  it('coklu girislerde calculateType 1 (Normal) dahi olsa 180 gun penceresi uygulanir', () => {
    const result = calculator.calculate(
      buildSettings(
        [
          { entry: makeUtcDate(2025, 1, 1), exit: makeUtcDate(2025, 1, 30) },
          { entry: makeUtcDate(2026, 3, 20), exit: makeUtcDate(2026, 6, 27) },
        ],
        { calculateType: 1 }
      ),
      buildData()
    );
    expect(result.stayDays).toBe(99);
    expect(result.ticketText).toBe('9 Gun');
  });

  it('normal hesaplamada 180 gun icindeki parcali seferleri eksiksiz toplar', () => {
    const result = calculator.calculate(
      buildSettings(
        [
          { entry: makeUtcDate(2026, 9, 13), exit: makeUtcDate(2026, 10, 27) },
          { entry: makeUtcDate(2026, 4, 30), exit: makeUtcDate(2026, 6, 16) },
        ],
        { calculateType: 1 }
      ),
      buildData()
    );
    expect(result.stayDays).toBe(91);
    expect(result.ticketText).toBe('1 Gun');
  });

  it('Rusya Federasyonu coklu giris: tek sefer 60 gun, donem 90 gun kuralini uygular', () => {
    const result = calculator.calculate(
      buildSettings(
        [
          { entry: makeUtcDate(2026, 5, 1), exit: makeUtcDate(2026, 7, 10) },
          { entry: makeUtcDate(2026, 8, 1), exit: makeUtcDate(2026, 8, 16) },
        ],
        { country: 'Rusya Federasyonu', oneTime: 60, longStay: 90 }
      ),
      buildData()
    );
    expect(result.stayDays).toBe(85);
    expect(result.ticketText).toBe('10 Gun');
  });

  it('Beyaz Rusya: 365 gun kayan pencere ve tek sefer 30 gun kuralini uygular', () => {
    const result = calculator.calculate(
      buildSettings(
        [
          { entry: makeUtcDate(2026, 3, 1), exit: makeUtcDate(2026, 4, 5) },
          { entry: makeUtcDate(2026, 8, 1), exit: makeUtcDate(2026, 8, 21) },
        ],
        { country: 'Beyaz Rusya', oneTime: 30, longStay: 90, day: 365 }
      ),
      buildData()
    );
    expect(result.stayDays).toBe(55);
    expect(result.ticketText).toBe('5 Gun');
  });

  it('Ikamet tezkereli (visa: 4) teblig/bitis tarihinden cikisa kadar tum gunleri cezali sayar', () => {
    const result = calculator.calculate(
      buildSettings([{ entry: makeUtcDate(2026, 5, 1), exit: makeUtcDate(2026, 5, 20) }], { visa: 4 }),
      buildData()
    );
    expect(result.violationDays).toBe(19);
    expect(result.ticketText).toBe('19 Gun');
    expect(result.shouldExitDate.getTime()).toBe(makeUtcDate(2026, 5, 1).getTime());
  });

  it('Turkiye de dogan cocuklar (visa: 5) vize hakki 0 gun ve dogumdan cikisa kadar cezali', () => {
    const result = calculator.calculate(
      buildSettings([{ entry: makeUtcDate(2026, 1, 1), exit: makeUtcDate(2026, 2, 10) }], { visa: 5 }),
      buildData()
    );
    expect(result.stayDays).toBe(40);
    expect(result.allowedStayDays).toBe(0);
    expect(result.ticketText).toBe('2 Ay');
  });

  it('33 gunluk ihlali 2 ay ve toplam 33 gun olarak korur ve C-113 yasak suresini hesaplar', () => {
    const result = calculator.calculate(
      buildSettings([{ entry: makeUtcDate(2026, 1, 1), exit: makeUtcDate(2026, 5, 4) }]),
      buildData('Ç-113', 365),
      makeUtcDate(2026, 5, 4)
    );
    expect(result.ticketText).toBe('2 Ay');
    expect(result.violationDays).toBe(33);
    expect(result.hasEntryBan).toBe(true);
    expect(result.earliestReEntryDate.getTime()).toBe(makeUtcDate(2027, 5, 4).getTime());
  });
});

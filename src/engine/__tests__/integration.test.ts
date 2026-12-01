import { describe, expect, it } from 'vitest';
import rawJson from '../../../public/data/cezam_data.json';
import { makeUtcDate } from '../dateUtils';
import { parseCezamData, PenaltyCalculator } from '../penaltyCalculator';

describe('Real 2026 cezam_data.json integration checks', () => {
  const data = parseCezamData(rawJson as unknown as Record<string, unknown>);
  const calculator = new PenaltyCalculator();

  it('loads 2026 parameters, exchange rates, defter, and rules properly', () => {
    expect(data.params.v137IdariCeza).toBe(20605);
    expect(data.params.fGrubuDay9Kat).toBe(467.6);
    expect(data.params.kabahatlerM32Ceza).toBe(1854);
    expect(data.defterPrice).toBe(964);
    expect(data.exchange.USD).toBeCloseTo(44.55, 2);
    expect(data.exchange.EUR).toBeCloseTo(51.9, 2);
    expect(data.uvr.length).toBeGreaterThan(2000);
    expect(data.auh.length).toBeGreaterThan(150);
    expect(data.tkod.length).toBeGreaterThan(50);
  });

  it('calculates Norvec 99 days (9 days overstay) using 467.6 step correctly', () => {
    const res = calculator.calculate(
      {
        country: 'Norveç',
        passport: 1,
        visa: 2,
        consularVisaDays: 0,
        calculateType: 2,
        adultType: 2,
        entryExitPairs: [
          { entry: makeUtcDate(2026, 3, 7), exit: makeUtcDate(2026, 5, 26) },
          { entry: makeUtcDate(2026, 8, 15), exit: makeUtcDate(2026, 11, 3) },
        ],
        manualRule: {
          country: 'Norveç',
          calculateType: 2,
          passportType: 1,
          visaStatus: 2,
          day: 180,
          longStay: 90,
          oneTime: 90,
          visaFeeEnabled: 0,
        },
        manualAuh: {
          country: 'Norveç',
          firstMonth: 0,
          monthStep: 0,
          dayStart: 0,
          dayStep: 0,
          currency: 'TRY',
        },
        exchange: data.exchange,
        defterPrice: data.defterPrice,
        visaFee: 9376.4,
        paymentType: 1,
      },
      data
    );
    expect(res.stayDays).toBe(99);
    expect(res.ticketText).toBe('9 Gun');
    expect(res.currency).toBe('TRY');
    // 275 + 7*46.10 + 467.6 = 1065.30 * 2 (adult) = 2130.60
    expect(res.penaltyTry).toBeCloseTo(2130.6, 2);
    expect(res.defter).toBe(964);
    expect(res.visaFee).toBeCloseTo(9376.4, 2);
    expect(res.total).toBeCloseTo(2130.6 + 964 + 9376.4, 2);
  });

  it('calculates Suriye (G group) with 1854 TL Kabahatler base (3708 TL adult)', () => {
    const res = calculator.calculate(
      {
        country: 'Suriye',
        passport: 1,
        visa: 1,
        consularVisaDays: 0,
        calculateType: 1,
        adultType: 2,
        entryExitPairs: [{ entry: makeUtcDate(2026, 1, 1), exit: makeUtcDate(2026, 5, 1) }],
        manualRule: {
          country: 'Suriye',
          calculateType: 1,
          passportType: 1,
          visaStatus: 1,
          day: 180,
          longStay: 90,
          oneTime: 90,
          visaFeeEnabled: 0,
        },
        manualAuh: {
          country: 'Suriye',
          firstMonth: 1854,
          monthStep: 0,
          dayStart: 1854,
          dayStep: 0,
          currency: 'TRY',
        },
        exchange: data.exchange,
        defterPrice: data.defterPrice,
        visaFee: 9376.4,
        paymentType: 1,
      },
      data
    );
    expect(res.penaltyTry).toBe(3708);
  });

  it('calculates Azerbaycan (A group) under standard USD tariff', () => {
    const res = calculator.calculate(
      {
        country: 'Azerbaycan',
        passport: 1,
        visa: 2,
        consularVisaDays: 0,
        calculateType: 2,
        adultType: 2,
        entryExitPairs: [{ entry: makeUtcDate(2026, 1, 1), exit: makeUtcDate(2026, 4, 20) }],
        manualRule: {
          country: 'Azerbaycan',
          calculateType: 2,
          passportType: 1,
          visaStatus: 2,
          day: 180,
          longStay: 90,
          oneTime: 90,
          visaFeeEnabled: 0,
        },
        manualAuh: {
          country: 'Azerbaycan',
          firstMonth: 25,
          monthStep: 5,
          dayStart: 10,
          dayStep: 1,
          currency: 'USD',
        },
        exchange: data.exchange,
        defterPrice: data.defterPrice,
        visaFee: 9376.4,
        paymentType: 1,
      },
      data
    );
    expect(res.currency).toBe('USD');
    expect(res.penaltyAmount).toBe(2 * 19);
  });
});

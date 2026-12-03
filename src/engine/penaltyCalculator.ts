import type {
  AuhRule,
  CezamData,
  DateRange,
  PaymentOption,
  PenaltyResult,
  PenaltySettings,
  TkodRule,
  TripStayBreakdown,
  UvrRule,
} from '../types/cezam';
import { countryGroup, foldTurkish } from './countryHelpers';
import { addDays, diffDays, isAfter, isBefore, subtractDays, todayUtc } from './dateUtils';

export function asDouble(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = Number.parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function asInt(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return Math.trunc(value);
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function createEmptyCezamData(): CezamData {
  return {
    version: 2,
    generatedAt: null,
    params: {
      v137IdariCeza: 20605,
      fGrubuDay9Kat: 467.6,
      kabahatlerM32Ceza: 1854,
    },
    exchange: { EUR: 1, USD: 1, GBP: 1, TRY: 1 },
    defterPrice: 0,
    embeddedCountries: [],
    tgvh: [],
    uvr: [],
    auh: [],
    tkod: [],
  };
}

export function parseCezamData(raw: Record<string, unknown>): CezamData {
  const exchangeJson = (raw.exchange as Record<string, unknown>) ?? {};
  const defterJson = (raw.defter as Record<string, unknown>) ?? {};
  const paramsJson = (raw.params as Record<string, unknown>) ?? {};

  const uvr = Array.isArray(raw.uvr)
    ? raw.uvr.map((r: Record<string, unknown>) => ({
        country: String(r.country ?? '').trim(),
        calculateType: asInt(r.calculateType),
        passportType: asInt(r.passportType),
        visaStatus: asInt(r.visaStatus),
        day: asInt(r.day),
        longStay: asInt(r.longStay),
        oneTime: asInt(r.oneTime),
        visaFeeEnabled: asInt(r.visaFeeEnabled),
      }))
    : [];

  const auh = Array.isArray(raw.auh)
    ? raw.auh.map((r: Record<string, unknown>) => ({
        country: String(r.country ?? '').trim(),
        firstMonth: asDouble(r.firstMonth),
        monthStep: asDouble(r.monthStep),
        dayStart: asDouble(r.dayStart),
        dayStep: asDouble(r.dayStep),
        currency: String(r.currency ?? 'TRY').trim() || 'TRY',
      }))
    : [];

  const tgvh = Array.isArray(raw.tgvh)
    ? raw.tgvh.map((r: Record<string, unknown>) => ({
        year: String(r.year ?? ''),
        price: asDouble(r.price),
      }))
    : [];

  const tkod = Array.isArray(raw.tkod)
    ? raw.tkod.map((r: Record<string, unknown>) => ({
        code: String(r.code ?? '').trim(),
        penaltyTime: asInt(r.penaltyTime),
        start: asInt(r.start),
        finish: asInt(r.finish),
        idariCode: String(r.idariCode ?? '').trim(),
        paidType: asInt(r.paidType),
      }))
    : [];

  return {
    version: asInt(raw.version) || 1,
    generatedAt: raw.generatedAt ? String(raw.generatedAt) : null,
    params: {
      v137IdariCeza: asDouble(paramsJson.v137IdariCeza) || 20605,
      fGrubuDay9Kat: asDouble(paramsJson.fGrubuDay9Kat) || 467.6,
      kabahatlerM32Ceza: asDouble(paramsJson.kabahatlerM32Ceza) || 1854,
    },
    exchange: {
      EUR: asDouble(exchangeJson.EUR) || 1,
      USD: asDouble(exchangeJson.USD) || 1,
      GBP: asDouble(exchangeJson.GBP) || 1,
      TRY: 1,
    },
    defterPrice: asDouble(defterJson.price),
    embeddedCountries: Array.isArray(raw.countries)
      ? raw.countries.map((c) => String(c).trim()).filter(Boolean)
      : [],
    tgvh,
    uvr,
    auh,
    tkod,
  };
}

export function getAllCountries(data: CezamData): string[] {
  const set = new Set<string>();
  data.embeddedCountries.forEach((c) => c && set.add(c));
  data.uvr.forEach((r) => r.country && set.add(r.country));
  data.auh.forEach((r) => r.country && set.add(r.country));
  return Array.from(set).sort();
}

export function findUvr(
  data: CezamData,
  country: string,
  passport: number,
  visa: number,
  calculateType: number
): UvrRule | null {
  for (const row of data.uvr) {
    if (
      row.country === country &&
      row.passportType === passport &&
      row.visaStatus === visa &&
      row.calculateType === calculateType
    ) {
      return row;
    }
  }
  if (calculateType === 2 || calculateType === 5) {
    for (const row of data.uvr) {
      if (
        row.country === country &&
        row.passportType === passport &&
        row.visaStatus === visa &&
        row.calculateType === 1
      ) {
        return row;
      }
    }
  }
  return null;
}

export function findAuh(data: CezamData, country: string): AuhRule | null {
  return data.auh.find((row) => row.country === country) ?? null;
}

export function findTkod(data: CezamData, penaltyDays: number, paymentType: number): TkodRule | null {
  return (
    data.tkod.find(
      (row) => row.start <= penaltyDays && row.finish >= penaltyDays && row.paidType === paymentType
    ) ?? null
  );
}

export function paymentOptionsForVisa(visa: number): PaymentOption[] {
  switch (visa) {
    case 14:
      return [
        { value: 14, label: 'Ikamet Teskereli V-157 Odeyen' },
        { value: 15, label: 'Ikamet Teskereli V-157 Odemeyen' },
      ];
    case 13:
      return [
        { value: 16, label: 'V-137 Vize Sureli Odeyen' },
        { value: 17, label: 'V-137 Vize Sureli Odemeyen' },
      ];
    case 11:
      return [
        { value: 4, label: 'V-137 Odeyen' },
        { value: 5, label: 'V-137 Odemeyen' },
      ];
    case 9:
      return [
        { value: 6, label: 'V-157 Odeyen' },
        { value: 7, label: 'V-157 Odemeyen' },
      ];
    case 10:
      return [
        { value: 8, label: 'V-69 Odeyen' },
        { value: 9, label: 'V-69 Odemeyen' },
      ];
    case 12:
      return [
        { value: 10, label: 'V-88 Odeyen' },
        { value: 11, label: 'V-88 Odemeyen' },
      ];
    case 7:
      return [
        { value: 2, label: 'V-84 Odeyen' },
        { value: 3, label: 'V-84 Odemeyen' },
      ];
    default:
      return [
        { value: 1, label: 'Odeyen' },
        { value: 0, label: 'Odemeyen' },
      ];
  }
}

export function usesSpecialVisaDate(visa: number): boolean {
  return visa === 4 || visa === 10 || visa === 12 || visa === 13 || visa === 14 || visa === 15;
}

export function isPaidPaymentType(paymentType: number): boolean {
  return [1, 2, 4, 6, 8, 10, 14, 16].includes(paymentType);
}

const PERMIT_OR_RESTRICTION_VISAS = new Set([4, 8, 10, 11, 12, 13, 14, 15]);
const NO_DEFTER_VISAS = new Set([4, 8, 10, 12, 14, 15]);

export class PenaltyCalculator {
  calculate(settings: PenaltySettings, data: CezamData, referenceToday: Date = todayUtc()): PenaltyResult {
    const isPermitOrRestriction = PERMIT_OR_RESTRICTION_VISAS.has(settings.visa);
    const directUvr =
      settings.visa === 5
        ? {
            country: '',
            passportType: 0,
            calculateType: 0,
            visaStatus: 5,
            day: 0,
            longStay: 0,
            oneTime: 0,
            visaFeeEnabled: 0,
          }
        : findUvr(data, settings.country, settings.passport, settings.visa, settings.calculateType);

    const rule: UvrRule =
      directUvr ??
      (isPermitOrRestriction
        ? findUvr(data, settings.country, settings.passport, 2, 1) ??
          findUvr(data, settings.country, settings.passport, 1, 1)
        : null) ??
      settings.manualRule;

    const auh = findAuh(data, settings.country) ?? settings.manualAuh;
    const ranges = settings.entryExitPairs;

    const countedTripDays = this.countedTripDays(ranges, settings.calculateType, rule.day, settings.country);
    const stayDays = countedTripDays.reduce((acc, d) => acc + d, 0);
    const tripDays =
      settings.calculateType === 4 ? countedTripDays.map((d) => (d > 0 ? 1 : 0)) : countedTripDays;

    let maxOneTime =
      settings.calculateType === 4
        ? 0
        : settings.visa === 3 && settings.consularVisaDays > 0
          ? settings.consularVisaDays
          : rule.oneTime;

    const isZeroRightConditionalEntry =
      settings.visa === 7 && (rule.longStay === 0 || maxOneTime === 0);

    if (!isZeroRightConditionalEntry) {
      if (settings.country === 'Rusya Federasyonu' && maxOneTime === 0) maxOneTime = 60;
      if (settings.country === 'Beyaz Rusya' && maxOneTime === 0) maxOneTime = 30;
    }

    const maxPeriodTotal = isZeroRightConditionalEntry
      ? 0
      : rule.longStay > 0
        ? rule.longStay
        : 90;
    let penaltyDays = 0;
    let allowedStayDays = settings.calculateType === 4 ? 1 : maxOneTime;
    let shouldExitDate: Date;

    if (settings.visa === 5) {
      allowedStayDays = 0;
      penaltyDays = stayDays;
      shouldExitDate = ranges.length > 0 ? ranges[0].entry : this.referenceExit(ranges);
    } else if (isZeroRightConditionalEntry) {
      allowedStayDays = 0;
      penaltyDays = stayDays;
      shouldExitDate = subtractDays(this.referenceExit(ranges), penaltyDays);
    } else if (isPermitOrRestriction) {
      if (ranges.length === 0) {
        throw new Error('error_no_penalty');
      }
      const permitEndDt = ranges[0].entry;
      const borderExitDt = ranges[ranges.length - 1].exit;

      if (!isAfter(borderExitDt, permitEndDt)) {
        throw new Error('error_no_penalty');
      }

      const violationDays = diffDays(borderExitDt, permitEndDt);
      if (violationDays <= 0) {
        throw new Error('error_no_penalty');
      }

      penaltyDays = violationDays;
      allowedStayDays = 0;
      shouldExitDate = permitEndDt;
    } else {
      let singleTripPenalty = 0;
      if (maxOneTime > 0) {
        for (const days of tripDays) {
          if (days > maxOneTime) {
            singleTripPenalty += days - maxOneTime;
          }
        }
      }

      let totalPeriodPenalty = 0;
      if (maxPeriodTotal > 0 && stayDays > maxPeriodTotal) {
        totalPeriodPenalty = stayDays - maxPeriodTotal;
      }

      penaltyDays = Math.max(singleTripPenalty, totalPeriodPenalty);
      allowedStayDays =
        totalPeriodPenalty >= singleTripPenalty && totalPeriodPenalty > 0
          ? maxPeriodTotal
          : singleTripPenalty > 0
            ? maxOneTime
            : maxPeriodTotal > 0
              ? maxPeriodTotal
              : maxOneTime;

      shouldExitDate = subtractDays(this.referenceExit(ranges), penaltyDays);
    }

    if (penaltyDays <= 0) {
      throw new Error('error_no_penalty');
    }

    const penaltyMonths = penaltyDays > 30 ? Math.trunc(penaltyDays / 30) : 0;
    const remainingDays = penaltyDays > 30 ? penaltyDays % 30 : penaltyDays;
    const ticketText =
      penaltyMonths === 0
        ? `${remainingDays} Gun`
        : remainingDays > 0
          ? `${penaltyMonths + 1} Ay`
          : `${penaltyMonths} Ay`;

    const penaltyAmount = this.calculatePenaltyAmount(
      settings.country,
      ticketText,
      settings.adultType,
      auh,
      data.params?.fGrubuDay9Kat ?? 467.6,
      data.params?.kabahatlerM32Ceza ?? 1854
    );

    const exchangeRate = settings.exchange[auh.currency] ?? 1;
    const penaltyTry = round2(penaltyAmount * exchangeRate);
    // Match GZPCEZA Calculate2: single-entry visa fee applies only when the matched UVR rule has fldHB === 1.
    const visaFeeEnabled = directUvr ? directUvr.visaFeeEnabled === 1 : !isPermitOrRestriction && rule.visaFeeEnabled === 1;
    const visaFee = visaFeeEnabled ? settings.visaFee : 0;
    const defter = NO_DEFTER_VISAS.has(settings.visa) ? 0 : settings.defterPrice;
    const administrativeFine = settings.visa === 11 ? data.params?.v137IdariCeza ?? 20605 : 0;
    const total = round2(penaltyTry + visaFee + defter + administrativeFine);

    const tahditRule = findTkod(data, penaltyDays, settings.paymentType);
    if (!tahditRule) {
      throw new Error('error_restriction_missing');
    }

    const referenceExitDate = this.referenceExit(ranges);
    const tahditCode = settings.adultType === 1 ? '---' : tahditRule.code;
    const tahditPenaltyDays = settings.adultType === 1 ? 0 : tahditRule.penaltyTime;
    const hasEntryBan = tahditPenaltyDays > 0 && foldTurkish(tahditCode).includes('C');
    const schengenReEntryDate = addDays(referenceExitDate, 90);
    const entryBanEndDate = addDays(referenceToday, tahditPenaltyDays);
    const earliestReEntryDate = !hasEntryBan
      ? schengenReEntryDate
      : isAfter(entryBanEndDate, schengenReEntryDate)
        ? entryBanEndDate
        : schengenReEntryDate;

    const tripBreakdowns: TripStayBreakdown[] = ranges.map((range, idx) => ({
      entry: range.entry,
      exit: range.exit,
      rawDays: Math.max(1, diffDays(range.exit, range.entry)),
      countedDays: countedTripDays[idx] ?? 0,
    }));

    return {
      stayDays,
      allowedStayDays,
      penaltyMonths,
      penaltyDays: remainingDays,
      violationDays: penaltyMonths * 30 + remainingDays,
      ticketText,
      referenceExitDate,
      shouldExitDate,
      hasEntryBan,
      schengenReEntryDate,
      earliestReEntryDate,
      penaltyAmount,
      currency: auh.currency,
      exchangeRate,
      penaltyTry,
      visaFee,
      defter,
      administrativeFine,
      total,
      tahditCode,
      idariTahditCode: tahditRule.idariCode,
      tahditPenaltyDays,
      tripBreakdowns,
    };
  }

  private countedTripDays(
    ranges: DateRange[],
    calculateType: number,
    ruleDay: number,
    country: string
  ): number[] {
    for (const range of ranges) {
      if (isAfter(range.entry, range.exit)) {
        throw new Error('error_date_order');
      }
    }

    if (ranges.length === 1 && calculateType !== 2) {
      const range = ranges[0];
      if (calculateType === 4) return [1];
      return [Math.max(1, diffDays(range.exit, range.entry))];
    }

    const windowDays = ruleDay > 0 ? ruleDay : country === 'Beyaz Rusya' || calculateType === 5 ? 365 : 180;
    const referenceExit = this.referenceExit(ranges);
    const windowStart = subtractDays(referenceExit, windowDays);

    return ranges.map((range) => {
      if (isBefore(range.exit, windowStart)) return 0;

      const clippedEntry = isBefore(range.entry, windowStart) ? windowStart : range.entry;
      const clippedExit = isAfter(range.exit, referenceExit) ? referenceExit : range.exit;
      if (isAfter(clippedEntry, clippedExit)) return 0;
      if (calculateType === 4) return 1;

      return Math.max(1, diffDays(clippedExit, clippedEntry));
    });
  }

  private referenceExit(ranges: DateRange[]): Date {
    return ranges.reduce((latest, r) => (isAfter(r.exit, latest) ? r.exit : latest), ranges[0].exit);
  }

  private calculatePenaltyAmount(
    country: string,
    ticketText: string,
    adultType: number,
    auh: AuhRule,
    fGrubuDay9Kat: number,
    kabahatlerM32Ceza: number
  ): number {
    const group = countryGroup(country);
    let amount = 0;
    const gBase = auh.firstMonth > 0 ? auh.firstMonth : kabahatlerM32Ceza;

    if (ticketText.includes('Ay')) {
      const months = Number.parseInt(ticketText.replace(' Ay', '').trim(), 10) || 0;
      if (group === 'g') {
        amount = adultType === 1 ? gBase : gBase * 2;
      } else {
        for (let i = 0; i < months; i++) {
          amount += i === 0 ? auh.firstMonth : auh.monthStep;
        }
        amount *= adultType;
      }
    } else {
      const days = Number.parseInt(ticketText.replace(' Gun', '').trim(), 10) || 0;
      amount = auh.dayStart;
      for (let i = 1; i < days + 1; i++) {
        switch (group) {
          case 'a':
          case 'e':
            if (i > 10 && i < 26) amount += auh.dayStep;
            if (i === 26) amount = Math.ceil(amount);
            break;
          case 'b':
            if (i > 10 && i < 29) amount += auh.dayStep;
            if (i === 29) amount = Math.ceil(amount);
            break;
          case 'c':
            if (i > 10 && i < 24) amount += auh.dayStep;
            if (i === 24) amount = Math.ceil(amount);
            break;
          case 'd':
            if (i > 10 && i < 25) amount += auh.dayStep;
            if (i === 25) amount = Math.ceil(amount);
            break;
          case 'f':
            if (i > 1 && i < 9) {
              amount += auh.dayStep;
            } else if (i === 9) {
              amount += fGrubuDay9Kat;
            }
            if (i === 10) amount = Math.ceil(amount);
            break;
          case 'g':
            amount = gBase;
            break;
          case 'none':
            break;
        }
      }
      amount = group === 'g' ? (adultType === 1 ? amount : amount * 2) : amount * adultType;
      amount = round2(amount);
    }

    return amount;
  }
}

import { getGenerativeModel, Schema, type ModelParams } from 'firebase/ai';
import { buildResultRows, type ResultRowItem } from '../components/ResultCard';
import { AI_FALLBACK_MODELS, firebaseAi } from '../config/firebase';
import {
  COUNTRY_CODES,
  countriesForSelection,
  countryDisplayName,
  foldTurkish,
} from '../engine/countryHelpers';
import { formatDate, isAfter, isChildOn, parseDate, todayUtc } from '../engine/dateUtils';
import {
  findAuh,
  findUvr,
  getAllCountries,
  isPaidPaymentType,
  paymentOptionsForVisa,
  PenaltyCalculator,
  usesSpecialVisaDate,
} from '../engine/penaltyCalculator';
import { type SupportedLang, tr, trValue } from '../i18n/translations';
import type {
  CezamData,
  DateRange,
  LocalUserRecord,
  ManualCalculationSettings,
  PenaltyResult,
} from '../types/cezam';
import { consumeFirestoreQuota } from './firebaseAuthService';

const calculator = new PenaltyCalculator();
const ALL_LANGS: SupportedLang[] = ['tr', 'en', 'ru', 'fa', 'ar'];

const COUNTRY_ALIASES: Record<string, string> = {
  rusya: 'Rusya Federasyonu',
  russia: 'Rusya Federasyonu',
  russian: 'Rusya Federasyonu',
  россия: 'Rusya Federasyonu',
  рф: 'Rusya Federasyonu',
  ru: 'Rusya Federasyonu',
  belarus: 'Beyaz Rusya',
  беларусь: 'Beyaz Rusya',
  abd: 'Amerika Birleşik Devletleri',
  usa: 'Amerika Birleşik Devletleri',
  america: 'Amerika Birleşik Devletleri',
  ingiltere: 'Birleşik Krallık',
  uk: 'Birleşik Krallık',
  britain: 'Birleşik Krallık',
  england: 'Birleşik Krallık',
  almanya: 'Almanya',
  germany: 'Almanya',
  iran: 'İran',
  иран: 'İran',
  irak: 'Irak',
  iraq: 'Irak',
  suriye: 'Suriye',
  syria: 'Suriye',
  ukrayna: 'Ukrayna',
  ukraine: 'Ukrayna',
  украина: 'Ukrayna',
  azerbaycan: 'Azerbaycan',
  azerbaijan: 'Azerbaycan',
  gurcistan: 'Gürcistan',
  georgia: 'Gürcistan',
  ozbekistan: 'Özbekistan',
  uzbekistan: 'Özbekistan',
  turkmenistan: 'Türkmenistan',
  kazakistan: 'Kazakistan',
  kazakhstan: 'Kazakistan',
  kirgizistan: 'Kırgızistan',
  kyrgyzstan: 'Kırgızistan',
  bae: 'Birleşik Arap Emirlikleri',
  uae: 'Birleşik Arap Emirlikleri',
  dubai: 'Birleşik Arap Emirlikleri',
};

export type AiIntent = 'calculate_penalty' | 'need_more_info' | 'general_question';
export type AiPaymentStatus = 'paid' | 'unpaid' | 'unspecified';

export interface AiEntryExitPairInput {
  entry: string;
  exit: string;
}

export interface AiParsedQuery {
  intent: AiIntent;
  countryName: string | null;
  entryExitPairs: AiEntryExitPairInput[];
  visa: number;
  consularVisaDays: number | null;
  specialVisaDate: string | null;
  passport: number;
  calculateType: number;
  adultType: number;
  ageSpecified: boolean;
  birthDate: string | null;
  ageYears: number | null;
  paymentStatus: AiPaymentStatus;
  missingFields: string[];
  followUpQuestion: string;
  generalAnswer: string;
}

export interface AiFormPrefill {
  country: string;
  entryExitRows: AiEntryExitPairInput[];
  visa: number;
  consularVisaDays: string;
  specialVisaDate: string;
  passport: number;
  calculateType: number;
  birthDate: string;
  adultType: number;
  paymentType: number;
}

export interface AiScenarioComputation {
  country: string;
  adultType: number;
  birthDate: string;
  paymentStatus: AiPaymentStatus;
  primaryPaymentType: number;
  primaryResult: PenaltyResult;
  comparisonPaymentType: number | null;
  comparisonResult: PenaltyResult | null;
  prefill: AiFormPrefill;
}

export interface AiConversationTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AskAiResult {
  ok: boolean;
  answer: string;
  kind: 'calculation' | 'clarification' | 'general' | 'no_penalty' | 'error';
  quotaConsumed: boolean;
  updatedUser?: LocalUserRecord;
  computation?: AiScenarioComputation;
  errorCode?: string;
}

export interface AskAiDependencies {
  parseQuestion?: (
    question: string,
    history: AiConversationTurn[],
    data: CezamData,
    lang: SupportedLang
  ) => Promise<AiParsedQuery>;
  formatAnswer?: (
    question: string,
    computation: AiScenarioComputation,
    lang: SupportedLang,
    isAdmin: boolean
  ) => Promise<string>;
  consumeQuota?: (
    uid: string
  ) => Promise<{ allowed: true; user: LocalUserRecord } | { allowed: false; reasonKey: string }>;
}

const PARSER_SCHEMA = Schema.object({
  properties: {
    intent: Schema.enumString({
      enum: ['calculate_penalty', 'need_more_info', 'general_question'],
      description: 'User intent classification.',
    }),
    countryName: Schema.string({
      nullable: true,
      description: 'Country / nationality mentioned by the user (e.g., Rusya Federasyonu, Germany).',
    }),
    entryExitPairs: Schema.array({
      items: Schema.object({
        properties: {
          entry: Schema.string({ description: 'Entry date or permit expiry date in DD.MM.YYYY format.' }),
          exit: Schema.string({ description: 'Exit date in DD.MM.YYYY format.' }),
        },
      }),
      description: 'Chronological list of entry and exit dates in DD.MM.YYYY format.',
    }),
    visa: Schema.integer({
      description:
        'Visa status code: 1=Visa required, 2=Visa exempt (default), 3=Consular visa, 4=Residence permit, 5=Born in Turkey, 7=V-84 conditional entry, 8=Work permit, 9=V-157, 10=V-69, 11=V-137 unlimited, 12=V-88, 13=V-137 limited, 14=Residence V-157, 15=V-69 notice.',
    }),
    consularVisaDays: Schema.integer({
      nullable: true,
      description: 'Allowed days on consular/sticker visa when visa=3.',
    }),
    specialVisaDate: Schema.string({
      nullable: true,
      description: 'Permit expiry or notice date in DD.MM.YYYY when visa is 4,8,10,11,12,13,14,15.',
    }),
    passport: Schema.integer({
      description: 'Passport type: 1=Ordinary (default), 2=Diplomatic, 3=Service, 4=Official, 5=Stateless, 6=Seaman.',
    }),
    calculateType: Schema.integer({
      description: 'Calculation type: 1=Normal (default), 2=180-day rule, 3=30-day rule, 4=Daily penalty, 5=Belarus 30/90.',
    }),
    adultType: Schema.integer({
      description: 'Person type: 1=Child (under 18), 2=Adult (18 or older).',
    }),
    ageSpecified: Schema.boolean({
      description:
        'True ONLY if the user explicitly stated age, birth date, or child/adult status in this message or recent conversation history.',
    }),
    birthDate: Schema.string({
      nullable: true,
      description: 'Passenger birth date in DD.MM.YYYY format if provided.',
    }),
    ageYears: Schema.integer({
      nullable: true,
      description: 'Passenger age in years if explicitly stated (e.g. 25, 14).',
    }),
    paymentStatus: Schema.enumString({
      enum: ['paid', 'unpaid', 'unspecified'],
      description: 'Whether user plans to pay the fine at exit.',
    }),
    missingFields: Schema.array({
      items: Schema.string(),
      description:
        'Missing required inputs such as country, entry_date, exit_date, notice_date, or age_or_birth_date.',
    }),
    followUpQuestion: Schema.string({
      description: 'Short polite question asking for missingFields in the user language.',
    }),
    generalAnswer: Schema.string({
      description: 'Concise answer for general_question intent in the user language.',
    }),
  },
  optionalProperties: [
    'countryName',
    'consularVisaDays',
    'specialVisaDate',
    'birthDate',
    'ageYears',
    'missingFields',
    'followUpQuestion',
    'generalAnswer',
  ],
});

function normalizeSearchKey(raw: string): string {
  return foldTurkish(raw)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Resolves any localized or colloquial country name/code to the canonical CEZAM country key. */
export function resolveCountryFromText(
  rawCountry: string | null | undefined,
  data: CezamData
): string | null {
  if (!rawCountry) return null;
  const normalized = normalizeSearchKey(rawCountry);
  if (!normalized) return null;

  const available = countriesForSelection(getAllCountries(data));
  if (available.length === 0) return null;

  const aliasTarget = COUNTRY_ALIASES[normalized];
  if (aliasTarget && available.includes(aliasTarget)) {
    return aliasTarget;
  }

  // Check exact canonical name or ISO code
  for (const country of available) {
    if (normalizeSearchKey(country) === normalized) return country;
    const code = COUNTRY_CODES[country];
    if (code && code.toLowerCase() === normalized) return country;
    for (const l of ALL_LANGS) {
      if (normalizeSearchKey(countryDisplayName(country, l)) === normalized) {
        return country;
      }
    }
  }

  // Substring match (prefer shortest canonical name that matches)
  const partialMatches = available.filter((country) => {
    const base = normalizeSearchKey(country);
    if (base.includes(normalized) || normalized.includes(base)) return true;
    return ALL_LANGS.some((l) => {
      const disp = normalizeSearchKey(countryDisplayName(country, l));
      return disp.includes(normalized) || (disp.length >= 4 && normalized.includes(disp));
    });
  });

  if (partialMatches.length > 0) {
    return partialMatches.sort((a, b) => a.length - b.length)[0];
  }

  return null;
}

function selectPaymentTypeForStatus(
  visa: number,
  wantPaid: boolean
): number | null {
  const options = paymentOptionsForVisa(visa);
  if (options.length === 0) return wantPaid ? 1 : 0;
  const matched = options.find((opt) => isPaidPaymentType(opt.value) === wantPaid);
  return matched ? matched.value : null;
}

/** Runs the deterministic CEZAM penalty calculator for a parsed AI query (and optional paid/unpaid comparison). */
export function runAiPenaltyScenario(
  parsed: AiParsedQuery,
  data: CezamData,
  manualSettings: ManualCalculationSettings,
  visaFee: number,
  isAdmin: boolean
): AiScenarioComputation {
  const resolvedCountry = resolveCountryFromText(parsed.countryName, data);
  if (!resolvedCountry) {
    throw new Error('error_data_missing');
  }

  if (!Array.isArray(parsed.entryExitPairs) || parsed.entryExitPairs.length === 0) {
    throw new Error('error_row_date:1');
  }

  const parsedRanges: DateRange[] = parsed.entryExitPairs.map((pair, index) => {
    const entry = parseDate(pair.entry);
    const exit = parseDate(pair.exit);
    if (!entry || !exit) {
      throw new Error(`error_row_date:${index + 1}`);
    }
    if (isAfter(entry, exit)) {
      throw new Error('error_date_order');
    }
    return { entry, exit };
  });
  parsedRanges.sort((a, b) => a.entry.getTime() - b.entry.getTime());

  const visa = parsed.visa || 2;
  const passport = parsed.passport || 1;
  const rawCalculateType = parsed.calculateType || 1;
  const calculateType =
    parsedRanges.length > 1 && rawCalculateType === 1 ? 2 : rawCalculateType;
  const parsedBirthDate = parsed.birthDate ? parseDate(parsed.birthDate) : null;
  let adultType = parsed.adultType === 1 ? 1 : 2;
  if (visa === 5) {
    adultType = 1;
  } else if (parsedBirthDate) {
    adultType = isChildOn(parsedBirthDate, todayUtc()) ? 1 : 2;
  } else if (typeof parsed.ageYears === 'number' && Number.isFinite(parsed.ageYears)) {
    adultType = parsed.ageYears < 18 ? 1 : 2;
  }
  const formattedBirthDate = parsedBirthDate ? formatDate(parsedBirthDate) : '';

  if (visa === 7 && parsedRanges.length > 1) {
    throw new Error('error_v84_single');
  }

  let calculationRanges = parsedRanges;
  if (usesSpecialVisaDate(visa)) {
    const noticeDt = parseDate(parsed.specialVisaDate ?? '') ?? parsedRanges[0].entry;
    if (!noticeDt) {
      throw new Error('error_notice_date');
    }
    const lastExit = parsedRanges.reduce(
      (latest, r) => (isAfter(r.exit, latest) ? r.exit : latest),
      parsedRanges[0].exit
    );
    calculationRanges = [{ entry: noticeDt, exit: lastExit }];
  }

  const cDays = parsed.consularVisaDays ?? 0;
  if (visa === 3 && cDays <= 0) {
    throw new Error('error_consular_days');
  }

  if (!isAdmin) {
    const hasMainRule =
      visa === 5 ||
      findUvr(data, resolvedCountry, passport, visa, calculateType) !== null ||
      ([4, 8, 10, 11, 12, 13, 14, 15].includes(visa) &&
        (findUvr(data, resolvedCountry, passport, 2, 1) !== null ||
          findUvr(data, resolvedCountry, passport, 1, 1) !== null));
    const hasMainFee = findAuh(data, resolvedCountry) !== null;
    if (!hasMainRule || !hasMainFee) {
      throw new Error('error_data_missing');
    }
  }

  const options = paymentOptionsForVisa(visa);
  const wantPaidPrimary = parsed.paymentStatus !== 'unpaid';
  const primaryPaymentType =
    selectPaymentTypeForStatus(visa, wantPaidPrimary) ?? options[0]?.value ?? 1;

  const baseSettings = {
    country: resolvedCountry,
    passport,
    visa,
    consularVisaDays: cDays,
    calculateType,
    adultType,
    entryExitPairs: calculationRanges,
    manualRule: {
      country: resolvedCountry,
      calculateType,
      passportType: passport,
      visaStatus: visa,
      day: 180,
      longStay: manualSettings.longStay,
      oneTime: manualSettings.oneTime,
      visaFeeEnabled: visaFee > 0 ? 1 : 0,
    },
    manualAuh: {
      country: resolvedCountry,
      firstMonth: manualSettings.firstMonth,
      monthStep: manualSettings.monthStep,
      dayStart: manualSettings.dayStart,
      dayStep: manualSettings.dayStep,
      currency: manualSettings.currency,
    },
    exchange: data.exchange,
    defterPrice: data.defterPrice,
    visaFee,
  };

  const primaryResult = calculator.calculate(
    { ...baseSettings, paymentType: primaryPaymentType },
    data
  );

  let comparisonPaymentType: number | null = null;
  let comparisonResult: PenaltyResult | null = null;
  if (parsed.paymentStatus === 'unspecified') {
    const oppositeType = selectPaymentTypeForStatus(visa, !isPaidPaymentType(primaryPaymentType));
    if (oppositeType !== null && oppositeType !== primaryPaymentType) {
      try {
        comparisonResult = calculator.calculate(
          { ...baseSettings, paymentType: oppositeType },
          data
        );
        comparisonPaymentType = oppositeType;
      } catch {
        comparisonResult = null;
        comparisonPaymentType = null;
      }
    }
  }

  return {
    country: resolvedCountry,
    adultType,
    birthDate: formattedBirthDate,
    paymentStatus: parsed.paymentStatus,
    primaryPaymentType,
    primaryResult,
    comparisonPaymentType,
    comparisonResult,
    prefill: {
      country: resolvedCountry,
      entryExitRows: parsed.entryExitPairs,
      visa,
      consularVisaDays: cDays > 0 ? String(cDays) : '',
      specialVisaDate:
        usesSpecialVisaDate(visa) && parsed.specialVisaDate
          ? parsed.specialVisaDate
          : usesSpecialVisaDate(visa)
            ? formatDate(calculationRanges[0].entry)
            : '',
      passport,
      calculateType,
      birthDate: formattedBirthDate,
      adultType,
      paymentType: primaryPaymentType,
    },
  };
}

function localizeSystemError(lang: SupportedLang, rawErr: string): string {
  if (rawErr.startsWith('error_row_date:')) {
    const idx = rawErr.split(':')[1] || '1';
    return trValue(lang, 'error_row_date', idx);
  }
  const translated = tr(lang, rawErr);
  return translated === rawErr ? rawErr : translated;
}

function summarizeRowsText(rows: ResultRowItem[]): string {
  return rows.map((r) => `- **${r.label}:** ${r.value}`).join('\n');
}

/** Deterministic, role-filtered fallback answer if AI text formatting fails after calculation. */
export function buildFallbackPenaltyAnswer(
  lang: SupportedLang,
  computation: AiScenarioComputation,
  isAdmin: boolean
): string {
  const primaryRows = buildResultRows(lang, computation.primaryResult, isAdmin);
  const countryLabel = countryDisplayName(computation.country, lang);
  const primaryLabel = tr(
    lang,
    isPaidPaymentType(computation.primaryPaymentType) ? 'paid' : 'unpaid'
  );

  const lines: string[] = [
    `**${countryLabel}** (${primaryLabel})`,
    summarizeRowsText(primaryRows),
  ];

  if (computation.comparisonResult && computation.comparisonPaymentType !== null) {
    const compLabel = tr(
      lang,
      isPaidPaymentType(computation.comparisonPaymentType) ? 'paid' : 'unpaid'
    );
    const compRows = buildResultRows(lang, computation.comparisonResult, isAdmin);
    lines.push('', `**${compLabel}:**`, summarizeRowsText(compRows));
  }

  return lines.join('\n');
}

async function generateContentWithFallback(
  modelConfig: Omit<ModelParams, 'model'>,
  prompt: string
): Promise<string> {
  let lastErr: unknown;
  for (const modelName of AI_FALLBACK_MODELS) {
    try {
      const model = getGenerativeModel(firebaseAi, {
        ...modelConfig,
        model: modelName,
      });
      const response = await model.generateContent(prompt);
      return response.response.text();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function defaultParseQuestion(
  question: string,
  history: AiConversationTurn[],
  data: CezamData,
  lang: SupportedLang
): Promise<AiParsedQuery> {
  const todayStr = formatDate(todayUtc());
  const sampleCountries = countriesForSelection(getAllCountries(data)).slice(0, 40).join(', ');
  const recentHistory = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');

  const systemInstruction = `You are the input extraction module for CEZAM, a Turkish visa overstay penalty & entry ban calculator.
Today's UTC date is ${todayStr} (DD.MM.YYYY). User UI language is "${lang}".

Rules:
1. NEVER calculate fines, days, exchange rates, or ban durations yourself.
2. Check ALL required inputs from the latest message AND recent conversation history:
   - countryName
   - at least one entry & exit date (convert relative words like "bugün/today" to "${todayStr}")
   - passenger age / birth date / adult-vs-child status (REQUIRED unless visa=5 "Born in Turkey", because fine amount is halved and no entry ban applies under 18!).
3. If the user explicitly states age (e.g., "25 yaşındayım", "14 yaşında"), birth date (e.g., "10.05.2014"), or child/adult status ("yetişkin", "18 yaş altı", "çocuk"), set ageSpecified=true and populate birthDate (DD.MM.YYYY), ageYears, and adultType (1 if <18 or child, 2 if >=18 or adult).
4. If country, dates, OR age/birthDate/child-adult status are missing (not in this message or history, and visa != 5), set intent="need_more_info", set ageSpecified=false when age is missing, add the missing keys to missingFields (include "age_or_birth_date"), and ask a short polite question in "${lang}" in followUpQuestion explaining briefly that age affects both fine and entry ban.
5. Only when country, dates, AND age status (or visa=5) are known, set intent="calculate_penalty".
6. If the user asks a general informational question about Turkish visa violations/tahdit codes without requesting a date calculation, set intent="general_question" and provide a concise accurate answer in "${lang}" in generalAnswer (include a brief disclaimer that official border authority rules apply).
7. Map countryName cleanly (e.g., Rusya -> "Rusya Federasyonu"). Available countries include: ${sampleCountries}.
8. Default visa=2 (visa exempt) unless the user mentions a visa (visa=1), consular visa with days (visa=3), residence permit / ikamet (visa=4), work permit / çalışma izni (visa=8), V-84 conditional entry (visa=7), or V-137/V-157/V-69/V-88.
9. Default passport=1, calculateType=1 (use 5 for Belarus if 30/90 is implied, 2 for 180-day multi-trip), paymentStatus="unspecified" unless user explicitly states they will pay or not pay.`;

  const prompt = recentHistory
    ? `Recent conversation:\n${recentHistory}\n\nLatest user message:\n${question}`
    : question;

  const rawText = await generateContentWithFallback(
    {
      systemInstruction,
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: PARSER_SCHEMA,
      },
    },
    prompt
  );
  const raw = JSON.parse(rawText) as Partial<AiParsedQuery>;

  return {
    intent: raw.intent ?? 'need_more_info',
    countryName: raw.countryName ?? null,
    entryExitPairs: Array.isArray(raw.entryExitPairs) ? raw.entryExitPairs : [],
    visa: typeof raw.visa === 'number' ? raw.visa : 2,
    consularVisaDays: typeof raw.consularVisaDays === 'number' ? raw.consularVisaDays : null,
    specialVisaDate: raw.specialVisaDate ?? null,
    passport: typeof raw.passport === 'number' ? raw.passport : 1,
    calculateType: typeof raw.calculateType === 'number' ? raw.calculateType : 1,
    adultType: typeof raw.adultType === 'number' ? raw.adultType : 2,
    ageSpecified: Boolean(raw.ageSpecified || raw.birthDate || typeof raw.ageYears === 'number'),
    birthDate: raw.birthDate ?? null,
    ageYears: typeof raw.ageYears === 'number' ? raw.ageYears : null,
    paymentStatus: raw.paymentStatus ?? 'unspecified',
    missingFields: Array.isArray(raw.missingFields) ? raw.missingFields : [],
    followUpQuestion: raw.followUpQuestion ?? '',
    generalAnswer: raw.generalAnswer ?? '',
  };
}

async function defaultFormatAnswer(
  question: string,
  computation: AiScenarioComputation,
  lang: SupportedLang,
  isAdmin: boolean
): Promise<string> {
  const primaryRows = buildResultRows(lang, computation.primaryResult, isAdmin);
  const tripBreakdowns = computation.primaryResult.tripBreakdowns ?? [];
  const tripsSummary = tripBreakdowns.map((trip, idx) =>
    isAdmin
      ? {
          tripNumber: idx + 1,
          entry: formatDate(trip.entry),
          exit: formatDate(trip.exit),
          rawDays: trip.rawDays,
          countedDaysInWindow: trip.countedDays,
        }
      : {
          tripNumber: idx + 1,
          entry: formatDate(trip.entry),
          exit: formatDate(trip.exit),
          stayDays: trip.countedDays,
        }
  );

  const payload: Record<string, unknown> = {
    country: countryDisplayName(computation.country, lang),
    passengerType: tr(lang, computation.adultType === 1 ? 'child' : 'adult'),
    isUnder18Child: computation.adultType === 1,
    totalStayDays: computation.primaryResult.stayDays,
    allowedStayDays: isAdmin ? computation.primaryResult.allowedStayDays : undefined,
    isMultiEntry: tripBreakdowns.length > 1,
    trips: tripsSummary,
    primaryScenario: {
      paymentStatus: isPaidPaymentType(computation.primaryPaymentType) ? 'paid' : 'unpaid',
      fields: primaryRows.map((r) => ({ label: r.label, value: r.value })),
      hasEntryBan: computation.primaryResult.hasEntryBan,
      banDays: computation.primaryResult.hasEntryBan
        ? computation.primaryResult.tahditPenaltyDays
        : 0,
      earliestReEntryDate: formatDate(computation.primaryResult.earliestReEntryDate),
    },
  };

  if (computation.comparisonResult && computation.comparisonPaymentType !== null) {
    const compRows = buildResultRows(lang, computation.comparisonResult, isAdmin);
    payload.alternativeScenario = {
      paymentStatus: isPaidPaymentType(computation.comparisonPaymentType) ? 'paid' : 'unpaid',
      fields: compRows.map((r) => ({ label: r.label, value: r.value })),
      hasEntryBan: computation.comparisonResult.hasEntryBan,
      banDays: computation.comparisonResult.hasEntryBan
        ? computation.comparisonResult.tahditPenaltyDays
        : 0,
      earliestReEntryDate: formatDate(computation.comparisonResult.earliestReEntryDate),
    };
  }

  const prompt = `User question: ${question}\n\nVerified CEZAM calculation JSON:\n${JSON.stringify(payload, null, 2)}`;
  const rawText = await generateContentWithFallback(
    {
      systemInstruction: `You are CEZAM Assistant. The UI ALREADY displays clean visual cards above your text with:
- Country flag, age badge, Total TRY, Total Stay Days, Violation Days, Entry Ban, Earliest Re-Entry Date
- Paid vs Unpaid side-by-side comparison cards
- (For admin only) A clean fee ledger & multi-entry trip table

Your job is to write a SHORT, polished human explanation in language "${lang}" using ONLY values from the JSON.

Strict Rules:
1. NEVER dump a raw key-value list (like "Ceza harcı: ...\\nKur: ...\\nVize harcı TL: ..."). Those numbers are already in the visual cards!
2. Start directly with 1-2 clear sentences summarizing: how many days the passenger stayed (totalStayDays, and per-trip stay days if isMultiEntry is true), total fine, entry ban status, and earliest re-entry date.
3. If isMultiEntry is true:
   - For normal users: briefly note how many days they stayed in each entry and total stay days.
   - For admin (when allowedStayDays & countedDaysInWindow exist): summarize each trip's counted days vs total allowed stay days.
4. If alternativeScenario is provided, write 1 crisp bullet comparing Paid vs Unpaid exit consequences.
5. NEVER mention fee breakdown fields (currency fee, exchange rate, visa fee, defter, administrative fine) unless they exist in JSON (admin mode) — and even in admin mode keep it to 1 short sentence, not a raw list.
6. End with a single short line starting with "Not:" (in "${lang}") without wrapping in asterisks.`,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 550,
      },
    },
    prompt
  );
  const text = rawText.trim();
  return text || buildFallbackPenaltyAnswer(lang, computation, isAdmin);
}

function mapAiServiceError(err: unknown, lang: SupportedLang): string {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string } | null)?.code ?? '';
  if (
    code.includes('api-not-enabled') ||
    msg.includes('API_NOT_ENABLED') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('genai config not found') ||
    msg.includes('firebase-ai')
  ) {
    return tr(lang, 'ai_not_enabled');
  }
  return tr(lang, 'ai_generic_error');
}

export async function askCezamAiAssistant(params: {
  question: string;
  history: AiConversationTurn[];
  currentUser: LocalUserRecord | null;
  data: CezamData;
  manualSettings: ManualCalculationSettings;
  visaFee: number;
  lang: SupportedLang;
  isAdmin: boolean;
  structuredInput?: AiParsedQuery;
  deps?: AskAiDependencies;
}): Promise<AskAiResult> {
  const {
    question,
    history,
    currentUser,
    data,
    manualSettings,
    visaFee,
    lang,
    isAdmin,
    structuredInput,
    deps,
  } = params;

  const trimmed = question.trim();
  if (!trimmed) {
    return {
      ok: false,
      answer: tr(lang, 'ai_empty_question'),
      kind: 'error',
      quotaConsumed: false,
    };
  }

  if (!currentUser?.uid) {
    return {
      ok: false,
      answer: tr(lang, 'msg_login_required'),
      kind: 'error',
      quotaConsumed: false,
      errorCode: 'msg_login_required',
    };
  }

  if (!isAdmin && currentUser.dailyLimit > 0 && currentUser.usedToday >= currentUser.dailyLimit) {
    return {
      ok: false,
      answer: tr(lang, 'msg_quota_exceeded'),
      kind: 'error',
      quotaConsumed: false,
      errorCode: 'msg_quota_exceeded',
    };
  }

  const parseFn = deps?.parseQuestion ?? defaultParseQuestion;
  const formatFn = deps?.formatAnswer ?? defaultFormatAnswer;
  const consumeFn = deps?.consumeQuota ?? consumeFirestoreQuota;

  let parsed: AiParsedQuery;
  if (structuredInput) {
    parsed = structuredInput;
  } else {
    try {
      parsed = await parseFn(trimmed, history, data, lang);
    } catch (err) {
      return {
        ok: false,
        answer: mapAiServiceError(err, lang),
        kind: 'error',
        quotaConsumed: false,
      };
    }
  }

  if (parsed.intent === 'general_question' && parsed.generalAnswer.trim()) {
    return {
      ok: true,
      answer: parsed.generalAnswer.trim(),
      kind: 'general',
      quotaConsumed: false,
    };
  }

  if (parsed.intent === 'need_more_info' || parsed.missingFields.length > 0) {
    return {
      ok: true,
      answer: parsed.followUpQuestion.trim() || tr(lang, 'ai_need_more_info'),
      kind: 'clarification',
      quotaConsumed: false,
    };
  }

  if (parsed.visa !== 5 && !parsed.ageSpecified) {
    return {
      ok: true,
      answer: parsed.followUpQuestion.trim() || tr(lang, 'ai_need_age_info'),
      kind: 'clarification',
      quotaConsumed: false,
    };
  }

  let computation: AiScenarioComputation;
  try {
    computation = runAiPenaltyScenario(parsed, data, manualSettings, visaFee, isAdmin);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (rawMsg === 'error_no_penalty') {
      return {
        ok: true,
        answer: tr(lang, 'ai_no_penalty_found'),
        kind: 'no_penalty',
        quotaConsumed: false,
      };
    }
    if (rawMsg.startsWith('error_row_date:') || rawMsg === 'error_notice_date') {
      return {
        ok: true,
        answer: tr(lang, 'ai_need_more_info'),
        kind: 'clarification',
        quotaConsumed: false,
      };
    }
    return {
      ok: false,
      answer: localizeSystemError(lang, rawMsg),
      kind: 'error',
      quotaConsumed: false,
    };
  }

  const quota = await consumeFn(currentUser.uid);
  if (!quota.allowed) {
    return {
      ok: false,
      answer: tr(lang, quota.reasonKey),
      kind: 'error',
      quotaConsumed: false,
      errorCode: quota.reasonKey,
    };
  }

  let answer: string;
  try {
    answer = await formatFn(trimmed, computation, lang, isAdmin);
  } catch {
    answer = buildFallbackPenaltyAnswer(lang, computation, isAdmin);
  }

  return {
    ok: true,
    answer,
    kind: 'calculation',
    quotaConsumed: true,
    updatedUser: quota.user,
    computation,
  };
}
